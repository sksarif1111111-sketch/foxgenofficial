/**
 * Supplier (reseller API) adapters and the shared catalogue sync.
 * Each provider has its own adapter because their response shapes differ.
 * Credentials are read from server secrets only and never returned to the browser.
 */
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { resellerRows } from "./reseller-rows.server";
import { supplierOf, supplierEnabled, supplierMargin, type SupplierId } from "./supplier-policy";
import { supplierFailure } from "./supplier-errors";
import { CUSTOM_RESELLER_URL_KEY, crmCurrency, initialCustomPrices, marginPrices, fixedPrices, rowDiffers } from "./custom-reseller";
import { decryptFeedKey, listResellerFeeds, resolveDuplicates, type ResellerFeed } from "./reseller-feeds.server";
import { fetchCustomResellerProducts } from "./custom-reseller.server";
import { wellFormed, wellFormedText } from "./product-form";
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
/** Addresses of the built-in suppliers, for display in Admin (host only). */
export const SUPPLIER_ADDRESSES: Record<string, string> = { reseller: RESELLER_URL, digihup: DIGIHUP_URL };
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
  // Cutting at a fixed length can split an emoji in two; the broken half is dropped.
  return text ? wellFormedText(text.slice(0, max)) : null;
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

/**
 * Pulls every supplier, refreshes wholesale data on CRM products and publishes/updates
 * live store products by `reseller_product_id`.
 * A reseller with a saved margin has every product priced at live cost + margin on each run;
 * without a margin, existing store prices are never overwritten. Stars prices, emoji, images and
 * other store edits are always kept. A failing supplier is skipped and its products are left untouched.
 */
/** One product that cannot be saved must not stop the others: its failure is counted and the run goes on. */
async function catalogueBatches<T>(items: T[], work: (item: T) => Promise<void>, failed?: (item: T, reason: string) => void) {
  for (let from = 0; from < items.length; from += 6) {
    await Promise.all(items.slice(from, from + 6).map((item) => work(item).catch((error: unknown) => {
      if (!failed) throw error;
      failed(item, error instanceof Error ? error.message : "Save failed");
    })));
  }
}

export async function syncSuppliers(trigger: "manual" | "auto", only?: SupplierId) {
  const { acquireLock, releaseLock } = await import("./hub.server");
  if (!await acquireLock("reseller-catalogue:sync", 180000)) throw new Error("A supplier sync is already running. Try again after it finishes.");
  try { return await syncSuppliersLocked(trigger, only); }
  finally { await releaseLock("reseller-catalogue:sync"); }
}

