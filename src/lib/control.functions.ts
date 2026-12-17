/** Control Center data: bot dashboard, referral leaderboard and integrations. All password-guarded. */
import { requireAdminPassword } from "@/lib/admin-access.middleware";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

type Db = Awaited<typeof import("@/lib/hub.server")>["db"];

/** Reads every row in pages so totals are never cut off at the API's 1000-row default. */
async function allRows<T>(fetchPage: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; from < 200_000; from += 1000) {
    const { data, error } = await fetchPage(from, from + 999);
    if (error) throw new Error("Could not read statistics.");
    out.push(...(data ?? []));
    if (!data || data.length < 1000) break;
  }
  return out;
}

async function count(q: PromiseLike<{ count: number | null; error: unknown }>) {
  const { count: n, error } = await q;
  if (error) throw new Error("Could not read statistics.");
  return n ?? 0;
}

export type BotDashboard = {
  users: { total: number; active: number; pending: number; newToday: number };
  referrals: { total: number; verified: number; pending: number };
  credits: { issued: number; spent: number; available: number };
  licenses: { active: number; total: number; redeemedByMembers: number };
  tasks: { enabled: number; total: number };
  bot: { connected: boolean; username: string | null; webhookSet: boolean; pending: number; lastError: string | null };
  recent: Array<{ id: string; module: string; action: string; status: string; details: string | null; created_at: string }>;
  checkedAt: string;
};

export const botDashboard = createServerFn({ method: "POST" }).middleware([requireAdminPassword]).handler(async (): Promise<BotDashboard> => {
  const { db, tg } = await import("@/lib/hub.server");
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  const nowIso = new Date().toISOString();
  const head = { count: "exact" as const, head: true };
  const [total, active, pending, newToday, refTotal, refVerified, refPending, licTotal, redeemed, tasksTotal, tasksEnabled] = await Promise.all([
    count(db.from("profiles").select("id", head)),
    count(db.from("profiles").select("id", head).eq("status", "active")),
    count(db.from("profiles").select("id", head).eq("status", "pending")),
    count(db.from("profiles").select("id", head).gte("created_at", today.toISOString())),
    count(db.from("referrals").select("id", head)),
    count(db.from("referrals").select("id", head).eq("status", "verified")),
    count(db.from("referrals").select("id", head).eq("status", "pending")),
    count(db.from("licenses").select("id", head)),
    count(db.from("license_redemptions").select("id", head)),
    count(db.from("social_tasks").select("id", head)),
    count(db.from("social_tasks").select("id", head).eq("enabled", true)),
  ]);
  // Active = not blocked and not past its expiry (unused keys have no expiry yet).
  const licActive = await count(
    db.from("licenses").select("id", head).eq("status", "active").or(`expires_at.is.null,expires_at.gt.${nowIso}`),
  );
  const txs = await allRows<{ amount: number }>((from, to) => db.from("credit_transactions").select("amount").order("id").range(from, to));
  const balances = await allRows<{ credits_available: number }>((from, to) => db.from("profiles").select("credits_available").order("id").range(from, to));
  const { data: recent } = await db
    .from("activity_logs")
    .select("id, module, action, status, details, created_at")
    .order("created_at", { ascending: false })
    .limit(8);

  let bot: BotDashboard["bot"] = { connected: false, username: null, webhookSet: false, pending: 0, lastError: null };
  try {
    const [me, hook] = await Promise.all([
      tg<{ username: string }>("getMe"),
      tg<{ url: string; pending_update_count: number; last_error_message?: string }>("getWebhookInfo"),
    ]);
    bot = {
      connected: Boolean(me.ok),
      username: me.result?.username ?? null,
      webhookSet: Boolean(hook.result?.url),
      pending: hook.result?.pending_update_count ?? 0,
      lastError: hook.result?.last_error_message ?? (me.ok ? null : (me.description ?? "Bot token rejected")),
    };
  } catch (err) {
    bot.lastError = err instanceof Error ? err.message : "Bot token missing";
  }

  return {
    users: { total, active, pending, newToday },
    referrals: { total: refTotal, verified: refVerified, pending: refPending },
    credits: {
      issued: txs.filter((t) => t.amount > 0).reduce((s, t) => s + t.amount, 0),
      spent: txs.filter((t) => t.amount < 0).reduce((s, t) => s - t.amount, 0),
      available: balances.reduce((s, p) => s + (p.credits_available ?? 0), 0),
    },
    licenses: { active: licActive, total: licTotal, redeemedByMembers: redeemed },
    tasks: { enabled: tasksEnabled, total: tasksTotal },
    bot,
    recent: recent ?? [],
    checkedAt: nowIso,
  };
});

