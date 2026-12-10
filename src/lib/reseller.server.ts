/**
 * Supplier (reseller API) adapters and the shared catalogue sync.
 * Each provider has its own adapter because their response shapes differ.
 * Credentials are read from server secrets only and never returned to the browser.
 */
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { supplierOf, supplierEnabled, supplierMargin, type SupplierId } from "./supplier-policy";
import { supplierFailure } from "./supplier-errors";
import { CUSTOM_RESELLER_URL_KEY, initialCustomPrices, marginPrices } from "./custom-reseller";
import { decryptFeedKey, listResellerFeeds, resolveDuplicates, type ResellerFeed } from "./reseller-feeds.server";
import { fetchCustomResellerProducts } from "./custom-reseller.server";
export { supplierOf } from "./supplier-policy";
export type { SupplierId } from "./supplier-policy";

export const SUPPLIERS: Array<{ id: SupplierId; name: string; secret: string | null; capabilities: string[] }> = [
  { id: "reseller", name: "Reseller API (original supplier)", secret: "RESELLER_API_KEY", capabilities: ["Products", "Wholesale price", "Stock", "Balance"] },
  { id: "digihup", name: "DIGIHUP", secret: "DIGIHUP_API_KEY", capabilities: ["Products", "Wholesale price", "Stock", "Instructions"] },
  { id: "custom", name: "Custom reseller product feed", secret: null, capabilities: ["Products", "Wholesale price", "Stock", "Product details"] },
];

export type SupplierProduct = {
  id: string;
  name: string;
  wholesale_price: number;
  currency?: string;
  stock?: number;
  description?: string;
  delivery_instruction?: string;
  emoji?: string;
  image_url?: string;
  features?: string[];
  extra_sections?: Array<{ title: string; text: string }>;
  duration_label?: string;
  warranty_label?: string;
};

const RESELLER_URL = "https://eygkdpfjrjwwbiackfpr.supabase.co/functions/v1/reseller-api";
const DIGIHUP_URL = "https://shorky-new-production.up.railway.app/api/reseller/v1";
/** DIGIHUP ids are namespaced so they never collide with the first supplier's ids. */
export const DIGIHUP_PREFIX = "digihup:";

/** Supplier descriptions use Telegram HTML; the store shows plain text. */
export function plainText(html: unknown, max = 2000): string | null {
  if (typeof html !== "string") return null;
  const text = html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return text ? text.slice(0, max) : null;
}

