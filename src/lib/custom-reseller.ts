export const CUSTOM_SUPPLIER_PREFIX = "custom:";
export const CUSTOM_RESELLER_URL_KEY = "custom_reseller_api_url";

export type CustomFeedProduct = {
  id: string;
  name: string;
  wholesale_price: number;
  currency: string;
  stock?: number;
  description?: string;
  delivery_instruction?: string;
  image_url?: string;
  features?: string[];
  extra_sections?: Array<{ title: string; text: string }>;
  duration_label?: string;
  warranty_label?: string;
};

type FeedParseResult = {
  products: CustomFeedProduct[];
  skipped: number;
  total: number;
  truncated: boolean;
};

const ID_FIELDS = ["id", "product_id", "productId", "sku", "code", "slug"];
const NAME_FIELDS = ["name", "product_name", "productName", "title"];
const PRICE_FIELDS = ["api_price", "price", "unit_price", "unitPrice", "cost", "cost_price", "costPrice", "wholesale", "wholesale_price", "wholesalePrice", "base_price", "basePrice", "amount"];
/** Some suppliers only send the price in cents; used when no ordinary price field is present. */
const CENT_PRICE_FIELDS = ["unit_price_cents", "unitPriceCents", "price_cents", "priceCents", "amount_cents", "amountCents"];
const STOCK_FIELDS = ["stock", "stock_quantity", "stockQuantity", "quantity", "available_stock", "availableStock", "inventory", "available", "in_stock", "inStock"];
const DESCRIPTION_FIELDS = ["description", "details", "short_description", "shortDescription", "about"];
const INSTRUCTION_FIELDS = ["delivery_instruction", "deliveryInstruction", "instructions", "activation_instructions", "activationInstructions", "how_to_use", "howToUse", "public_instructions"];
const IMAGE_FIELDS = ["image", "image_url", "imageUrl", "picture", "picture_url", "pictureUrl", "logo", "logo_url", "logoUrl"];
const CURRENCY_FIELDS = ["currency", "currency_code", "currencyCode"];
const FEATURE_FIELDS = ["features", "feature_list", "featureList", "benefits"];
const DURATION_FIELDS = ["duration", "duration_label", "durationLabel", "validity", "plan"];
const WARRANTY_FIELDS = ["warranty", "warranty_label", "warrantyLabel", "replacement_policy", "replacementPolicy"];
const CONTAINER_FIELDS = ["products", "items", "results", "list", "catalogue", "catalog", "data"];
const KNOWN_FIELDS = new Set([
  ...ID_FIELDS, ...NAME_FIELDS, ...PRICE_FIELDS, ...CENT_PRICE_FIELDS, ...STOCK_FIELDS, ...DESCRIPTION_FIELDS,
  ...INSTRUCTION_FIELDS, ...IMAGE_FIELDS, ...CURRENCY_FIELDS, ...FEATURE_FIELDS,
  ...DURATION_FIELDS, ...WARRANTY_FIELDS,
].map(normalizeKey));

