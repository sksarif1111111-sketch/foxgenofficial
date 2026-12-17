import { acquireLock, db, getSettings, logActivity, releaseLock, tg } from "@/lib/hub.server";
import { isBroadcastQuietHours } from "@/lib/broadcast-policy";
import {
  ALERT_BATCH, ALERT_MAX_AGE_HOURS, STOCK_ALERT_COOLDOWN_MS, STOCK_EVENT_MAX_AGE_MS,
  LOW_STOCK_UNITS, canReceiveBotAlert, alertButtons, alertMatchesStock, alertNotBefore, announcementMessage, netStockEvent,
  type AlertKind, type ProductAlertKind,
} from "@/lib/bot-alert-policy";
import { productNotice } from "@/lib/telegram-catalogue";
import { shapeProduct } from "@/lib/shop.server";
import { BRAND } from "@/lib/brand";

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const PUMP_LANES = ["bot-alerts:pump", "bot-alerts:pump:2"] as const;
/** One background sending run; stays inside the time a finished request may keep working. */
// Background work lives about 30 seconds after the reply; stop early enough to save results and free the lock.
const SEND_BUDGET_MS = 22_000;
/** One stuck send must not hold up the whole group or the lock. */
const SEND_TIMEOUT_MS = 6_000;

const PICTURE_KINDS = new Set<AlertKind>(["product_new", "product_hot"]);
/** Live counted stock, or null when the product's stock is not counted. */
const trackedStock = (row: { stock_mode?: string | null; stock_quantity?: number | null }) => row.stock_mode === "tracked" ? Number(row.stock_quantity ?? 0) : null;

export type QueueResult = { ok: true; alertId: string; audience: number; heldUntil: string | null } | { ok: false; reason: string; retryable?: boolean };

async function nightSending(): Promise<boolean> {
  // Owner choice: product notices go out day and night unless switched to hold in Admin.
  return (await getSettings())["bot_alerts_night"] !== "hold";
}

async function enqueue(kind: AlertKind, productId: string | null, message: string, image: string | null, source: "admin" | "auto"): Promise<QueueResult> {
  const now = new Date();
  const notBefore = alertNotBefore(kind, now, kind === "announcement" ? true : await nightSending());
  const { data, error } = await db.rpc("bot_alert_enqueue", { _kind: kind, _product_id: productId as string, _message: message, _image_url: image as string, _source: source, _not_before: notBefore.toISOString() });
  if (error) return { ok: false, reason: "The notification could not be queued.", retryable: true };
  const audience = Number((data as { audience?: number } | null)?.audience ?? 0);
  return { ok: true, alertId: String((data as { alert_id?: string } | null)?.alert_id ?? ""), audience, heldUntil: notBefore.getTime() > now.getTime() ? notBefore.toISOString() : null };
}

/** Instant notice to every bot user who has not blocked the bot; no daily cap and no quiet hours. */
export async function queueAnnouncement(text: string): Promise<QueueResult> {
  const message = announcementMessage(text);
  if (!message) return { ok: false, reason: "Write a message of up to 3,500 characters." };
  const result = await enqueue("announcement", null, message, null, "admin");
  if (result.ok) await logActivity("broadcast", "Bot announcement queued", "success", `${result.audience} recipients`);
  return result;
}

