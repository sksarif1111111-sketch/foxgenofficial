/**
 * Reseller APIs the owner adds from Admin, and the per-reseller margin.
 * Keys are stored only AES-256-GCM encrypted and are never returned to the browser.
 */
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { resellerRows } from "./reseller-rows.server";
import { marginPrices, fixedPrices, initialCustomPrices, ownerMarkup } from "./custom-reseller";
import { resolveDuplicateGroups, type MatchItem } from "./product-match";
import { supplierOf, type SupplierId } from "./supplier-policy";

export type ResellerFeed = { id: SupplierId; name: string; feed_url: string; key_cipher: string | null };

function cipherKey() {
  const secret = process.env["RESELLER_KEY_ENCRYPTION_SECRET"];
  if (!secret) throw new Error("Reseller key storage is not configured.");
  return createHash("sha256").update(`reseller-feed-key:${secret}`).digest();
}

export function encryptFeedKey(plain: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", cipherKey(), iv);
  const body = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return `v1.${Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64url")}`;
}

export function decryptFeedKey(stored: string | null): string | null {
  if (!stored) return null;
  if (!stored.startsWith("v1.")) throw new Error("Saved reseller key cannot be read. Add the reseller again.");
  const raw = Buffer.from(stored.slice(3), "base64url");
  const decipher = createDecipheriv("aes-256-gcm", cipherKey(), raw.subarray(0, 12));
  decipher.setAuthTag(raw.subarray(12, 28));
  try {
    return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString("utf8");
  } catch {
    throw new Error("Saved reseller key cannot be read. Add the reseller again.");
  }
}

export async function listResellerFeeds(): Promise<ResellerFeed[]> {
  const { data, error } = await supabaseAdmin.from("reseller_feeds").select("id, name, feed_url, key_cipher").order("created_at");
  if (error) throw new Error("Could not read the saved reseller APIs.");
  return (data ?? []) as ResellerFeed[];
}

export async function createResellerFeed(input: { name: string; url: string; key: string | null }): Promise<ResellerFeed> {
  const feeds = await listResellerFeeds();
  const next = feeds.reduce((max, feed) => Math.max(max, Number(feed.id.slice(3)) || 0), 0) + 1;
  const encrypted = input.key ? encryptFeedKey(input.key) : null;
  for (let attempt = 0; attempt < 10; attempt++) {
    const row = { id: `api${next + attempt}`, name: input.name, feed_url: input.url, key_cipher: encrypted };
    const { error } = await supabaseAdmin.from("reseller_feeds").insert(row);
    if (!error) return row as ResellerFeed;
    if (error.code !== "23505") break;
  }
  throw new Error("Could not save the reseller API. Please try again.");
}

/** Removing a reseller also destroys its stored key; the row stays so its id is never reused. */
export async function forgetResellerFeedKey(id: string) {
  const { error } = await supabaseAdmin.from("reseller_feeds").update({ key_cipher: null, updated_at: new Date().toISOString() }).eq("id", id);
  if (error) throw new Error("Supplier removed, but its saved key could not be cleared.");
}

/**
 * Saves the reseller's margin and reprices every one of its store products from the last synced cost.
 * Products without a known cost keep their price rather than becoming free.
 */
export async function applySupplierMargin(id: SupplierId, percent: number) {
  const { acquireLock, releaseLock } = await import("./hub.server");
  if (!await acquireLock("reseller-catalogue:sync", 180000)) throw new Error("A supplier sync is running. Apply your percentage after it finishes.");
  try { return await applySupplierMarginLocked(id, percent); }
  finally { await releaseLock("reseller-catalogue:sync"); }
}

