import { acquireLock, db, getSettings, releaseLock, tg } from "@/lib/hub.server";
import { announcementAudience, announcementText, campaignCanRun, isBroadcastQuietHours, kolkataParts, nextBroadcastRun, userCanReceivePromotion } from "@/lib/broadcast-policy";
import { dualPrice } from "@/lib/wallet-rate";
import { shapeProduct, trendingProductIds, type ShopProduct } from "@/lib/shop.server";
import type { Database } from "@/integrations/supabase/types";

export type BroadcastCampaignRecord = {
  id: string;
  name: string;
  kind: string;
  target: "all" | "buyers" | "channel";
  channel_chat_id: string | null;
  product_id: string | null;
  coupon_id: string | null;
  message: string;
  status: "scheduled" | "paused" | "completed";
  schedule_at: string;
  next_run_at: string;
  repeat_interval: string;
  last_run_at: string | null;
};

type RenderedCampaign = { message: string; productId: string | null };
const esc = (value: unknown) => String(value ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function chooseProduct(campaign: Pick<BroadcastCampaignRecord, "kind" | "product_id">, inrRate: number): Promise<ShopProduct | null> {
  if (campaign.product_id) {
    const { data } = await db.from("products").select("*").eq("id", campaign.product_id).eq("shop_published", true).neq("status", "archived").maybeSingle();
    return data ? shapeProduct(data, "website", inrRate) : null;
  }
  if (campaign.kind === "best_seller") {
    const [id] = await trendingProductIds(1);
    if (!id) return null;
    const { data } = await db.from("products").select("*").eq("id", id).eq("shop_published", true).maybeSingle();
    return data ? shapeProduct(data, "website", inrRate) : null;
  }
  const { data } = await db.from("products").select("*").eq("shop_published", true).neq("status", "archived").order("featured", { ascending: false }).order("shop_order").limit(1000);
  const products = (data ?? []).map((row) => shapeProduct(row, "website", inrRate));
  if (campaign.kind === "new_product") {
    const cutoff = Date.now() - 7 * 86400_000;
    return products.find((product) => product.purchasable && product.created_at && Date.parse(product.created_at) >= cutoff) ?? null;
  }
  if (campaign.kind === "low_stock") return products.find((product) => product.purchasable && product.stock_mode === "tracked" && (product.stock_quantity ?? 0) > 0 && (product.stock_quantity ?? 0) <= 10) ?? null;
  return products.find((product) => product.purchasable) ?? null;
}

export async function renderBroadcastCampaign(campaign: Pick<BroadcastCampaignRecord, "kind" | "product_id" | "coupon_id" | "message">): Promise<RenderedCampaign | null> {
  const settings = await getSettings();
  const configuredRate = Number(settings["inr_per_usd"] ?? 100);
  const inrRate = Number.isFinite(configuredRate) && configuredRate >= 1 && configuredRate <= 10000 ? configuredRate : 100;
  if (campaign.kind === "manual") {
    const message = campaign.message.trim();
    return message ? { message: message.slice(0, 3500), productId: campaign.product_id } : null;
  }
  if (campaign.kind === "coupon") {
    if (!campaign.coupon_id) return null;
    const { data: coupon } = await db.from("shop_coupons").select("*").eq("id", campaign.coupon_id).eq("active", true).maybeSingle();
    if (!coupon) return null;
    const now = Date.now();
    if ((coupon.starts_at && Date.parse(coupon.starts_at) > now) || (coupon.ends_at && Date.parse(coupon.ends_at) <= now)) return null;
    if (Array.isArray(coupon.channels) && coupon.channels.length && !coupon.channels.includes("telegram")) return null;
    const discount = coupon.discount_type === "percent" ? `${Number(coupon.value)}% off` : `$${Number(coupon.value).toFixed(2)} off`;
    const message = `🎟 <b>${esc(coupon.code)}</b>\nGet <b>${discount}</b> on eligible products.${coupon.description ? `\n${esc(coupon.description)}` : ""}${coupon.ends_at ? `\nValid until ${esc(coupon.ends_at.slice(0, 10))}.` : ""}\n\nApply the code at checkout.`;
    return { message, productId: campaign.product_id };
  }
  const product = await chooseProduct(campaign, inrRate);
  if (!product || !product.purchasable) return null;
  if (campaign.kind === "low_stock" && (product.stock_mode !== "tracked" || (product.stock_quantity ?? 0) <= 0 || (product.stock_quantity ?? 0) > 10)) return null;
  if (campaign.kind === "new_product" && (!product.created_at || Date.parse(product.created_at) < Date.now() - 7 * 86400_000)) return null;
  const titles: Record<string, string> = {
    hot_offer: "🔥 Hot offer",
    available: "✓ Now available",
    low_stock: `📦 Only ${product.stock_quantity ?? 0} left`,
    hurry: "⏳ Ready to order",
    new_product: "🆕 New this week",
    best_seller: "🏆 Best seller · last 30 days",
  };
  const title = titles[campaign.kind] ?? "Store update";
  const stock = product.stock_mode === "tracked" ? `\nStock left: ${product.stock_quantity ?? 0}` : "";
  const message = `${title}\n<b>${esc(product.name)}</b>\n${product.short_description ? `${esc(product.short_description)}\n` : ""}Price: <b>${esc(dualPrice(product))}</b>${stock}\n\nOpen the product to see details and buy.`;
  return { message, productId: product.id };
}

async function paidProfileIds(): Promise<Set<string>> {
  const ids = new Set<string>();
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await db.from("shop_orders").select("profile_id").in("status", ["payment_confirmed", "awaiting_fulfillment", "delivered"]).not("profile_id", "is", null).order("id").range(offset, offset + 999);
    if (error) throw new Error("Could not load buyers");
    for (const row of data ?? []) if (row.profile_id) ids.add(row.profile_id);
    if ((data ?? []).length < 1000) return ids;
  }
}

