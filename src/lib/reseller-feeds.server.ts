/**
 * Reseller APIs the owner adds from Admin, and the per-reseller margin.
 * Keys are stored only AES-256-GCM encrypted and are never returned to the browser.
 */
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { marginPrices } from "./custom-reseller";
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
  const row = { id: `api${next}`, name: input.name, feed_url: input.url, key_cipher: input.key ? encryptFeedKey(input.key) : null };
  const { error } = await supabaseAdmin.from("reseller_feeds").insert(row);
  if (error) throw new Error("Could not save the reseller API. Please try again.");
  return row as ResellerFeed;
}

/** Removing a reseller also destroys its stored key; the row stays so its id is never reused. */
export async function forgetResellerFeedKey(id: string) {
  await supabaseAdmin.from("reseller_feeds").update({ key_cipher: null, updated_at: new Date().toISOString() }).eq("id", id);
}

/**
 * Saves the reseller's margin and reprices every one of its store products from the last synced cost.
 * Products without a known cost keep their price rather than becoming free.
 */
export async function applySupplierMargin(id: SupplierId, percent: number) {
  const db = supabaseAdmin;
  const now = new Date().toISOString();
  const saved = await db.from("app_settings").upsert({ key: `supplier_margin_${id}`, value: String(percent), updated_at: now });
  if (saved.error) throw new Error("Could not save the percentage.");
  const [rate, costs, store] = await Promise.all([
    db.from("app_settings").select("value").eq("key", "inr_per_usd").maybeSingle(),
    db.from("crm_products").select("id, reseller_product_id, wholesale_price, reseller_currency").not("reseller_product_id", "is", null),
    db.from("products").select("id, reseller_product_id, price_usdt, price_inr, supplier_removed").not("reseller_product_id", "is", null),
  ]);
  if (rate.error || costs.error || store.error) throw new Error("Percentage saved, but prices could not be read. Run Sync suppliers now.");
  const inrRate = Number(rate.data?.value);
  const cost = new Map((costs.data ?? []).map((r) => [r.reseller_product_id as string, r]));
  const jobs: Array<() => PromiseLike<{ error: unknown }>> = [];
  let skipped = 0;
  for (const product of store.data ?? []) {
    const rid = product.reseller_product_id as string;
    if (product.supplier_removed || supplierOf(rid) !== id) continue;
    const source = cost.get(rid);
    const wholesale = Number(source?.wholesale_price);
    if (!source || !(wholesale > 0)) { skipped++; continue; }
    const price = marginPrices(wholesale, String(source.reseller_currency ?? "USD"), percent, inrRate);
    if (Number(product.price_usdt) === price.usd && Number(product.price_inr) === price.inr) continue;
    jobs.push(() => db.from("products").update({ price_usdt: price.usd, price_inr: price.inr, price: price.usd, updated_at: now }).eq("id", product.id));
    jobs.push(() => db.from("crm_products").update({ default_sale_price: price.usd, updated_at: now }).eq("id", source.id));
  }
  for (let i = 0; i < jobs.length; i += 10) {
    const results = await Promise.all(jobs.slice(i, i + 10).map((job) => job()));
    if (results.some((r) => r.error)) throw new Error("Some prices could not be updated. Press Apply again.");
  }
  return { repriced: jobs.length / 2, skipped };
}

/** Only the names, so the owner can see which products came from which reseller. */
export async function supplierProductNames(id: SupplierId) {
  const { data, error } = await supabaseAdmin.from("products").select("name, reseller_product_id, supplier_removed").not("reseller_product_id", "is", null).order("name");
  if (error) throw new Error("Could not load the product names.");
  return (data ?? []).filter((r) => !r.supplier_removed && supplierOf(r.reseller_product_id) === id).map((r) => r.name);
}