export type LeaderRow = {
  id: string;
  name: string;
  username: string | null;
  status: string;
  referrals: number;
  verified: number;
  pending: number;
  credits_available: number;
  credits_earned: number;
  credits_spent: number;
  last_activity: string | null;
};

/** One row per member who invited someone: referral counts, verified status and credit balance. */
export const referralLeaderboard = createServerFn({ method: "POST" })
  .middleware([requireAdminPassword])
  .inputValidator((input: unknown) => z.object({ search: z.string().trim().max(80).optional() }).parse(input ?? {}))
  .handler(async ({ data }): Promise<LeaderRow[]> => {
    const { db } = await import("@/lib/hub.server");
    const refs = await allRows<{ referrer_id: string; status: string; created_at: string }>((from, to) =>
      db.from("referrals").select("referrer_id, status, created_at").order("id").range(from, to),
    );
    const agg = new Map<string, { referrals: number; verified: number; pending: number; last: string }>();
    for (const r of refs) {
      const a = agg.get(r.referrer_id) ?? { referrals: 0, verified: 0, pending: 0, last: r.created_at };
      a.referrals++;
      if (r.status === "verified") a.verified++;
      if (r.status === "pending") a.pending++;
      if (r.created_at > a.last) a.last = r.created_at;
      agg.set(r.referrer_id, a);
    }
    const ids = [...agg.keys()];
    if (!ids.length) return [];
    const profiles: Array<{ id: string; first_name: string | null; telegram_username: string | null; status: string; credits_available: number; credits_earned: number; credits_spent: number }> = [];
    for (let i = 0; i < ids.length; i += 200) {
      const { data: rows } = await db
        .from("profiles")
        .select("id, first_name, telegram_username, status, credits_available, credits_earned, credits_spent")
        .in("id", ids.slice(i, i + 200));
      profiles.push(...(rows ?? []));
    }
    const q = (data.search ?? "").toLowerCase();
    return profiles
      .map((p) => {
        const a = agg.get(p.id)!;
        return {
          id: p.id,
          name: p.first_name ?? (p.telegram_username ? `@${p.telegram_username}` : "Member"),
          username: p.telegram_username,
          status: p.status,
          referrals: a.referrals,
          verified: a.verified,
          pending: a.pending,
          credits_available: p.credits_available,
          credits_earned: p.credits_earned,
          credits_spent: p.credits_spent,
          last_activity: a.last,
        };
      })
      .filter((r) => !q || r.name.toLowerCase().includes(q) || (r.username ?? "").toLowerCase().includes(q))
      .sort((a, b) => b.verified - a.verified || b.referrals - a.referrals)
      .slice(0, 300);
  });

/** Recent credit transactions for one member (credit activity drill-down). */
export const memberCreditHistory = createServerFn({ method: "POST" })
  .middleware([requireAdminPassword])
  .inputValidator((input: unknown) => z.object({ userId: z.string().uuid() }).parse(input))
  .handler(async ({ data }) => {
    const { db } = await import("@/lib/hub.server");
    const { data: rows, error } = await db
      .from("credit_transactions")
      .select("id, amount, transaction_type, description, created_at")
      .eq("user_id", data.userId)
      .order("created_at", { ascending: false })
      .limit(50);
    if (error) throw new Error("Could not load credit activity.");
    return rows ?? [];
  });

/* ------------------------------ Integrations ------------------------------ */

export type IntegrationCard = {
  id: string;
  name: string;
  kind: "messaging" | "supplier" | "email" | "ai";
  configured: boolean;
  status: "connected" | "error" | "not_configured";
  detail: string;
  capabilities: string[];
  lastSuccess: string | null;
  lastError: string | null;
  lastErrorAt: string | null;
  products: number | null;
  syncable: boolean;
  removed?: boolean;
  endpoint?: string;
  feedUrl?: string;
  margin?: number | null;
};

async function lastRuns(db: Db, provider: string) {
  const [ok, bad] = await Promise.all([
    db.from("integration_sync_runs").select("finished_at").eq("provider", provider).eq("status", "success").order("started_at", { ascending: false }).limit(1).maybeSingle(),
    db.from("integration_sync_runs").select("message, finished_at").eq("provider", provider).eq("status", "failed").order("started_at", { ascending: false }).limit(1).maybeSingle(),
  ]);
  return { lastSuccess: ok.data?.finished_at ?? null, lastError: bad.data?.message ?? null, lastErrorAt: bad.data?.finished_at ?? null };
}