function normalizeKey(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function record(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

function entries(row: Record<string, unknown>) {
  const map = new Map<string, unknown>();
  for (const [key, value] of Object.entries(row)) if (!map.has(normalizeKey(key))) map.set(normalizeKey(key), value);
  return map;
}

function pick(map: Map<string, unknown>, names: string[]) {
  for (const name of names) {
    const value = map.get(normalizeKey(name));
    if (value !== undefined && value !== null && value !== "") return value;
  }
  return undefined;
}

function text(value: unknown, max = 2000): string | undefined {
  if (typeof value !== "string" && typeof value !== "number") return undefined;
  const result = String(value).trim();
  return result ? result.slice(0, max) : undefined;
}

function numberValue(value: unknown): number | undefined {
  if (typeof value === "number") return Number.isFinite(value) ? value : undefined;
  if (typeof value !== "string") return undefined;
  const cleaned = value.replace(/,/g, "").replace(/[^0-9.+-]/g, "");
  if (!cleaned) return undefined;
  const result = Number(cleaned);
  return Number.isFinite(result) ? result : undefined;
}

/** Supplier cost from the usual price fields, or from a cents field; 0 means the feed gave no usable price. */
function feedPrice(map: Map<string, unknown>): number {
  const plain = numberValue(pick(map, PRICE_FIELDS));
  if (plain !== undefined && plain > 0) return plain;
  const cents = numberValue(pick(map, CENT_PRICE_FIELDS));
  return cents !== undefined && cents > 0 ? Math.round(cents) / 100 : 0;
}

function stockValue(value: unknown): number | undefined {
  if (typeof value === "boolean") return value ? undefined : 0;
  if (typeof value === "string" && /out[ -]?of[ -]?stock|unavailable|sold[ -]?out/i.test(value)) return 0;
  if (typeof value === "string" && /unlimited|in[ -]?stock|available/i.test(value)) return undefined;
  const result = numberValue(value);
  return result === undefined ? undefined : Math.max(0, Math.floor(result));
}

function httpsUrl(value: unknown): string | undefined {
  const raw = text(value, 2000);
  if (!raw) return undefined;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === "https:" && !parsed.username && !parsed.password ? parsed.href : undefined;
  } catch {
    return undefined;
  }
}

function listValue(value: unknown): string[] | undefined {
  const values = Array.isArray(value) ? value : typeof value === "string" ? value.split(/\r?\n| • /) : [];
  const result = values.map((item) => text(item, 200)).filter((item): item is string => Boolean(item)).slice(0, 30);
  return result.length ? result : undefined;
}

function isProductArray(value: unknown): value is Array<Record<string, unknown>> {
  return Array.isArray(value) && value.some((item) => {
    const row = record(item);
    return row ? pick(entries(row), NAME_FIELDS) !== undefined : false;
  });
}

function findProducts(input: unknown, depth = 0): Array<Record<string, unknown>> | null {
  if (isProductArray(input)) return input;
  if (depth >= 4) return null;
  const row = record(input);
  if (!row) return null;
  const map = entries(row);
  for (const key of CONTAINER_FIELDS) {
    const found = findProducts(map.get(normalizeKey(key)), depth + 1);
    if (found) return found;
  }
  return null;
}

function privateHostname(hostname: string) {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal")) return true;
  if (/^0\./.test(host) || /^10\./.test(host) || /^127\./.test(host) || /^169\.254\./.test(host) || /^192\.168\./.test(host)) return true;
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(host) || /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(host)) return true;
  return host === "::1" || host.startsWith("fc") || host.startsWith("fd") || host.startsWith("fe80:");
}

export function normalizeCustomFeedUrl(input: string) {
  const parsed = new URL(input.trim());
  if (parsed.protocol !== "https:") throw new Error("Use a secure HTTPS product-feed URL.");
  if (parsed.username || parsed.password) throw new Error("Remove usernames and passwords from the feed URL.");
  if ([...parsed.searchParams.keys()].some(key => /^(api[_-]?key|key|token|secret|password|authorization)$/i.test(key))) throw new Error("Put the API key in its separate key field, not in the URL.");
  if (privateHostname(parsed.hostname)) throw new Error("The feed URL must point to a public HTTPS service.");
  if (parsed.href.length > 2000) throw new Error("The feed URL is too long.");
  // SMF SHOP's base endpoint is not its catalogue; only normalize this documented provider.
  if (parsed.hostname === "shop.smfollows.com" && /^\/api\/v1\/?$/.test(parsed.pathname)) {
    parsed.pathname = "/api/v1/products";
  }
  return parsed.href;
}

export function customFeedDisplayUrl(input: string) {
  try {
    const parsed = new URL(input);
    return `${parsed.origin}${parsed.pathname}`;
  } catch {
    return "Custom JSON feed";
  }
}

/** CRM bookkeeping stores a three letter currency; stablecoins such as USDT are booked as USD. */
export function crmCurrency(value: unknown): string {
  const code = String(value ?? "").trim().toUpperCase();
  if (code === "USDT" || code === "USDC") return "USD";
  return /^[A-Z]{3}$/.test(code) ? code : "USD";
}

const stable = (value: unknown): string => JSON.stringify(value ?? null, (_key, v: unknown) =>
  v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.entries(v as Record<string, unknown>).sort(([a], [b]) => (a < b ? -1 : 1))) : v);

/** True when saving `next` would change `row`; lets a frequent sync skip writes that change nothing. */
export function rowDiffers(row: Record<string, unknown>, next: Record<string, unknown>, ignore: readonly string[] = []): boolean {
  return Object.keys(next).some((key) => !ignore.includes(key) && stable(row[key]) !== stable(next[key]));
}

export function initialCustomPrices(sourcePrice: number, currency: string, configuredInrRate: number) {
  const rate = Number.isFinite(configuredInrRate) && configuredInrRate > 0 ? configuredInrRate : 100;
  const price = Math.max(0, sourcePrice);
  const sourceIsInr = currency.toUpperCase() === "INR";
  return {
    usd: Math.round((sourceIsInr ? price / rate : price) * 10000) / 10000,
    inr: Math.round((sourceIsInr ? price : price * rate) * 100) / 100,
  };
}

