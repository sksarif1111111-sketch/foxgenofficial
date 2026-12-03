import { acquireLock, db, getSettings, logActivity, releaseLock, tg } from "@/lib/hub.server";
import { isBroadcastQuietHours } from "@/lib/broadcast-policy";
import {
  ALERT_BATCH, AUTO_STOCK_ALERTS_PER_HOUR, STOCK_ALERT_COOLDOWN_MS, STOCK_EVENT_MAX_AGE_MS,
  alertButtons, alertHeader, alertMatchesStock, alertNotBefore, announcementMessage, netStockEvent,
  type AlertKind, type ProductAlertKind,
} from "@/lib/bot-alert-policy";
import { botProductCard } from "@/lib/telegram-catalogue";
import { shapeProduct } from "@/lib/shop.server";
import { BRAND } from "@/lib/brand";

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const PUMP_LOCK = "bot-alerts:pump";

export type QueueResult = { ok: true; audience: number; heldUntil: string | null } | { ok: false; reason: string };

async function nightSending(): Promise<boolean> {
  // Owner choice: product notices go out day and night unless switched to hold in Admin.
  return (await getSettings())["bot_alerts_night"] !== "hold";
}

async function enqueue(kind: AlertKind, productId: string | null, message: string, image: string | null, source: "admin" | "auto"): Promise<QueueResult> {
  const now = new Date();
  const notBefore = alertNotBefore(kind, now, kind === "announcement" ? true : await nightSending());
  const { data, error } = await db.rpc("bot_alert_enqueue", { _kind: kind, _product_id: productId as string, _message: message, _image_url: image as string, _source: source, _not_before: notBefore.toISOString() });
  if (error) return { ok: false, reason: "The notification could not be queued." };
  const audience = Number((data as { audience?: number } | null)?.audience ?? 0);
  return { ok: true, audience, heldUntil: notBefore.getTime() > now.getTime() ? notBefore.toISOString() : null };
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
export async function queueProductAlert(kind: ProductAlertKind, productId: string, source: "admin" | "auto"): Promise<QueueResult> {
  const [{ data: row }, settings] = await Promise.all([db.from("products").select("*").eq("id", productId).maybeSingle(), getSettings()]);
  if (!row || !row.shop_published || row.status === "archived" || row.supplier_removed) return { ok: false, reason: "Publish this product first; hidden products are not announced." };
  const configuredRate = Number(settings["inr_per_usd"] ?? 100);
  const inrRate = Number.isFinite(configuredRate) && configuredRate >= 1 && configuredRate <= 10000 ? configuredRate : 100;
  const product = shapeProduct(row as Record<string, unknown>, "website", inrRate);
  if (!alertMatchesStock(kind, product.purchasable)) {
    return { ok: false, reason: kind === "product_out" ? "This product can still be bought, so it is not announced as out of stock." : "This product cannot be bought right now. Set a price and stock first." };
  }
  const site = (settings["site_url"] || "https://foxyaihub.com").replace(/\/+$/, "");
  const rawImage = product.image_url || product.logo_url || BRAND.mark;
  const image = rawImage.startsWith("/") ? `${site}${rawImage}` : rawImage;
  const message = `${alertHeader(kind)}\n\n${botProductCard({ ...product, warranty_label: row.warranty_label })}`;
  const result = await enqueue(kind, productId, message, /^https:\/\//.test(image) ? image : null, source);
  if (result.ok) await logActivity("broadcast", `Bot ${kind.replace("product_", "")} notice queued`, "success", `${product.name} · ${result.audience} recipients`);
  return result;
}

export type PumpResult = { busy: boolean; sent: number; failed: number; remaining: number };

async function dueCount(): Promise<number> {
  const { count } = await db.from("bot_alert_deliveries").select("id", { count: "exact", head: true }).eq("status", "pending").lte("next_attempt_at", new Date().toISOString());
  return count ?? 0;
}

/** Sends queued alerts one chat at a time, in small rounds, so Telegram never sees a burst. */
export async function pumpBotAlerts(rounds = 1): Promise<PumpResult> {
  if (!await acquireLock(PUMP_LOCK, 60000)) return { busy: true, sent: 0, failed: 0, remaining: await dueCount() };
  let sent = 0, failed = 0;
  try {
    for (let round = 0; round < rounds; round++) {
      const { data, error } = await db.rpc("bot_alert_claim", { _limit: ALERT_BATCH });
      if (error) throw new Error("Could not load the notification queue");
      const batch = data ?? [];
      if (!batch.length) break;
      const delivered: string[] = [];
      let waitSeconds = 0;
      for (const item of batch) {
        if (waitSeconds) {
          // Telegram asked us to slow down: hand the rest back untouched for a later round.
          await db.from("bot_alert_deliveries").update({ status: "pending", next_attempt_at: new Date(Date.now() + waitSeconds * 1000).toISOString() }).eq("id", item.delivery_id);
          continue;
        }
        const buttons = alertButtons(item.kind as AlertKind, item.product_id);
        const result = await tg("sendMessage", {
          chat_id: item.chat_id, text: item.message, parse_mode: "HTML",
          ...(item.image_url ? { link_preview_options: { url: item.image_url, show_above_text: true, prefer_large_media: true } } : { link_preview_options: { is_disabled: true } }),
          ...(buttons.length ? { reply_markup: { inline_keyboard: buttons } } : {}),
        }).catch(() => ({ ok: false, description: "Telegram unavailable", error_code: 0, parameters: { retry_after: 30 } }));
        if (result.ok) { delivered.push(item.delivery_id); sent++; }
        else if (result.error_code === 429) {
          waitSeconds = Math.max(1, Math.min(600, result.parameters?.retry_after ?? 30));
          await db.from("bot_alert_deliveries").update({ status: "pending", next_attempt_at: new Date(Date.now() + waitSeconds * 1000).toISOString() }).eq("id", item.delivery_id);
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
        await sleep(40);
      }
      if (delivered.length) await db.from("bot_alert_deliveries").update({ status: "sent", sent_at: new Date().toISOString(), last_error: null }).in("id", delivered);
      if (waitSeconds) break;
    }
    return { busy: false, sent, failed, remaining: await dueCount() };
  } finally {
    await releaseLock(PUMP_LOCK);
  }
}

/** Turns noted stock changes into Out of stock / Back in stock notices, a few per hour at most. */
export async function processStockEvents(now = new Date()): Promise<number> {
  if (isBroadcastQuietHours(now) && !await nightSending()) return 0;
  const { data: events, error } = await db.from("bot_stock_events").select("id,product_id,kind,created_at").is("processed_at", null).order("created_at").limit(300);
  if (error || !events?.length) return 0;
  const hourAgo = new Date(now.getTime() - 3600_000).toISOString();
  const { count: recentAuto } = await db.from("bot_alerts").select("id", { count: "exact", head: true }).eq("source", "auto").gte("created_at", hourAgo);
  let room = AUTO_STOCK_ALERTS_PER_HOUR - (recentAuto ?? 0);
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
    // Over the hourly limit: leave the change open so it is re-checked against live stock later.
    if (room <= 0) continue;
    const result = await queueProductAlert(kind, productId, "auto");
    await done();
    if (result.ok) { queued++; room--; }
  }
  return queued;
}

export async function runBotAlertJobs(): Promise<{ queued: number; sent: number; failed: number; remaining: number }> {
  const queued = await processStockEvents().catch(() => 0);
  const pumped = await pumpBotAlerts(4);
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