async function sentTodayByProfile(now: Date): Promise<Map<string, number>> {
  const counts = new Map<string, number>();
  const start = kolkataParts(now).dayStart.toISOString();
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await db.from("shop_broadcast_deliveries").select("profile_id").eq("status", "sent").gte("sent_at", start).not("profile_id", "is", null).order("id").range(offset, offset + 999);
    if (error) throw new Error("Could not check daily limits");
    for (const row of data ?? []) if (row.profile_id) counts.set(row.profile_id, (counts.get(row.profile_id) ?? 0) + 1);
    if ((data ?? []).length < 1000) return counts;
  }
}

/** Every bot profile, read in pages so audiences above one page are never cut short. */
async function audienceProfiles() {
  const rows: Array<{ id: string; telegram_user_id: number; promo_opt_out: boolean | null; bot_blocked_at: string | null }> = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await db.from("profiles").select("id,telegram_user_id,promo_opt_out,bot_blocked_at").order("created_at").order("id").range(offset, offset + 999);
    if (error) throw new Error("Could not load broadcast audience");
    rows.push(...(data ?? []));
    if ((data ?? []).length < 1000) return rows;
  }
}

/** CRM announcement: a dry run only counts the audience; a real run queues one manual all-users campaign for the worker, so Stop offers, the daily cap and quiet hours still apply. */
export async function broadcastAnnouncement(input: { message: string; dry_run?: boolean | undefined }): Promise<{ status: number; body: Record<string, unknown> }> {
  const refuse = (status: number, error: string, message: string) => ({ status, body: { ok: false, error, code: error, message } });
  const text = announcementText(input.message);
  if (!text) return refuse(400, "MESSAGE_TOO_LONG", "The announcement is too long for one Telegram message.");
  const now = new Date();
  const [profiles, settings] = await Promise.all([audienceProfiles(), getSettings()]);
  const audience = announcementAudience(profiles);
  const enabled = settings["broadcast_autopilot_enabled"] !== "false";
  const quiet = isBroadcastQuietHours(now);
  if (input.dry_run) return { status: 200, body: { ok: true, dry_run: true, eligible: audience.eligible, audience, broadcasts_enabled: enabled, quiet_hours: quiet } };
  if (!enabled) return refuse(409, "BROADCASTS_PAUSED", "Broadcasts are switched off in the Store Admin.");
  if (!audience.eligible) return refuse(409, "NO_ELIGIBLE_AUDIENCE", "No bot user can receive this announcement.");
  const stamp = now.toISOString();
  const { data, error } = await db.from("shop_broadcast_campaigns").insert({ name: `CRM announcement ${stamp.slice(0, 16).replace("T", " ")}`, kind: "manual", target: "all", message: text, status: "scheduled", schedule_at: stamp, next_run_at: stamp, repeat_interval: "none" }).select("id").single();
  if (error || !data) return refuse(500, "BROADCAST_QUEUE_FAILED", "The announcement could not be queued.");
  return { status: 200, body: { ok: true, status: "queued", campaign_id: data.id, eligible: audience.eligible, audience, quiet_hours: quiet } };
}