/** Product card under a New / Hot / Out of stock / Back in stock heading, checked against live stock first. */
export async function queueProductAlert(kind: ProductAlertKind, productId: string, source: "admin" | "auto", note?: string): Promise<QueueResult> {
  const [{ data: row, error: productError }, settings] = await Promise.all([db.from("products").select("*").eq("id", productId).maybeSingle(), getSettings()]);
  if (productError) return { ok: false, reason: "Could not read the product. Please retry.", retryable: true };
  if (!row || !row.shop_published || row.status === "archived" || row.supplier_removed) return { ok: false, reason: "Publish this product first; hidden products are not announced." };
  const configuredRate = Number(settings["inr_per_usd"] ?? 100);
  const inrRate = Number.isFinite(configuredRate) && configuredRate >= 1 && configuredRate <= 10000 ? configuredRate : 100;
  const product = shapeProduct(row as Record<string, unknown>, "website", inrRate);
  if (!alertMatchesStock(kind, product.purchasable)) {
    return { ok: false, reason: kind === "product_out" ? "This product can still be bought, so it is not announced as out of stock." : "This product cannot be bought right now. Set a price and stock first." };
  }
  const stock = trackedStock(row);
  if (kind === "product_low" && !(stock !== null && stock >= 1 && stock <= LOW_STOCK_UNITS)) return { ok: false, reason: "Stock is no longer down to the last units." };
  const site = (settings["site_url"] || "https://foxyaihub.com").replace(/\/+$/, "");
  const rawImage = product.image_url || product.logo_url || BRAND.logo;
  const image = rawImage.startsWith("/") ? `${site}${rawImage}` : rawImage;
  const message = productNotice(kind, product, stock, note);
  // Only New and Hot carry the product picture; stock and update notices stay small.
  const result = await enqueue(kind, productId, message, PICTURE_KINDS.has(kind) && /^https:\/\//.test(image) ? image : null, source);
  if (result.ok) await logActivity("broadcast", `Bot ${kind.replace("product_", "")} notice queued`, "success", `${product.name} · ${result.audience} recipients`);
  return result;
}

export type PumpResult = { busy: boolean; sent: number; failed: number; remaining: number };

async function dueCount(): Promise<number> {
  const { count } = await db.from("bot_alert_deliveries").select("id", { count: "exact", head: true }).eq("status", "pending").lte("next_attempt_at", new Date().toISOString());
  return count ?? 0;
}

/** Sends queued alerts in small groups, at most one group a second, so Telegram never sees a burst. */
export async function pumpBotAlerts(budgetMs = 4000): Promise<PumpResult> {
  // Two senders may run side by side (claims never overlap); together they stay under Telegram's bulk limit.
  let lane = "";
  for (const candidate of PUMP_LANES) if (await acquireLock(candidate, 40000)) { lane = candidate; break; }
  if (!lane) return { busy: true, sent: 0, failed: 0, remaining: await dueCount() };
  let sent = 0, failed = 0;
  try {
    // An interrupted send has an uncertain outcome; never replay it automatically.
    await db.from("bot_alert_deliveries").update({ status: "failed", last_error: "Send interrupted; outcome unknown, not replayed" }).eq("status", "sending").lt("claimed_at", new Date(Date.now() - 3 * 60_000).toISOString());
    // A stock or price notice that has waited for hours is out of date: drop it instead of sending it late.
    await db.rpc("bot_alert_expire_stale", { _hours: ALERT_MAX_AGE_HOURS });
    // Small claims inside a time budget: a run that is cut off can strand only the few messages it was holding.
    const deadline = Date.now() + budgetMs;
    do {
      const { data, error } = await db.rpc("bot_alert_claim", { _limit: ALERT_BATCH });
      if (error) throw new Error("Could not load the notification queue");
      const batch = data ?? [];
      if (!batch.length) break;
      const { data: profiles, error: profileError } = await db.from("profiles").select("id,promo_opt_out,bot_blocked_at").in("id", batch.map(item => item.profile_id));
      if (profileError) {
        // No send has been attempted, so returning this batch for retry is safe.
        await db.from("bot_alert_deliveries").update({ status: "pending", next_attempt_at: new Date(Date.now() + 30000).toISOString() }).in("id", batch.map(item => item.delivery_id));
        throw new Error("Could not check notification recipients");
      }
      const profileMap = new Map((profiles ?? []).map(profile => [profile.id, profile]));
      const delivered: string[] = [];
      let waitSeconds = 0;
      const roundStart = Date.now();
      // One small group at a time, each chat once: quick enough to clear a queue, far below Telegram's bulk limit.
      await Promise.all(batch.map(async (item) => {
        const profile = profileMap.get(item.profile_id);
        if (!profile || !canReceiveBotAlert(item.kind as AlertKind, profile)) {
          await db.from("bot_alert_deliveries").update({ status: "blocked", last_error: "Recipient opted out or blocked the bot" }).eq("id", item.delivery_id);
          return;
        }
        const buttons = alertButtons(item.kind as AlertKind, item.product_id);
        const result = await tg("sendMessage", {
          chat_id: item.chat_id, text: item.message, parse_mode: "HTML",
          ...(item.image_url ? { link_preview_options: { url: item.image_url, show_above_text: true, prefer_large_media: true } } : { link_preview_options: { is_disabled: true } }),
          ...(buttons.length ? { reply_markup: { inline_keyboard: buttons } } : {}),
        }, SEND_TIMEOUT_MS).catch(() => ({ ok: false, description: "Telegram unavailable", error_code: 0, parameters: { retry_after: 30 } }));
        if (result.ok) { delivered.push(item.delivery_id); sent++; }
        else if (result.error_code === 429) {
          // Telegram refused this one without delivering it, so trying again later is safe.
          const wait = Math.max(1, Math.min(600, result.parameters?.retry_after ?? 30));
          waitSeconds = Math.max(waitSeconds, wait);
          await db.from("bot_alert_deliveries").update({ status: "pending", next_attempt_at: new Date(Date.now() + wait * 1000).toISOString() }).eq("id", item.delivery_id);
        } else if (result.error_code === 403) {
          failed++;
          await Promise.all([
            db.from("bot_alert_deliveries").update({ status: "blocked", last_error: "bot_blocked" }).eq("id", item.delivery_id),
            db.from("profiles").update({ bot_blocked_at: new Date().toISOString() }).eq("id", item.profile_id),
          ]);
        } else {
          failed++;
          // Unknown outcomes are not retried: a repeat could reach the same person twice.
          await db.from("bot_alert_deliveries").update({ status: "failed", last_error: String(result.description ?? "Telegram send failed").slice(0, 300) }).eq("id", item.delivery_id);
        }
      }));
      if (delivered.length) await db.from("bot_alert_deliveries").update({ status: "sent", sent_at: new Date().toISOString(), last_error: null }).in("id", delivered);
      // At most one group a second.
      const spare = 1000 - (Date.now() - roundStart);
      if (spare > 0 && !waitSeconds && batch.length >= ALERT_BATCH) await sleep(spare);
      if (waitSeconds) break;
    } while (Date.now() < deadline);
    return { busy: false, sent, failed, remaining: await dueCount() };
  } finally {
    await releaseLock(lane);
  }
}

/** Coalesces stock changes; no daily cap, and no repeat notice for a flapping supplier stock value. */
export async function processStockEvents(now = new Date()): Promise<number> {
  if (!await acquireLock("bot-alerts:stock-events", 60000)) return 0;
  try { return await processStockEventsLocked(now); }
  finally { await releaseLock("bot-alerts:stock-events"); }
}

async function processStockEventsLocked(now: Date): Promise<number> {
  if (isBroadcastQuietHours(now) && !await nightSending()) return 0;
  const { data: events, error } = await db.from("bot_stock_events").select("id,product_id,kind,created_at").is("processed_at", null).order("created_at").limit(300);
  if (error || !events?.length) return 0;
  const byProduct = new Map<string, typeof events>();
  for (const event of events) byProduct.set(event.product_id, [...(byProduct.get(event.product_id) ?? []), event]);
  let queued = 0;
  for (const [productId, group] of byProduct) {
    const ids = group.map((event) => event.id);
    const done = () => db.from("bot_stock_events").update({ processed_at: now.toISOString() }).in("id", ids);
    const kind = netStockEvent(group.map((event) => event.kind));
    const newest = group[group.length - 1];
    if (!kind || !newest || now.getTime() - Date.parse(newest.created_at) > STOCK_EVENT_MAX_AGE_MS) { await done(); continue; }
    const { count: repeated } = await db.from("bot_alerts").select("id", { count: "exact", head: true }).eq("product_id", productId).eq("kind", kind).gte("created_at", new Date(now.getTime() - STOCK_ALERT_COOLDOWN_MS).toISOString());
    if (repeated) { await done(); continue; }
    const result = await queueProductAlert(kind, productId, "auto");
    if (!result.ok && result.retryable) continue;
    await done();
    if (result.ok) queued++;
  }
  return queued;
}

export async function runBotAlertJobs(): Promise<{ queued: number; sent: number; failed: number; remaining: number }> {
  const queued = await processStockEvents().catch(() => 0) + await processResellerNotices().catch(() => 0);
  const pumped = await pumpBotAlerts(SEND_BUDGET_MS);
  return { queued, sent: pumped.sent, failed: pumped.failed, remaining: pumped.remaining };
}

export async function botAlertOverview() {
  const [summary, total, blocked, optedOut, due, settings] = await Promise.all([
    db.rpc("bot_alert_summary", { _limit: 15 }),
    db.from("profiles").select("id", { count: "exact", head: true }).not("telegram_user_id", "is", null),
    db.from("profiles").select("id", { count: "exact", head: true }).not("telegram_user_id", "is", null).not("bot_blocked_at", "is", null),
    db.from("profiles").select("id", { count: "exact", head: true }).not("telegram_user_id", "is", null).is("bot_blocked_at", null).eq("promo_opt_out", true),
    dueCount(),
    getSettings(),
  ]);
  if (summary.error) throw new Error("Could not load bot notifications.");
  const everyone = (total.count ?? 0) - (blocked.count ?? 0);
  return {
    announcementAudience: everyone,
    productAudience: everyone - (optedOut.count ?? 0),
    blocked: blocked.count ?? 0,
    due,
    sendAtNight: settings["bot_alerts_night"] !== "hold",
    recent: (summary.data ?? []).map((row) => ({ id: row.id, kind: row.kind, message: row.message.replace(/<[^>]+>/g, "").slice(0, 140), source: row.source, created_at: row.created_at, audience: row.audience, sent: Number(row.sent), waiting: Number(row.waiting), failed: Number(row.failed) })),
  };
}

/** Retain a bounded first sending run on the owning request; the durable queue and Admin pump finish the rest. */
export async function startBotAlertSending(): Promise<void> {
  const { scheduleRequestWork } = await import("./request-work.server");
  await scheduleRequestWork("bot-alerts", () => pumpBotAlerts(SEND_BUDGET_MS));
}

/** Durable reseller arrivals and price changes, processed in batches without dropping excess events. */
export async function processResellerNotices(): Promise<number> {
  if (!await acquireLock("bot-alerts:reseller-notices", 60000)) return 0;
  try {
    const { data: events, error } = await db.from("reseller_notice_events").select("id,product_id,kind,old_usd,new_usd,old_inr,new_inr").is("processed_at", null).order("created_at").order("id").limit(50);
    if (error) throw new Error("Could not read reseller notices.");
    let queued = 0;
    for (const event of events ?? []) {
      const { data: row, error: readError } = await db.from("products").select("*").eq("id", event.product_id).maybeSingle();
      if (readError) continue;
      if (!row || !row.shop_published || row.supplier_removed || row.status === "archived") {
        await db.from("reseller_notice_events").update({ processed_at: new Date().toISOString() }).eq("id", event.id);
        continue;
      }
      const settings = await getSettings();
      const product = shapeProduct(row as Record<string, unknown>, "website", Number(settings["inr_per_usd"]) || 100);
      const site = (settings["site_url"] || "https://foxyaihub.com").replace(/\/+$/, "");
      const rawImage = product.image_url || product.logo_url || BRAND.logo;
      const image = rawImage.startsWith("/") ? `${site}${rawImage}` : rawImage;
      const message = productNotice(event.kind as ProductAlertKind, product, trackedStock(row));
      const { data: completed, error: completeError } = await db.rpc("complete_reseller_notice", { _event_id: event.id, _message: message, _image: event.kind === "product_new" && /^https:\/\//.test(image) ? image : "" });
      if (!completeError && completed) queued++;
    }
    return queued;
  } finally { await releaseLock("bot-alerts:reseller-notices"); }
}