async function syncSuppliersLocked(trigger: "manual" | "auto", only?: SupplierId) {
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
  const results: PromiseSettledResult<SupplierProduct[]>[] = [];
  for (let from = 0; from < enabled.length; from += 4) results.push(...await Promise.allSettled(enabled.slice(from, from + 4).map((s): Promise<SupplierProduct[]> => s.feed
    ? fetchAddedFeed(s.feed).then(result => result.products)
    : s.id === "reseller"
      ? fetchResellerProducts()
      : s.id === "digihup"
        ? fetchDigihupProducts()
        : fetchCustomResellerProducts(settings[CUSTOM_RESELLER_URL_KEY]!).then(result => result.products))));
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
  // Supplier text can hold half-cut emoji or NUL bytes, which the database rejects for the whole request.
  const list: SupplierProduct[] = wellFormed(okSuppliers.flatMap((id) => bySupplier[id]!.list));
  const db = supabaseAdmin;
  const now = new Date().toISOString();
  const counts: Record<string, { total: number; added: number; updated: number }> = {};
  for (const { id } of enabled) counts[id] = { total: bySupplier[id]!.list.length, added: 0, updated: 0 };
  const unsaved: Record<string, number> = {};
  const noteFailure = (p: SupplierProduct, reason: string) => {
    const supplier = supplierOf(p.id) ?? "reseller";
    unsaved[supplier] = (unsaved[supplier] ?? 0) + 1;
    console.error("supplier product not saved", supplier, reason.slice(0, 120));
  };
  const storeRows = await resellerRows((from, to) => db.from("products").select("id, reseller_product_id, supplier_removed, own_stock, supplier_content_locked, price_usdt, price_inr, margin_override, markup_fixed, markup_fixed_inr, name, stock_mode, stock_quantity, availability, description, short_description, installation_instructions, features, extra_sections, duration_label, warranty_label").not("reseller_product_id", "is", null).order("id").range(from, to));
  // A product's own percentage, set by the owner, wins over its reseller's general percentage.
  const ownMargin = new Map((storeRows ?? []).filter(r => r.margin_override != null).map((r) => [r.reseller_product_id as string, Number(r.margin_override)]));
  // The owner's own price is kept as a fixed difference above cost and wins over every percentage.
  const ownFixed = new Map((storeRows ?? []).filter(r => r.markup_fixed != null).map((r) => [r.reseller_product_id as string, { usd: Number(r.markup_fixed), inr: r.markup_fixed_inr == null ? null : Number(r.markup_fixed_inr) }]));
  const priced = (p: SupplierProduct) => {
    const supplier = supplierOf(p.id);
    const margin = ownMargin.get(p.id) ?? (supplier ? supplierMargin(supplier, settings) : null);
    const wholesale = Math.max(0, Number(p.wholesale_price) || 0);
    const fixed = ownFixed.get(p.id);
    if (fixed !== undefined && wholesale > 0) return fixedPrices(wholesale, String(p.currency ?? "USD"), fixed.usd, inrRate, fixed.inr);
    return margin !== null && wholesale > 0 ? marginPrices(wholesale, String(p.currency ?? "USD"), margin, inrRate) : null;
  };

  const existing = await resellerRows((from, to) => db.from("crm_products").select("id, reseller_product_id, name, wholesale_price, default_cost_price, reseller_currency, reseller_stock, description, default_sale_price, currency").not("reseller_product_id", "is", null).order("id").range(from, to));
  const known = new Map((existing ?? []).map((r) => [r.reseller_product_id as string, r]));
  const seenIds = new Set<string>();
  await catalogueBatches(list, async (p) => {
    if (seenIds.has(p.id)) return; // never create duplicates from a repeated API row
    seenIds.add(p.id);
    const wholesale = Math.max(0, Number(p.wholesale_price) || 0);
    const auto = priced(p);
    const common = {
      name: wellFormedText(String(p.name).slice(0, 200)),
      wholesale_price: wholesale,
      default_cost_price: wholesale,
      reseller_currency: String(p.currency ?? "USDT").slice(0, 10),
      reseller_stock: Number.isFinite(Number(p.stock)) ? Number(p.stock) : null,
      description: plainText(p.description),
      last_synced_at: now,
      ...(auto ? { default_sale_price: auto.usd, currency: "USD" } : {}),
    };
    const row = known.get(p.id);
    if (row) {
      // Checked every couple of minutes: only write when the supplier actually changed something.
      if (!rowDiffers(row, common, ["last_synced_at"])) return;
      const { error: e } = await db.from("crm_products").update(common).eq("id", row.id);
      if (e) throw new Error(e.message);
    } else {
      const { error: e } = await db.from("crm_products").insert({ default_sale_price: wholesale, ...common, reseller_product_id: p.id, currency: crmCurrency(p.currency), active: true });
      if (e) throw new Error(e.message);
    }
  }, noteFailure);

  const crmRows = await resellerRows((from, to) => db.from("crm_products").select("reseller_product_id, default_sale_price").not("reseller_product_id", "is", null).order("id").range(from, to));
  const sellPrice = new Map((crmRows ?? []).map((r) => [r.reseller_product_id as string, Number(r.default_sale_price)]));
  const inStore = new Map((storeRows ?? []).map((r) => [r.reseller_product_id as string, r]));
  const removed = new Set((storeRows ?? []).filter(r => r.supplier_removed).map(r => r.reseller_product_id));
  const seen = new Set<string>();
  let order = 0;
  await catalogueBatches(list, async (p) => {
    if (seen.has(p.id) || removed.has(p.id)) return;
    seen.add(p.id);
    const supplier = supplierOf(p.id);
    if (!supplier || !counts[supplier]) return;
    const stock = Number.isFinite(Number(p.stock)) ? Math.max(0, Math.floor(Number(p.stock))) : null;
    const auto = priced(p);
    const current = inStore.get(p.id);
    // The owner sells this one from his own stock: the reseller's stock must not touch it (price still follows).
    const supplierStock = current?.own_stock ? {} : {
      stock_mode: stock === null ? "manual" : "tracked",
      stock_quantity: stock,
      availability: stock === 0 ? "out_of_stock" : "in_stock",
    };
    const refresh = {
      name: wellFormedText(String(p.name).slice(0, 200)),
      ...supplierStock,
      updated_at: now,
      ...(current?.supplier_content_locked ? {} : {
        ...(p.description !== undefined ? { description: plainText(p.description), short_description: plainText(p.description, 160) } : {}),
        ...(p.delivery_instruction !== undefined ? { installation_instructions: plainText(p.delivery_instruction) } : {}),
        ...(p.features !== undefined ? { features: p.features } : {}),
        ...(p.extra_sections !== undefined ? { extra_sections: p.extra_sections } : {}),
        ...(p.duration_label !== undefined ? { duration_label: p.duration_label } : {}),
        ...(p.warranty_label !== undefined ? { warranty_label: p.warranty_label } : {}),
      }),
    };
    if (current) {
      const oldUsd = Number(current.price_usdt), oldInr = Number(current.price_inr);
      const changed = auto && (oldUsd !== auto.usd || oldInr !== auto.inr);
      counts[supplier].updated++;
      if (!changed && !rowDiffers(current, refresh, ["updated_at"])) return;
      const { error: e } = await db.from("products").update(changed ? { ...refresh, price_usdt: auto.usd, price_inr: auto.inr, price: auto.usd } : refresh).eq("id", current.id);
      if (e) throw new Error(e.message);
    } else {
      // A feed that gave no usable cost is not listed: a product must never appear at a price of zero.
      if (!(Math.max(0, Number(p.wholesale_price) || 0) > 0)) { noteFailure(p, "no price in feed"); return; }
      // Without a margin a new product starts at the CRM selling price until the owner prices it.
      // A saved selling price of zero (an earlier run without a cost) is not a price: fall back to the cost.
      const crmPrice = sellPrice.get(p.id);
      const base = crmPrice && crmPrice > 0 ? crmPrice : Math.max(0, Number(p.wholesale_price) || 0);
      const start = initialCustomPrices(base, String(p.currency ?? "USD"), inrRate);
      const plain = supplier === "reseller" || supplier === "digihup";
      const usdPrice = auto ? auto.usd : plain ? base : start.usd;
      const inrPrice = auto ? auto.inr : plain ? Math.round(base * 10000) / 100 : start.inr;
      if (!(usdPrice > 0)) { noteFailure(p, "no selling price"); return; }
      const { error: e } = await db.from("products").insert({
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
        max_per_order: 100,
        status: "active",
        // New arrivals wait in Admin › Product management › New products until the owner publishes them.
        shop_published: false,
        review_pending: true,
        shop_order: 100 + order++,
      }).select("id").single();
      if (e) throw new Error(e.message);
      counts[supplier].added++;
    }
  }, noteFailure);
  // Products a working supplier no longer lists go out of stock (kept for order history).
  await catalogueBatches([...inStore], async ([rid, row]) => {
    const supplier = supplierOf(rid);
    if (!supplier) return;
    if (seen.has(rid) || row.own_stock || !okSuppliers.includes(supplier) || row.availability === "out_of_stock") return;
    await db.from("products").update({ availability: "out_of_stock", updated_at: now }).eq("id", row.id);
  });

  // One listing per product: the cheapest reseller's copy stays visible, the others are hidden.
  await resolveDuplicates();
  const { processResellerNotices } = await import("./bot-alerts.server");
  await processResellerNotices().catch(() => undefined);

  for (const { id } of enabled) {
    const err = bySupplier[id]!.error;
    const skipped = unsaved[id] ?? 0;
    await recordRun(id, trigger, err ? "failed" : skipped ? "partial" : "success", counts[id]!, err ?? (skipped ? `${skipped} product${skipped === 1 ? "" : "s"} could not be saved (missing price or unreadable text); every other product was updated.` : null), started);
  }
  return {
    suppliers: enabled.map((s) => ({ id: s.id, name: s.name, ok: !bySupplier[s.id]!.error, error: bySupplier[s.id]!.error, ...counts[s.id]! })),
  };
}