async function enqueueCampaign(campaign: BroadcastCampaignRecord, now: Date, masterEnabled: boolean): Promise<number> {
  if (!campaignCanRun({ masterEnabled, lastRunAt: campaign.last_run_at, now })) return 0;
  const rendered = await renderBroadcastCampaign(campaign);
  if (!rendered) {
    const next = nextBroadcastRun(now, campaign.repeat_interval);
    await db.from("shop_broadcast_campaigns").update({ status: next ? "scheduled" : "completed", next_run_at: next?.toISOString() ?? campaign.next_run_at, last_run_at: now.toISOString(), updated_at: now.toISOString() }).eq("id", campaign.id);
    return 0;
  }
  const runKey = campaign.next_run_at;
  const base = { campaign_id: campaign.id, message: rendered.message, scheduled_for: runKey, status: "pending", next_attempt_at: now.toISOString() };
  const rows: Array<Database["public"]["Tables"]["shop_broadcast_deliveries"]["Insert"]> = [];
  if (campaign.target === "channel") {
    if (!campaign.channel_chat_id) return 0;
    rows.push({ ...base, profile_id: null, target_chat_id: campaign.channel_chat_id, dedupe_key: `${campaign.id}:${runKey}:channel` });
  } else {
    const [profiles, buyers, sentCounts] = await Promise.all([
      audienceProfiles(),
      campaign.target === "buyers" ? paidProfileIds() : Promise.resolve(new Set<string>()),
      sentTodayByProfile(now),
    ]);
    for (const profile of profiles) {
      if (campaign.target === "buyers" && !buyers.has(profile.id)) continue;
      if (!userCanReceivePromotion({ promoOptOut: profile.promo_opt_out, blockedAt: profile.bot_blocked_at, sentToday: sentCounts.get(profile.id) ?? 0, now })) continue;
      rows.push({ ...base, profile_id: profile.id, target_chat_id: String(profile.telegram_user_id), dedupe_key: `${campaign.id}:${runKey}:${profile.id}` });
    }
  }
  let inserted = 0;
  for (let offset = 0; offset < rows.length; offset += 500) {
    const { data, error } = await db.from("shop_broadcast_deliveries").upsert(rows.slice(offset, offset + 500), { onConflict: "dedupe_key", ignoreDuplicates: true }).select("id");
    if (error) throw new Error("Could not queue broadcast deliveries");
    inserted += data?.length ?? 0;
  }
  const next = nextBroadcastRun(now, campaign.repeat_interval);
  await db.from("shop_broadcast_campaigns").update({ status: next ? "scheduled" : "completed", next_run_at: next?.toISOString() ?? campaign.next_run_at, last_run_at: now.toISOString(), updated_at: now.toISOString() }).eq("id", campaign.id);
  return inserted;
}