async function applySupplierMarginLocked(id: SupplierId, percent: number) {
  const db = supabaseAdmin;
  const now = new Date().toISOString();
  const saved = await db.from("app_settings").upsert({ key: `supplier_margin_${id}`, value: String(percent), updated_at: now });
  if (saved.error) throw new Error("Could not save the percentage.");
  const [rate, costs, store] = await Promise.all([
    db.from("app_settings").select("value").eq("key", "inr_per_usd").maybeSingle(),
    resellerRows((from, to) => db.from("crm_products").select("id, reseller_product_id, wholesale_price, reseller_currency").not("reseller_product_id", "is", null).order("id").range(from, to)),
    resellerRows((from, to) => db.from("products").select("id, reseller_product_id, price_usdt, price_inr, supplier_removed, margin_override, markup_fixed").not("reseller_product_id", "is", null).order("id").range(from, to)),
  ]);
  if (rate.error) throw new Error("Percentage saved, but prices could not be read. Run Sync suppliers now.");
  const inrRate = Number(rate.data?.value);
  const cost = new Map(costs.map((r) => [r.reseller_product_id as string, r]));
  const jobs: Array<() => PromiseLike<{ error: unknown }>> = [];
  let skipped = 0, kept = 0;
  for (const product of store) {
    const rid = product.reseller_product_id as string;
    if (product.supplier_removed || supplierOf(rid) !== id) continue;
    // A price the owner typed by hand stays; only percentages are replaced.
    if (product.markup_fixed != null) { kept++; continue; }
    const source = cost.get(rid);
    const wholesale = Number(source?.wholesale_price);
    if (!source || !(wholesale > 0)) { skipped++; continue; }
    const price = marginPrices(wholesale, String(source.reseller_currency ?? "USD"), percent, inrRate);
    // "All products" also clears any percentage set on a single product.
    if (Number(product.price_usdt) === price.usd && Number(product.price_inr) === price.inr && product.margin_override === null) continue;
    jobs.push(() => db.from("products").update({ price_usdt: price.usd, price_inr: price.inr, price: price.usd, margin_override: null, updated_at: now }).eq("id", product.id));
    jobs.push(() => db.from("crm_products").update({ default_sale_price: price.usd, currency: "USD", updated_at: now }).eq("id", source.id));
  }
  for (let i = 0; i < jobs.length; i += 6) {
    const results = await Promise.all(jobs.slice(i, i + 6).map((job) => job()));
    if (results.some((r) => r.error)) throw new Error("Some prices could not be updated. Press Apply again.");
  }
  return { repriced: jobs.length / 2, skipped, kept };
}

/** One reseller's products with live cost, selling price and any percentage set on that product alone. */
export async function supplierProducts(id: SupplierId) {
  const db = supabaseAdmin;
  const [costs, store] = await Promise.all([
    resellerRows((from, to) => db.from("crm_products").select("reseller_product_id, wholesale_price, reseller_currency").not("reseller_product_id", "is", null).order("id").range(from, to)),
    resellerRows((from, to) => db.from("products").select("id, name, reseller_product_id, supplier_removed, price_usdt, price_inr, margin_override, markup_fixed, shop_published").not("reseller_product_id", "is", null).order("name").order("id").range(from, to)),
  ]);
  const cost = new Map(costs.map((r) => [r.reseller_product_id as string, r]));
  return store.filter((r) => !r.supplier_removed && supplierOf(r.reseller_product_id) === id).map((r) => {
    const source = cost.get(r.reseller_product_id as string);
    const wholesale = Number(source?.wholesale_price);
    return {
      id: r.id, name: r.name, shown: r.shop_published,
      cost: wholesale > 0 ? wholesale : null, costCurrency: String(source?.reseller_currency ?? "USD").toUpperCase(),
      priceUsd: r.price_usdt === null ? null : Number(r.price_usdt), priceInr: r.price_inr === null ? null : Number(r.price_inr),
      margin: r.margin_override === null ? null : Number(r.margin_override),
      markup: r.markup_fixed == null ? null : Number(r.markup_fixed),
    };
  });
}

export type ProductPricing = { percent: number | null } | { priceUsd: number };

/**
 * Prices one reseller product from its last synced cost: by its own percentage (null returns it to the
 * reseller's general percentage; without one the price is kept), or by a selling price the owner typed,
 * stored as the difference above cost so later cost changes move the price by the same amount.
 */