export const integrationsStatus = createServerFn({ method: "POST" }).middleware([requireAdminPassword]).handler(async (): Promise<IntegrationCard[]> => {
  const { db, tg, getSettings } = await import("@/lib/hub.server");
  const { supplierDirectory, checkSupplier, supplierOf } = await import("@/lib/reseller.server");
  const { CUSTOM_RESELLER_URL_KEY, customFeedDisplayUrl } = await import("@/lib/custom-reseller");
  const cards: IntegrationCard[] = [];

  // Telegram bot
  const hasToken = Boolean(process.env["TELEGRAM_BOT_TOKEN"]);
  let tgCard: IntegrationCard = {
    id: "telegram", name: "Telegram bot", kind: "messaging", configured: hasToken, status: hasToken ? "error" : "not_configured",
    detail: hasToken ? "Checking…" : "Bot token secret is missing.", capabilities: ["Store & checkout", "Stars payments", "Tasks & referrals", "Broadcasts"],
    lastSuccess: null, lastError: null, lastErrorAt: null, products: null, syncable: false,
  };
  if (hasToken) {
    try {
      const [me, hook] = await Promise.all([
        tg<{ username: string }>("getMe"),
        tg<{ url: string; last_error_message?: string; last_error_date?: number }>("getWebhookInfo"),
      ]);
      const ok = Boolean(me.ok) && Boolean(hook.result?.url);
      tgCard = {
        ...tgCard,
        status: ok ? "connected" : "error",
        detail: me.ok ? `@${me.result?.username} · webhook ${hook.result?.url ? "set" : "not set"}` : (me.description ?? "Token rejected"),
        lastSuccess: ok ? new Date().toISOString() : null,
        lastError: hook.result?.last_error_message ?? null,
        lastErrorAt: hook.result?.last_error_date ? new Date(hook.result.last_error_date * 1000).toISOString() : null,
      };
    } catch (err) {
      tgCard = { ...tgCard, detail: err instanceof Error ? err.message : "Could not reach Telegram." };
    }
  }
  cards.push(tgCard);

  // Suppliers
  const supplierSettings = await getSettings();
  const { data: storeRows } = await db.from("products").select("reseller_product_id, supplier_removed").not("reseller_product_id", "is", null);
  for (const s of await supplierDirectory()) {
    // A removed reseller the owner deleted from this list stays out of sight; its order history is untouched.
    if (supplierSettings[`supplier_hidden_${s.id}`] === "true") continue;
    const customUrl = s.feed?.feed_url ?? (s.id === "custom" ? supplierSettings[CUSTOM_RESELLER_URL_KEY] : undefined);
    const configured = s.id === "custom" ? Boolean(customUrl) : Boolean(s.feed || (s.secret && process.env[s.secret]));
    const removed = supplierSettings[`supplier_disabled_${s.id}`] === "true";
    const runs = await lastRuns(db, s.id);
    const products = (storeRows ?? []).filter((r) => !r.supplier_removed && supplierOf(r.reseller_product_id) === s.id).length;
    const check = removed
      ? { ok: false, detail: "Removed from this store. Imports stopped; previous orders retained." }
      : configured
        ? await checkSupplier(s, customUrl)
        : { ok: false, detail: s.id === "custom" ? "Add your HTTPS JSON feed URL above, then select Save & sync products." : `${s.secret} secret is missing.` };
    cards.push({
      id: s.id, name: s.name, kind: "supplier", configured, status: removed || !configured ? "not_configured" : check.ok ? "connected" : "error",
      detail: check.detail, capabilities: s.capabilities, ...runs, products, syncable: configured && !removed, removed,
      endpoint: customUrl ? customFeedDisplayUrl(customUrl) : s.id === "digihup" ? "shorky-new-production.up.railway.app · DIGIHUP" : s.id === "reseller" ? "Original reseller · products / balance API" : "No feed URL saved",
      ...(customUrl ? { feedUrl: customUrl } : {}),
      margin: supplierSettings[`supplier_margin_${s.id}`] !== undefined ? Number(supplierSettings[`supplier_margin_${s.id}`]) : null,
    });
  }

  // Email delivery
  const settings = await getSettings();
  const emailReady = Boolean(process.env["LOVABLE_API_KEY"]);
  cards.push({
    id: "email", name: "Order email delivery", kind: "email", configured: emailReady, status: emailReady ? "connected" : "not_configured",
    detail: emailReady ? "Website orders are emailed from the store's own domain once it is verified. Details are always saved under My orders." : "Email sending is not available. Website buyers still see their details under My orders.",
    capabilities: ["Delivery emails to buyers"], lastSuccess: null, lastError: null, lastErrorAt: null, products: null, syncable: false,
  });

  // AI
  const aiReady = Boolean(process.env["LOVABLE_API_KEY"]);
  cards.push({
    id: "ai", name: "Lovable AI", kind: "ai", configured: aiReady, status: aiReady ? "connected" : "not_configured",
    detail: aiReady ? "Powers the shopping assistant and email drafts." : "AI key is missing.",
    capabilities: ["Shopping assistant", "Delivery email drafts"], lastSuccess: null, lastError: null, lastErrorAt: null, products: null, syncable: false,
  });
  return cards;
});