export async function runBroadcastJobs(): Promise<{ ok: true; busy?: boolean; queued: number; sent: number; failed: number; paused?: boolean }> {
  if (!await acquireLock("broadcast:jobs", 120000)) return { ok: true, busy: true, queued: 0, sent: 0, failed: 0 };
  try {
    const now = new Date();
    const settings = await getSettings();
    const masterEnabled = settings["broadcast_autopilot_enabled"] !== "false";
    if (!masterEnabled || isBroadcastQuietHours(now)) return { ok: true, queued: 0, sent: 0, failed: 0 };
    const { data: due, error: dueError } = await db.from("shop_broadcast_campaigns").select("*").eq("status", "scheduled").lte("next_run_at", now.toISOString()).order("next_run_at").limit(5);
    if (dueError) throw new Error("Could not load due campaigns");
    let queued = 0;
    for (const campaign of (due ?? []) as BroadcastCampaignRecord[]) queued += await enqueueCampaign(campaign, now, masterEnabled);

    const { data: pending, error: pendingError } = await db.from("shop_broadcast_deliveries").select("*, campaign:shop_broadcast_campaigns(target,product_id)").in("status", ["pending", "failed"]).lte("next_attempt_at", now.toISOString()).lt("attempts", 5).order("created_at").limit(20);
    if (pendingError) throw new Error("Could not load broadcast queue");
    const sentCounts = await sentTodayByProfile(now);
    const lastSent = new Map<string, string | null>();
    let sent = 0;
    let failed = 0;
    let blocked = 0;
    for (const delivery of pending ?? []) {
      const campaign = delivery.campaign as { target: string; product_id: string | null } | null;
      if (delivery.profile_id) {
        const [profileResult, latestResult] = await Promise.all([
          db.from("profiles").select("promo_opt_out,bot_blocked_at").eq("id", delivery.profile_id).maybeSingle(),
          lastSent.has(delivery.profile_id)
            ? Promise.resolve({ data: { sent_at: lastSent.get(delivery.profile_id) ?? null } })
            : db.from("shop_broadcast_deliveries").select("sent_at").eq("profile_id", delivery.profile_id).eq("status", "sent").order("sent_at", { ascending: false }).limit(1).maybeSingle(),
        ]);
        const previousSentAt = latestResult.data?.sent_at ?? null;
        lastSent.set(delivery.profile_id, previousSentAt);
        if (!userCanReceivePromotion({ promoOptOut: profileResult.data?.promo_opt_out, blockedAt: profileResult.data?.bot_blocked_at, sentToday: sentCounts.get(delivery.profile_id) ?? 0, lastSentAt: previousSentAt, now })) {
          await db.from("shop_broadcast_deliveries").update({ status: "skipped", last_error: "Opt-out, blocked, quiet hours, daily cap or 30-minute gap" }).eq("id", delivery.id);
          continue;
        }
      }
      const { data: claimed } = await db.from("shop_broadcast_deliveries").update({ status: "sending", attempts: delivery.attempts + 1 }).eq("id", delivery.id).in("status", ["pending", "failed"]).select("id").maybeSingle();
      if (!claimed) continue;
      const buttons = [
        [{ text: campaign?.product_id ? "🛒 View product" : "🛍️ Open shop", callback_data: campaign?.product_id ? `prod:${campaign.product_id}` : "shop" }],
        [{ text: "🔕 Stop offers", callback_data: "promo_stop" }],
      ];
      const result = await tg("sendMessage", { chat_id: delivery.target_chat_id, text: delivery.message, parse_mode: "HTML", disable_web_page_preview: true, reply_markup: { inline_keyboard: buttons } }).catch(() => ({ ok: false, description: "Telegram unavailable", error_code: 0, parameters: { retry_after: 60 } }));
      if (result.ok) {
        await db.from("shop_broadcast_deliveries").update({ status: "sent", sent_at: new Date().toISOString(), last_error: null }).eq("id", delivery.id);
        if (delivery.profile_id) {
          sentCounts.set(delivery.profile_id, (sentCounts.get(delivery.profile_id) ?? 0) + 1);
          lastSent.set(delivery.profile_id, new Date().toISOString());
        }
        sent++;
      } else {
        const rateLimit = result.error_code === 429;
        const retryAfter = Math.max(1, Math.min(3600, result.parameters?.retry_after ?? 60));
        const isBlocked = result.error_code === 403;
        await db.from("shop_broadcast_deliveries").update({
          status: rateLimit ? "pending" : "failed",
          next_attempt_at: new Date(Date.now() + retryAfter * 1000).toISOString(),
          last_error: String(result.description ?? "Telegram send failed").slice(0, 500),
        }).eq("id", delivery.id);
        if (isBlocked && delivery.profile_id) {
          await db.from("profiles").update({ bot_blocked_at: new Date().toISOString() }).eq("id", delivery.profile_id);
          blocked++;
        }
        failed++;
      }
      await sleep(45);
    }
    let paused = false;
    if ((pending ?? []).length >= 20 && blocked / (pending ?? []).length > 0.03) {
      await db.from("shop_broadcast_campaigns").update({ status: "paused", updated_at: new Date().toISOString() }).eq("status", "scheduled");
      paused = true;
      const adminChat = settings["broadcast_admin_chat_id"];
      if (adminChat && /^-?\d+$/.test(adminChat)) await tg("sendMessage", { chat_id: adminChat, text: "Broadcast autopilot paused: more than 3% of this batch blocked the bot. Review the audience before resuming." }).catch(() => undefined);
    }
    return { ok: true, queued, sent, failed, paused };
  } finally {
    await releaseLock("broadcast:jobs");
  }
}