export async function setProductPricing(productId: string, rule: ProductPricing) {
  const { acquireLock, releaseLock } = await import("./hub.server");
  if (!await acquireLock("reseller-catalogue:sync", 180000)) throw new Error("A supplier sync is running. Save the price after it finishes.");
  try {
    const db = supabaseAdmin;
    const now = new Date().toISOString();
    const { data: product, error } = await db.from("products").select("id, reseller_product_id, supplier_removed").eq("id", productId).maybeSingle();
    const rid = product?.reseller_product_id;
    const supplier = supplierOf(rid);
    if (error || !product || !rid || !supplier || product.supplier_removed) throw new Error("This product does not come from a reseller.");
    const [source, settings] = await Promise.all([
      db.from("crm_products").select("id, wholesale_price, reseller_currency").eq("reseller_product_id", rid).maybeSingle(),
      db.from("app_settings").select("key, value").in("key", ["inr_per_usd", `supplier_margin_${supplier}`]),
    ]);
    if (source.error || settings.error) throw new Error("Could not read the product cost. Please try again.");
    const values = Object.fromEntries((settings.data ?? []).map((r) => [r.key, r.value ?? ""]));
    const general = values[`supplier_margin_${supplier}`];
    const wholesale = Number(source.data?.wholesale_price);
    const currency = String(source.data?.reseller_currency ?? "USD");
    const inrRate = Number(values["inr_per_usd"]);
    let price: { usd: number; inr: number } | null;
    let percent: number | null = null, markup: number | null = null;
    if ("priceUsd" in rule) {
      if (!(wholesale > 0)) throw new Error("This product has no known cost yet. Run Sync suppliers now first.");
      const costUsd = initialCustomPrices(wholesale, currency, inrRate).usd;
      markup = Math.round((rule.priceUsd - costUsd) * 10000) / 10000;
      if (markup < 0) throw new Error(`Your price is below the reseller cost ($${costUsd.toFixed(2)}). Enter a higher price.`);
      price = fixedPrices(wholesale, currency, markup, inrRate);
    } else {
      percent = rule.percent;
      const effective = percent ?? (general !== undefined && general.trim() !== "" && Number.isFinite(Number(general)) ? Number(general) : null);
      if (percent !== null && !(wholesale > 0)) throw new Error("This product has no known cost yet. Run Sync suppliers now first.");
      price = effective !== null && wholesale > 0 ? marginPrices(wholesale, currency, effective, inrRate) : null;
    }
    const saved = await db.from("products").update({ margin_override: percent, markup_fixed: markup, markup_fixed_inr: null, updated_at: now, ...(price ? { price_usdt: price.usd, price_inr: price.inr, price: price.usd } : {}) }).eq("id", productId);
    if (saved.error) throw new Error("Could not save the price.");
    if (price && source.data) await db.from("crm_products").update({ default_sale_price: price.usd, currency: "USD", updated_at: now }).eq("id", source.data.id);
    return { repriced: Boolean(price), priceUsd: price?.usd ?? null, markup };
  } finally { await releaseLock("reseller-catalogue:sync"); }
}

/**
 * A price typed in the Products editor for a reseller product becomes that product's own price rule,
 * so the next supplier check keeps it instead of putting the percentage price back. Returns null when
 * the reseller cost is not known yet (the typed price is then saved as it is).
 */
export async function ownerTypedPrice(rid: string, typedUsd: number, typedInr: number | null) {
  const db = supabaseAdmin;
  const [source, rate] = await Promise.all([
    db.from("crm_products").select("id, wholesale_price, reseller_currency").eq("reseller_product_id", rid).maybeSingle(),
    db.from("app_settings").select("value").eq("key", "inr_per_usd").maybeSingle(),
  ]);
  if (source.error || rate.error) throw new Error("Could not read the product cost. Please try again.");
  const wholesale = Number(source.data?.wholesale_price);
  if (!source.data || !(wholesale > 0)) return null;
  const currency = String(source.data.reseller_currency ?? "USD");
  const inrRate = Number(rate.data?.value);
  const markup = ownerMarkup(wholesale, currency, typedUsd, typedInr, inrRate);
  if (markup.usd < 0) throw new Error(`Your price is below the reseller cost ($${markup.costUsd.toFixed(2)}). Enter a higher price.`);
  if (markup.inr !== null && markup.inr < 0) throw new Error(`Your INR price is below the reseller cost (₹${markup.costInr.toFixed(2)}). Enter a higher price.`);
  const price = fixedPrices(wholesale, currency, markup.usd, inrRate, markup.inr);
  await db.from("crm_products").update({ default_sale_price: price.usd, currency: "USD", updated_at: new Date().toISOString() }).eq("id", source.data.id);
  return { markup_fixed: markup.usd, markup_fixed_inr: markup.inr, margin_override: null, price_usdt: price.usd, price_inr: price.inr, price: price.usd };
}