async function getJson(url: string, key: string, provider: string) {
  let res: Response;
  try {
    res = await fetch(url, { headers: { Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(20000) });
  } catch (err) {
    const timeout = err instanceof Error && err.name === "TimeoutError";
    throw new Error(timeout ? `${provider} did not respond within 20 seconds.` : `Could not reach ${provider}.`);
  }
  const json = (await res.json().catch(() => null)) as Record<string, unknown> | null;
  if (!res.ok || !json || json["ok"] === false) {
    console.error("supplier api error", provider, res.status);
    throw new Error(supplierFailure(res.status, provider, json));
  }
  return json;
}

async function callReseller(action: string) {
  const key = process.env["RESELLER_API_KEY"];
  if (!key) throw new Error("Reseller API key is not configured.");
  return getJson(`${RESELLER_URL}?action=${encodeURIComponent(action)}`, key, "Reseller API");
}

export async function resellerBalance() {
  const json = await callReseller("balance");
  const r = (json["reseller"] ?? {}) as { name?: string; balance?: number };
  return { name: String(r.name ?? ""), balance: Number(r.balance ?? 0) };
}

async function fetchResellerProducts(): Promise<SupplierProduct[]> {
  const json = await callReseller("products");
  const list = Array.isArray(json["products"]) ? (json["products"] as SupplierProduct[]) : [];
  return list.filter((p) => p && typeof p.id === "string" && typeof p.name === "string");
}

type DigihupProduct = {
  id: string;
  name: string;
  description?: string;
  short_description?: string;
  emoji?: string | null;
  price: string;
  currency?: string;
  stock: number | null;
  unlimited_stock?: boolean;
  public_instructions?: string;
};

async function fetchDigihupProducts(maxPages = 20): Promise<SupplierProduct[]> {
  const key = process.env["DIGIHUP_API_KEY"];
  if (!key) throw new Error("DIGIHUP API key is not configured.");
  const out: SupplierProduct[] = [];
  for (let page = 0; page < maxPages; page++) {
    const json = (await getJson(`${DIGIHUP_URL}/products?page=${page}`, key, "DIGIHUP")) as {
      data?: { items?: DigihupProduct[]; has_next?: boolean };
    };
    for (const p of json.data?.items ?? []) {
      if (!p?.id || !p.name) continue;
      out.push({
        id: DIGIHUP_PREFIX + p.id,
        name: p.name,
        wholesale_price: Number(p.price) || 0,
        currency: p.currency ?? "USD",
        stock: p.unlimited_stock ? undefined : (p.stock ?? 0),
        description: p.description || p.short_description,
        delivery_instruction: p.public_instructions,
        emoji: p.emoji ?? undefined,
      });
    }
    if (!json.data?.has_next) break;
  }
  return out;
}

export type SupplierEntry = { id: SupplierId; name: string; secret: string | null; capabilities: string[]; feed?: ResellerFeed };

/** Built-in suppliers plus every reseller API the owner added in Admin. */
export async function supplierDirectory(): Promise<SupplierEntry[]> {
  const feeds = await listResellerFeeds();
  return [...SUPPLIERS, ...feeds.map((feed) => ({ id: feed.id, name: feed.name, secret: null, capabilities: ["Products", "Wholesale price", "Stock", "Product details"], feed }))];
}

function fetchAddedFeed(feed: ResellerFeed) {
  return fetchCustomResellerProducts(feed.feed_url, { key: decryptFeedKey(feed.key_cipher), prefix: `${feed.id}:` });
}

/** Lightweight health check: verifies the connection without changing any data. */
export async function checkSupplier(supplier: Pick<SupplierEntry, "id" | "feed">, customUrl?: string): Promise<{ ok: boolean; detail: string }> {
  const { id } = supplier;
  try {
    if (id === "reseller") {
      const b = await resellerBalance();
      return { ok: true, detail: `Balance ${b.balance.toFixed(2)}${b.name ? ` · ${b.name}` : ""}` };
    }
    if (supplier.feed || id === "custom") {
      if (!supplier.feed && !customUrl) return { ok: false, detail: "No product-list address saved." };
      const result = supplier.feed ? await fetchAddedFeed(supplier.feed) : await fetchCustomResellerProducts(customUrl!);
      const skipped = result.skipped ? ` · ${result.skipped} rows skipped` : "";
      return { ok: true, detail: `${result.products.length} products detected${skipped}` };
    }
    const items = await fetchDigihupProducts(1);
    return { ok: true, detail: `${items.length} products on the first page` };
  } catch (err) {
    return { ok: false, detail: err instanceof Error ? err.message : "Check failed" };
  }
}

async function recordRun(provider: string, trigger: "manual" | "auto", status: "success" | "partial" | "failed", counts: { total: number; added: number; updated: number }, message: string | null, started: string) {
  await supabaseAdmin.from("integration_sync_runs").insert({
    provider,
    trigger,
    status,
    total: counts.total,
    added: counts.added,
    updated: counts.updated,
    message,
    started_at: started,
    finished_at: new Date().toISOString(),
  });
}

const money = (usd: number, inr: number) => `$${usd.toFixed(2)} · ₹${Math.round(inr)}`;
/** Per run, so one large supplier change never floods bot users. */
const MAX_NEW_NOTICES = 10;
const MAX_PRICE_NOTICES = 15;
const PRICE_NOTICE_COOLDOWN_MS = 2 * 3600_000;

/**
 * Pulls every supplier, refreshes wholesale data on CRM products and publishes/updates
 * live store products by `reseller_product_id`.
 * A reseller with a saved margin has every product priced at live cost + margin on each run;
 * without a margin, existing store prices are never overwritten. Stars prices, emoji, images and
 * other store edits are always kept. A failing supplier is skipped and its products are left untouched.
 */
export async function syncSuppliers(trigger: "manual" | "auto", only?: SupplierId) {
  const started = new Date().toISOString();
  const [controlResult, feedResult, directory] = await Promise.all([
    supabaseAdmin.from("app_settings").select("key,value").like("key", "supplier\\_%"),
    supabaseAdmin.from("app_settings").select("key,value").in("key", [CUSTOM_RESELLER_URL_KEY, "inr_per_usd"]),
    supplierDirectory(),
  ]);
  if (controlResult.error || feedResult.error) throw new Error("Could not check supplier controls; sync stopped.");
  const settings = Object.fromEntries([...(controlResult.data ?? []), ...(feedResult.data ?? [])].map(r => [r.key, r.value ?? ""]));
  const inrRate = Number(settings["inr_per_usd"]);
  const configured = (supplier: SupplierEntry) => supplier.feed
    ? true
    : supplier.id === "custom"
      ? Boolean(settings[CUSTOM_RESELLER_URL_KEY])
      : Boolean(supplier.secret && process.env[supplier.secret]);
  const enabled = directory.filter(s => (!only || s.id === only) && supplierEnabled(s.id, settings) && configured(s));
  if (!enabled.length) return { suppliers: [] };
  const results = await Promise.allSettled(enabled.map((s): Promise<SupplierProduct[]> => s.feed
    ? fetchAddedFeed(s.feed).then(result => result.products)
    : s.id === "reseller"
      ? fetchResellerProducts()
      : s.id === "digihup"
        ? fetchDigihupProducts()
        : fetchCustomResellerProducts(settings[CUSTOM_RESELLER_URL_KEY]!).then(result => result.products)));
  const bySupplier: Record<string, { list: SupplierProduct[]; error: string | null }> = {};
  enabled.forEach(({ id }, i) => {
    const r = results[i];
    bySupplier[id] = { list: [], error: null };
    if (!r) return;
    if (r.status === "fulfilled") bySupplier[id].list = r.value;
    else bySupplier[id].error = r.reason instanceof Error ? r.reason.message : "Sync failed";
  });
  const okSuppliers = enabled.map(s => s.id).filter((id) => !bySupplier[id]!.error);
  if (!okSuppliers.length) {
    for (const { id } of enabled) {
      await recordRun(id, trigger, "failed", { total: 0, added: 0, updated: 0 }, bySupplier[id]!.error, started);
    }
    throw new Error(enabled.map(s => bySupplier[s.id]!.error).filter(Boolean).join(" ") + " Previous products and prices were kept; bot menus remain available.");
  }
  const list = okSuppliers.flatMap((id) => bySupplier[id]!.list);
  const db = supabaseAdmin;
  const now = new Date().toISOString();
  const counts: Record<string, { total: number; added: number; updated: number }> = {};
  for (const { id } of enabled) counts[id] = { total: bySupplier[id]!.list.length, added: 0, updated: 0 };
  const priced = (p: SupplierProduct) => {
    const supplier = supplierOf(p.id);
    const margin = supplier ? supplierMargin(supplier, settings) : null;
    const wholesale = Math.max(0, Number(p.wholesale_price) || 0);
    return margin !== null && wholesale > 0 ? marginPrices(wholesale, String(p.currency ?? "USD"), margin, inrRate) : null;
  };

  const { data: existing, error } = await db.from("crm_products").select("id, reseller_product_id").not("reseller_product_id", "is", null);
  if (error) throw new Error(error.message);
  const known = new Map((existing ?? []).map((r) => [r.reseller_product_id as string, r.id]));
  const seenIds = new Set<string>();
  for (const p of list) {
    if (seenIds.has(p.id)) continue; // never create duplicates from a repeated API row
    seenIds.add(p.id);
    const wholesale = Math.max(0, Number(p.wholesale_price) || 0);
    const auto = priced(p);
    const common = {
      name: String(p.name).slice(0, 200),
      wholesale_price: wholesale,
      default_cost_price: wholesale,
      reseller_currency: String(p.currency ?? "USDT").slice(0, 10),
      reseller_stock: Number.isFinite(Number(p.stock)) ? Number(p.stock) : null,
      description: plainText(p.description),
      last_synced_at: now,
      ...(auto ? { default_sale_price: auto.usd } : {}),
    };
    const id = known.get(p.id);
    if (id) {
      const { error: e } = await db.from("crm_products").update(common).eq("id", id);
      if (e) throw new Error(e.message);
    } else {
      const { error: e } = await db.from("crm_products").insert({ default_sale_price: wholesale, ...common, reseller_product_id: p.id, currency: String(p.currency ?? "USD").toUpperCase().slice(0, 10), active: true });
      if (e) throw new Error(e.message);
    }
  }

  const { data: crmRows, error: crmErr } = await db.from("crm_products").select("reseller_product_id, default_sale_price").not("reseller_product_id", "is", null);
  if (crmErr) throw new Error(crmErr.message);
  const sellPrice = new Map((crmRows ?? []).map((r) => [r.reseller_product_id as string, Number(r.default_sale_price)]));
  const { data: storeRows, error: storeErr } = await db.from("products").select("id, reseller_product_id, supplier_removed, price_usdt, price_inr").not("reseller_product_id", "is", null);
  if (storeErr) throw new Error(storeErr.message);
  const inStore = new Map((storeRows ?? []).map((r) => [r.reseller_product_id as string, r]));
  const removed = new Set((storeRows ?? []).filter(r => r.supplier_removed).map(r => r.reseller_product_id));
  /** Suppliers that already had products: only these announce new arrivals, so a first import stays quiet. */
  const established = new Set((storeRows ?? []).map(r => supplierOf(r.reseller_product_id)));
  const added: string[] = [];
  const priceChanges: Array<{ id: string; up: boolean; note: string }> = [];
  const seen = new Set<string>();
  let order = 0;
  for (const p of list) {
    if (seen.has(p.id) || removed.has(p.id)) continue;
    seen.add(p.id);
    const supplier = supplierOf(p.id);
    if (!supplier || !counts[supplier]) continue;
    const stock = Number.isFinite(Number(p.stock)) ? Math.max(0, Math.floor(Number(p.stock))) : null;
    const auto = priced(p);
    const refresh = {
      name: String(p.name).slice(0, 200),
      stock_mode: stock === null ? "manual" : "tracked",
      stock_quantity: stock,
      availability: stock === 0 ? "out_of_stock" : "in_stock",
      updated_at: now,
    };
    const current = inStore.get(p.id);
    if (current) {
      const oldUsd = Number(current.price_usdt), oldInr = Number(current.price_inr);
      const changed = auto && (oldUsd !== auto.usd || oldInr !== auto.inr);
      const { error: e } = await db.from("products").update(changed ? { ...refresh, price_usdt: auto.usd, price_inr: auto.inr, price: auto.usd } : refresh).eq("id", current.id);
      if (e) throw new Error(e.message);
      if (changed && oldUsd > 0 && oldUsd !== auto.usd) {
        priceChanges.push({ id: current.id, up: auto.usd > oldUsd, note: `Was ${money(oldUsd, oldInr)} → now <b>${money(auto.usd, auto.inr)}</b>` });
      }
      counts[supplier].updated++;
    } else {
      // Without a margin a new product starts at the CRM selling price until the owner prices it.
      const base = sellPrice.get(p.id) ?? Math.max(0, Number(p.wholesale_price) || 0);
      const start = initialCustomPrices(base, String(p.currency ?? "USD"), inrRate);
      const plain = supplier === "reseller" || supplier === "digihup";
      const usdPrice = auto ? auto.usd : plain ? base : start.usd;
      const inrPrice = auto ? auto.inr : plain ? Math.round(base * 10000) / 100 : start.inr;
      const { data: created, error: e } = await db.from("products").insert({
        ...refresh,
        price_usdt: usdPrice,
        price_inr: inrPrice,
        price: usdPrice,
        currency: "USD",
        is_free: false,
        reseller_product_id: p.id,
        description: plainText(p.description),
        short_description: plainText(p.description, 160),
        installation_instructions: plainText(p.delivery_instruction),
        image_url: p.image_url ?? null,
        features: p.features ?? [],
        extra_sections: p.extra_sections ?? [],
        duration_label: p.duration_label ?? null,
        warranty_label: p.warranty_label ?? null,
        emoji: p.emoji ?? null,
        product_type: "digital_product",
        delivery_method: "email_manual",
        max_per_order: 5,
        status: "active",
        shop_published: true,
        shop_order: 100 + order++,
      }).select("id").single();
      if (e) throw new Error(e.message);
      if (created && established.has(supplier)) added.push(created.id);
      counts[supplier].added++;
    }
  }
  // Products a working supplier no longer lists go out of stock (kept for order history).
  for (const [rid, row] of inStore) {
    const supplier = supplierOf(rid);
    if (!supplier) continue;
    if (seen.has(rid) || !okSuppliers.includes(supplier)) continue;
    await db.from("products").update({ availability: "out_of_stock", updated_at: now }).eq("id", row.id);
  }

  // One listing per product: the cheapest reseller's copy stays visible, the others are hidden.
  await resolveDuplicates().catch((cause) => console.error("duplicate resolution failed", cause instanceof Error ? cause.message : cause));
  await announceCatalogueChanges(added, priceChanges).catch(() => undefined);

  try { const { autoFillProductImages } = await import("./product-image.server"); await autoFillProductImages(4); } catch { /* pictures are best effort */ }
  for (const { id } of enabled) {
    const err = bySupplier[id]!.error;
    await recordRun(id, trigger, err ? "failed" : "success", counts[id]!, err, started);
  }
  return {
    suppliers: enabled.map((s) => ({ id: s.id, name: s.name, ok: !bySupplier[s.id]!.error, error: bySupplier[s.id]!.error, ...counts[s.id]! })),
  };
}

/** Bot-only notices (never the website): new arrivals and reseller-driven price moves, hidden products skipped. */
async function announceCatalogueChanges(added: string[], priceChanges: Array<{ id: string; up: boolean; note: string }>) {
  if (!added.length && !priceChanges.length) return;
  const { queueProductAlert } = await import("./bot-alerts.server");
  for (const id of added.slice(0, MAX_NEW_NOTICES)) await queueProductAlert("product_new", id, "auto");
  const since = new Date(Date.now() - PRICE_NOTICE_COOLDOWN_MS).toISOString();
  for (const change of priceChanges.slice(0, MAX_PRICE_NOTICES)) {
    const { count } = await supabaseAdmin.from("bot_alerts").select("id", { count: "exact", head: true }).eq("product_id", change.id).in("kind", ["product_price_up", "product_price_down"]).gte("created_at", since);
    if (count) continue;
    await queueProductAlert(change.up ? "product_price_up" : "product_price_down", change.id, "auto", change.note);
  }
}