/** Takes an already removed reseller off the Connections list. Nothing else changes: its products were hidden when it was removed. */
export const integrationsForgetSupplier = createServerFn({ method: "POST" }).middleware([requireAdminPassword])
  .inputValidator((input: unknown) => z.object({ id: z.string().regex(/^(reseller|digihup|custom|api[0-9]+)$/) }).parse(input))
  .handler(async ({ data }) => {
    const { db, getSettings, clearSettingsCache, logActivity } = await import("@/lib/hub.server");
    clearSettingsCache();
    if ((await getSettings())[`supplier_disabled_${data.id}`] !== "true") throw new Error("Remove this API and its products first, then delete it from the list.");
    const { error } = await db.from("app_settings").upsert({ key: `supplier_hidden_${data.id}`, value: "true", updated_at: new Date().toISOString() });
    if (error) throw new Error("Could not delete this connection. Please try again.");
    clearSettingsCache();
    await logActivity("integrations", "Removed supplier deleted from list", "success", data.id);
    return { ok: true };
  });

export const integrationsSync = createServerFn({ method: "POST" }).middleware([requireAdminPassword]).handler(async () => {
  const { syncSuppliers } = await import("@/lib/reseller.server");
  const { logActivity } = await import("@/lib/hub.server");
  const result = await syncSuppliers("manual");
  const summary = result.suppliers.map((s) => `${s.id}: ${s.ok ? `${s.total} products (${s.added} new)` : `failed — ${s.error}`}`).join(" · ");
  await logActivity("integrations", "Supplier sync", result.suppliers.every((s) => s.ok) ? "success" : "warning", summary);
  return result;
});

export const saveCustomResellerFeed = createServerFn({ method: "POST" })
  .middleware([requireAdminPassword])
  .inputValidator((input: unknown) => z.object({ url: z.string().trim().min(1).max(2000) }).parse(input))
  .handler(async ({ data }) => {
    const { normalizeCustomFeedUrl, CUSTOM_RESELLER_URL_KEY } = await import("@/lib/custom-reseller");
    const url = normalizeCustomFeedUrl(data.url);
    const { db, clearSettingsCache, logActivity } = await import("@/lib/hub.server");
    const { error } = await db.from("app_settings").upsert({ key: CUSTOM_RESELLER_URL_KEY, value: url, updated_at: new Date().toISOString() });
    if (error) throw new Error("Could not save the feed URL. Please try again.");
    clearSettingsCache();
    try {
      const { syncSuppliers } = await import("@/lib/reseller.server");
      const result = await syncSuppliers("manual", "custom");
      const sync = result.suppliers[0];
      if (!sync) throw new Error("The custom feed is disabled. Existing products were left unchanged.");
      if (!sync.ok) throw new Error(sync.error ?? "Feed sync failed.");
      await logActivity("integrations", "Custom reseller feed sync", "success", `${sync.total} products (${sync.added} new)`);
      return { url, sync: { total: sync.total, added: sync.added, updated: sync.updated } };
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "Feed sync failed.";
      await logActivity("integrations", "Custom reseller feed sync", "error", message);
      throw new Error(`Feed URL saved, but sync failed: ${message} Previous products and selling prices were kept.`);
    }
  });

export const integrationsHistory = createServerFn({ method: "POST" }).middleware([requireAdminPassword]).handler(async () => {
  const { db } = await import("@/lib/hub.server");
  const { data, error } = await db.from("integration_sync_runs").select("*").order("started_at", { ascending: false }).limit(100);
  if (error) throw new Error("Could not load sync history.");
  return data ?? [];
});