async function matchItems(): Promise<MatchItem[]> {
  const db = supabaseAdmin;
  const [rate, costs, store] = await Promise.all([
    db.from("app_settings").select("value").eq("key", "inr_per_usd").maybeSingle(),
    resellerRows((from, to) => db.from("crm_products").select("reseller_product_id, wholesale_price, reseller_currency").not("reseller_product_id", "is", null).order("id").range(from, to)),
    resellerRows((from, to) => db.from("products").select("id, name, duration_label, reseller_product_id, supplier_removed, status, shop_published, hidden_as_duplicate, match_override, own_stock, availability, stock_mode, stock_quantity").not("reseller_product_id", "is", null).order("id").range(from, to)),
  ]);
  if (rate.error) throw new Error("Could not compare reseller products.");
  const configured = Number(rate.data?.value);
  const inrRate = Number.isFinite(configured) && configured > 0 ? configured : 100;
  const cost = new Map(costs.map((r) => [r.reseller_product_id as string, r]));
  const items: MatchItem[] = [];
  for (const row of store) {
    const supplier = supplierOf(row.reseller_product_id);
    // Products the owner unpublished by hand, removed or archived never take part.
    // Own-stock listings are the owner's and are never hidden as a duplicate of a cheaper reseller.
    if (!supplier || row.supplier_removed || row.own_stock || row.status === "archived" || (!row.shop_published && !row.hidden_as_duplicate)) continue;
    const source = cost.get(row.reseller_product_id as string);
    const wholesale = Number(source?.wholesale_price) || 0;
    items.push({
      id: row.id, supplier, name: row.name, duration: row.duration_label, override: row.match_override,
      costUsd: String(source?.reseller_currency ?? "USD").toUpperCase() === "INR" ? wholesale / inrRate : wholesale,
      inStock: row.availability !== "out_of_stock" && !(row.stock_mode === "tracked" && Number(row.stock_quantity) <= 0),
      shown: row.shop_published,
    });
  }
  return items;
}

/** Shows the cheapest reseller's copy of each shared product and hides the rest; reverses when prices change. */
export async function resolveDuplicates() {
  const db = supabaseAdmin;
  const items = await matchItems();
  const groups = resolveDuplicateGroups(items);
  const hide = new Set(groups.flatMap((group) => group.losers.map((loser) => loser.id)));
  const now = new Date().toISOString();
  let hidden = 0, restored = 0;
  for (const item of items) {
    if (hide.has(item.id) && item.shown) {
      const { error } = await db.from("products").update({ shop_published: false, hidden_as_duplicate: true, updated_at: now }).eq("id", item.id);
      if (error) throw new Error("Could not hide a duplicate product.");
      hidden++;
    } else if (!hide.has(item.id) && !item.shown) {
      const { error } = await db.from("products").update({ shop_published: true, hidden_as_duplicate: false, updated_at: now }).eq("id", item.id);
      if (error) throw new Error("Could not restore a product.");
      restored++;
    }
  }
  return { groups: groups.length, hidden, restored };
}

/** For the Admin "Same products" view: which listings were matched and which one is shown. */
export async function duplicateOverview() {
  const items = await matchItems();
  const groups = resolveDuplicateGroups(items).map((group) => ({
    key: group.key,
    members: [group.winner, ...group.losers].map((member) => ({ id: member.id, name: member.name, supplier: member.supplier, costUsd: member.costUsd, shown: member.id === group.winner.id })),
  }));
  return { groups, products: items.map((item) => ({ id: item.id, name: item.name, supplier: item.supplier })).sort((a, b) => a.name.localeCompare(b.name)) };
}

/** Owner correction: `separate` stops a product from being matched, `join` treats two products as the same. */
export async function setProductMatch(input: { action: "separate"; id: string } | { action: "join"; id: string; withId: string }) {
  const db = supabaseAdmin;
  const now = new Date().toISOString();
  if (input.action === "separate") {
    const { error } = await db.from("products").update({ match_override: "solo", updated_at: now }).eq("id", input.id).not("reseller_product_id", "is", null);
    if (error) throw new Error("Could not separate the product.");
  } else {
    if (input.id === input.withId) throw new Error("Choose two different products.");
    const { data, error: readError } = await db.from("products").select("id, match_override, reseller_product_id").in("id", [input.id, input.withId]);
    if (readError || data?.length !== 2 || data.some((row) => !row.reseller_product_id)) throw new Error("Both products must come from a reseller.");
    const existing = data.map((row) => row.match_override).find((value) => value?.startsWith("join:"));
    const { error } = await db.from("products").update({ match_override: existing ?? `join:${input.id}`, updated_at: now }).in("id", [input.id, input.withId]);
    if (error) throw new Error("Could not join the products.");
  }
  return resolveDuplicates();
}