/** Selling price is exactly reseller cost + the owner's margin, using the existing currency precision. */
export function marginPrices(cost: number, currency: string, percent: number, configuredInrRate: number) {
  return initialCustomPrices(Math.max(0, cost) * (1 + Math.max(0, percent) / 100), currency, configuredInrRate);
}

/** Selling price is reseller cost + the owner's fixed difference (kept in USD), so a cost change moves the price by the same amount. */
export function fixedPrices(cost: number, currency: string, markupUsd: number, configuredInrRate: number, markupInr: number | null = null) {
  const rate = Number.isFinite(configuredInrRate) && configuredInrRate > 0 ? configuredInrRate : 100;
  const extra = Math.max(0, markupUsd) * (currency.toUpperCase() === "INR" ? rate : 1);
  const price = initialCustomPrices(Math.max(0, cost) + extra, currency, configuredInrRate);
  // An INR price the owner typed himself keeps its own difference above the cost instead of following the USD price.
  if (markupInr === null) return price;
  const costInr = initialCustomPrices(cost, currency, configuredInrRate).inr;
  return { usd: price.usd, inr: Math.round((costInr + Math.max(0, markupInr)) * 100) / 100 };
}

/** Turns the prices the owner typed into differences above the reseller cost (negative = below cost). */
export function ownerMarkup(cost: number, currency: string, typedUsd: number, typedInr: number | null, configuredInrRate: number) {
  const base = initialCustomPrices(cost, currency, configuredInrRate);
  return {
    costUsd: base.usd,
    costInr: base.inr,
    usd: Math.round((typedUsd - base.usd) * 10000) / 10000,
    inr: typedInr === null ? null : Math.round((typedInr - base.inr) * 100) / 100,
  };
}

/** Reads common supplier JSON shapes without an AI parser or changing any prices itself. */
export function parseCustomResellerFeed(input: unknown, prefix: string = CUSTOM_SUPPLIER_PREFIX): FeedParseResult {
  const list = findProducts(input);
  if (!list) throw new Error("No product list found. Return a JSON array, or put it under products, items, results, list, catalog or data.");
  const products: CustomFeedProduct[] = [];
  const seen = new Set<string>();
  let skipped = 0;
  for (const item of list.slice(0, 2000)) {
    const row = record(item);
    if (!row) { skipped++; continue; }
    const map = entries(row);
    const name = text(pick(map, NAME_FIELDS), 200);
    const sourceId = text(pick(map, ID_FIELDS), 140);
    if (!name || !sourceId) { skipped++; continue; }
    const id = prefix + sourceId;
    if (seen.has(id)) { skipped++; continue; }
    seen.add(id);
    const product: CustomFeedProduct = {
      id,
      name,
      wholesale_price: feedPrice(map),
      currency: (text(pick(map, CURRENCY_FIELDS), 10) ?? "USD").toUpperCase(),
    };
    const stockRaw = pick(map, STOCK_FIELDS);
    if (stockRaw !== undefined) {
      const stock = stockValue(stockRaw);
      if (stock !== undefined) product.stock = stock;
    }
    const description = text(pick(map, DESCRIPTION_FIELDS));
    const instructions = text(pick(map, INSTRUCTION_FIELDS), 4000);
    const image = httpsUrl(pick(map, IMAGE_FIELDS));
    const features = listValue(pick(map, FEATURE_FIELDS));
    const duration = text(pick(map, DURATION_FIELDS), 100);
    const warranty = text(pick(map, WARRANTY_FIELDS), 150);
    if (description) product.description = description;
    if (instructions) product.delivery_instruction = instructions;
    if (image) product.image_url = image;
    if (features) product.features = features;
    if (duration) product.duration_label = duration;
    if (warranty) product.warranty_label = warranty;

    const extras: string[] = [];
    for (const [key, value] of Object.entries(row)) {
      if (KNOWN_FIELDS.has(normalizeKey(key))) continue;
      const detail = Array.isArray(value) && value.every((part) => ["string", "number", "boolean"].includes(typeof part))
        ? value.join(", ")
        : text(value, 300);
      if (detail) extras.push(`${key.replace(/[_-]+/g, " ")}: ${detail}`);
      if (extras.join("\n").length >= 2800) break;
    }
    if (extras.length) product.extra_sections = [{ title: "Supplier details", text: extras.join("\n").slice(0, 2800) }];
    products.push(product);
  }
  if (!products.length) throw new Error("No importable products found. Every product needs an id/SKU/code and a name/title.");
  return { products, skipped, total: list.length, truncated: list.length > 2000 };
}