/** Atomic removal prevents concurrent cron imports from republishing the catalogue. */
export const integrationsRemoveSupplier = createServerFn({ method: "POST" }).middleware([requireAdminPassword])
  .inputValidator((input: unknown) => z.object({ id: z.string().regex(/^(reseller|digihup|custom|api[0-9]+)$/) }).parse(input))
  .handler(async ({ data }) => {
    const { db, logActivity } = await import("@/lib/hub.server");
    const result = await db.rpc("shop_remove_supplier", { _provider: data.id });
    if (result.error) throw new Error("Could not remove supplier products.");
    if (data.id.startsWith("api")) { const { forgetResellerFeedKey } = await import("./reseller-feeds.server"); await forgetResellerFeedKey(data.id); }
    await logActivity("integrations", "Supplier removed", "warning", `${data.id}: ${result.data} products hidden; history retained`);
    return { removed: Number(result.data) };
  });

const supplierIdSchema = z.string().regex(/^(reseller|digihup|custom|api[0-9]+)$/);
export const addResellerFeed = createServerFn({ method: "POST" }).middleware([requireAdminPassword])
  .inputValidator((input: unknown) => z.object({ name: z.string().trim().min(1).max(100), url: z.string().trim().min(1).max(2000), key: z.string().trim().max(4096), percent: z.number().min(0).max(1000) }).parse(input))
  .handler(async ({ data }) => {
    const { normalizeCustomFeedUrl } = await import("./custom-reseller");
    const { createResellerFeed } = await import("./reseller-feeds.server");
    const { db, clearSettingsCache } = await import("./hub.server");
    const feed = await createResellerFeed({ name: data.name, url: normalizeCustomFeedUrl(data.url), key: data.key || null });
    const { error } = await db.from("app_settings").upsert({ key: `supplier_margin_${feed.id}`, value: String(data.percent) });
    if (error) throw new Error("API saved but percentage failed. Apply it on its card.");
    clearSettingsCache();
    const { syncSuppliers } = await import("./reseller.server");
    try { const result = await syncSuppliers("manual", feed.id); return { id: feed.id, error: null, total: result.suppliers[0]?.total ?? 0 }; }
    catch { return { id: feed.id, error: "API saved securely, but import failed. Check its address and credentials, then sync again.", total: 0 }; }
  });
export const applyResellerMargin = createServerFn({ method: "POST" }).middleware([requireAdminPassword])
  .inputValidator((input: unknown) => z.object({ id: supplierIdSchema, percent: z.number().min(0).max(1000) }).parse(input))
  .handler(async ({ data }) => {
    const { applySupplierMargin, resolveDuplicates } = await import("./reseller-feeds.server");
    const { clearSettingsCache } = await import("./hub.server");
    const result = await applySupplierMargin(data.id as import("./supplier-policy").SupplierId, data.percent);
    clearSettingsCache(); await resolveDuplicates(); return result;
  });
export const resellerProducts = createServerFn({ method: "POST" }).middleware([requireAdminPassword])
  .inputValidator((input: unknown) => z.object({ id: supplierIdSchema }).parse(input))
  .handler(async ({ data }) => { const { supplierProducts } = await import("./reseller-feeds.server"); return supplierProducts(data.id as import("./supplier-policy").SupplierId); });
export const setResellerProductMargin = createServerFn({ method: "POST" }).middleware([requireAdminPassword])
  .inputValidator((input: unknown) => z.union([
    z.object({ productId: z.string().uuid(), percent: z.number().min(0).max(1000).nullable() }).strict(),
    z.object({ productId: z.string().uuid(), priceUsd: z.number().positive().max(100000) }).strict(),
  ]).parse(input))
  .handler(async ({ data }) => {
    const { setProductPricing, resolveDuplicates } = await import("./reseller-feeds.server");
    const result = await setProductPricing(data.productId, "priceUsd" in data ? { priceUsd: data.priceUsd } : { percent: data.percent });
    await resolveDuplicates(); return result;
  });
export const resellerDuplicates = createServerFn({ method: "POST" }).middleware([requireAdminPassword])
  .handler(async () => { const { duplicateOverview } = await import("./reseller-feeds.server"); return duplicateOverview(); });
export const correctResellerMatch = createServerFn({ method: "POST" }).middleware([requireAdminPassword])
  .inputValidator((input: unknown) => z.discriminatedUnion("action", [z.object({ action: z.literal("separate"), id: z.string().uuid() }), z.object({ action: z.literal("join"), id: z.string().uuid(), withId: z.string().uuid() })]).parse(input))
  .handler(async ({ data }) => { const { setProductMatch } = await import("./reseller-feeds.server"); return setProductMatch(data); });
