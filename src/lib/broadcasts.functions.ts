import { requireAdminPassword } from "@/lib/admin-access.middleware";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const kinds = ["manual", "hot_offer", "available", "low_stock", "hurry", "new_product", "coupon", "best_seller"] as const;
const campaignInput = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(2).max(120),
  kind: z.enum(kinds),
  target: z.enum(["all", "buyers", "channel"]),
  channel_chat_id: z.string().trim().max(120).optional(),
  product_id: z.string().uuid().nullable().optional(),
  coupon_id: z.string().uuid().nullable().optional(),
  message: z.string().trim().max(3500).optional(),
  schedule_at: z.string().datetime(),
  repeat_interval: z.enum(["none", "daily", "weekly"]),
});

export const broadcastCampaigns = createServerFn({ method: "POST" }).middleware([requireAdminPassword]).handler(async () => {
  const { db, getSettings } = await import("@/lib/hub.server");
  const [campaigns, deliveries, products, coupons, settings] = await Promise.all([
    db.from("shop_broadcast_campaigns").select("*").order("created_at", { ascending: false }).limit(100),
    db.from("shop_broadcast_deliveries").select("id,campaign_id,status,last_error,sent_at,created_at").order("created_at", { ascending: false }).limit(1000),
    db.from("products").select("id,name,availability,stock_mode,stock_quantity,shop_published").order("shop_order").limit(1000),
    db.from("shop_coupons").select("id,code,active,discount_type,value").order("code").limit(200),
    getSettings(),
  ]);
  if (campaigns.error || deliveries.error || products.error || coupons.error) throw new Error("Could not load broadcast dashboard.");
  const stats = new Map<string, { sent: number; failed: number; pending: number; skipped: number }>();
  for (const row of deliveries.data ?? []) {
    const current = stats.get(row.campaign_id) ?? { sent: 0, failed: 0, pending: 0, skipped: 0 };
    if (row.status === "sent") current.sent++;
    else if (row.status === "failed") current.failed++;
    else if (row.status === "skipped") current.skipped++;
    else current.pending++;
    stats.set(row.campaign_id, current);
  }
  return {
    campaigns: (campaigns.data ?? []).map((campaign) => ({ ...campaign, stats: stats.get(campaign.id) ?? { sent: 0, failed: 0, pending: 0, skipped: 0 } })),
    recent: (deliveries.data ?? []).slice(0, 30),
    products: products.data ?? [],
    coupons: coupons.data ?? [],
    masterEnabled: settings["broadcast_autopilot_enabled"] !== "false",
    adminChatId: settings["broadcast_admin_chat_id"] ?? "",
  };
});

export const broadcastSaveCampaign = createServerFn({ method: "POST" }).middleware([requireAdminPassword])
  .inputValidator((input: unknown) => campaignInput.parse(input))
  .handler(async ({ data }) => {
    const { db, normalizeTelegramChat, logActivity } = await import("@/lib/hub.server");
    if (data.kind === "manual" && !data.message?.trim()) throw new Error("Write a message for this campaign.");
    if (data.kind === "coupon" && !data.coupon_id) throw new Error("Choose a real coupon.");
    if (["available", "low_stock", "hurry"].includes(data.kind) && !data.product_id) throw new Error("Choose a product for this campaign.");
    const channel = data.target === "channel" ? normalizeTelegramChat(data.channel_chat_id ?? "") : null;
    if (data.target === "channel" && !channel) throw new Error("Enter a valid channel or group chat ID.");
    const { id, ...input } = data;
    const row = {
      ...input,
      channel_chat_id: channel,
      product_id: input.product_id ?? null,
      coupon_id: input.coupon_id ?? null,
      message: input.message ?? "",
      status: "scheduled",
      next_run_at: input.schedule_at,
      updated_at: new Date().toISOString(),
    };
    const result = id
      ? await db.from("shop_broadcast_campaigns").update(row).eq("id", id).select("id").single()
      : await db.from("shop_broadcast_campaigns").insert(row).select("id").single();
    if (result.error) throw new Error("Could not save this campaign.");
    await logActivity("broadcast", id ? "Campaign updated" : "Campaign scheduled", "success", input.name);
    return { ok: true, id: result.data.id };
  });

export const broadcastCampaignAction = createServerFn({ method: "POST" }).middleware([requireAdminPassword])
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid(), action: z.enum(["pause", "resume", "run_now", "delete"]) }).parse(input))
  .handler(async ({ data }) => {
    const { db } = await import("@/lib/hub.server");
    if (data.action === "delete") {
      const { error } = await db.from("shop_broadcast_campaigns").delete().eq("id", data.id);
      if (error) throw new Error("Could not delete this campaign.");
      return { ok: true };
    }
    const row = data.action === "pause"
      ? { status: "paused", updated_at: new Date().toISOString() }
      : { status: "scheduled", next_run_at: new Date().toISOString(), updated_at: new Date().toISOString() };
    const { error } = await db.from("shop_broadcast_campaigns").update(row).eq("id", data.id);
    if (error) throw new Error("Could not update this campaign.");
    return { ok: true };
  });

export const broadcastPreview = createServerFn({ method: "POST" }).middleware([requireAdminPassword])
  .inputValidator((input: unknown) => campaignInput.omit({ id: true, name: true, schedule_at: true, repeat_interval: true }).parse(input))
  .handler(async ({ data }) => {
    const { renderBroadcastCampaign } = await import("@/lib/broadcasts.server");
    const rendered = await renderBroadcastCampaign({ kind: data.kind, product_id: data.product_id ?? null, coupon_id: data.coupon_id ?? null, message: data.message ?? "" });
    if (!rendered) return { ok: false as const, message: "No live product or coupon currently matches this campaign. Nothing would be sent." };
    return { ok: true as const, message: rendered.message, productId: rendered.productId };
  });

export const broadcastSetMaster = createServerFn({ method: "POST" }).middleware([requireAdminPassword])
  .inputValidator((input: unknown) => z.object({ enabled: z.boolean(), adminChatId: z.string().trim().max(120).optional() }).parse(input))
  .handler(async ({ data }) => {
    const { setSetting, normalizeTelegramChat } = await import("@/lib/hub.server");
    await setSetting("broadcast_autopilot_enabled", String(data.enabled));
    if (data.adminChatId !== undefined) await setSetting("broadcast_admin_chat_id", data.adminChatId ? normalizeTelegramChat(data.adminChatId) : "");
    return { ok: true };
  });

export const broadcastRunNow = createServerFn({ method: "POST" }).middleware([requireAdminPassword]).handler(async () => {
  const { runBroadcastJobs } = await import("@/lib/broadcasts.server");
  return runBroadcastJobs();
});
