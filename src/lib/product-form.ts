import { z } from "zod";

/** One product as the Admin editor sends it; shared by the editor (pre-check) and the save function. */
export const productShopSchema = z.object({
  id: z.string().uuid().optional(),
  announce: z.boolean().optional(),
  own_stock: z.boolean().optional(),
  name: z.string().trim().min(1).max(120),
  slug: z
    .string()
    .trim()
    .max(120)
    .regex(/^[a-z0-9-]*$/, "Use lowercase letters, numbers and dashes."),
  emoji: z.string().trim().max(16).optional(),
  short_description: z.string().trim().max(300).optional(),
  description: z.string().trim().max(4000).optional(),
  features: z.array(z.string().trim().max(200)).max(20),
  terms: z.string().trim().max(2000).optional(),
  image_url: z.string().trim().max(700).optional(),
  logo_url: z.string().trim().max(700).optional(),
  featured: z.boolean().optional(),
  duration_label: z.string().trim().max(60).optional(),
  warranty_label: z.string().trim().max(120).optional(),
  activation_method: z.enum(["ready_made_account", "own_email_activation", "redeem_link", "invite", "license_key"]).nullable().optional(),
  delivery_time: z.string().trim().max(80).optional(),
  requirements: z.array(z.string().trim().max(500)).max(10).optional(),
  activation_steps: z.array(z.string().trim().max(500)).max(12).optional(),
  important_notes: z.array(z.string().trim().max(500)).max(10).optional(),
  replacement_policy: z.string().trim().max(2000).optional(),
  extra_sections: z.array(z.object({ title: z.string().trim().min(1).max(80), text: z.string().trim().min(1).max(3000) })).max(8).optional(),
  category_id: z.string().uuid().nullable().optional(),
  min_per_order: z.number().int().min(1).max(100).optional(),
  credits_per_interval: z.number().int().min(0).max(1000000).nullable().optional(),
  renewal_interval: z.string().trim().max(30).optional(),
  price_usdt: z.number().min(0).max(1000000).nullable().optional(),
  price_inr: z.number().min(0).max(100000000).nullable().optional(),
  price_stars: z.number().int().min(1).max(1000000).nullable().optional(),
  stock_mode: z.enum(["manual", "tracked"]),
  stock_quantity: z.number().int().min(0).max(1000000).nullable().optional(),
  max_per_order: z.number().int().min(1).max(100),
  availability: z.enum(["in_stock", "out_of_stock", "coming_soon"]),
  shop_published: z.boolean(),
  shop_order: z.number().int().min(0).max(999),
  delivery_method: z.string().trim().min(1).max(60),
  requires_buyer_email: z.boolean(),
  installation_instructions: z.string().trim().max(4000).optional(),
  private_delivery_notes: z.string().trim().max(4000).optional(),
  download_url: z.string().trim().max(700).optional(),
  status: z.enum(["active", "draft", "archived"]),
});

export type ProductPayload = z.infer<typeof productShopSchema>;
export type ProductSection = "basics" | "price" | "pictures" | "delivery" | "details" | "more";
export type ProductIssue = { field: string; section: ProductSection; message: string };

/** The editor keeps every field as typed text, so nothing is lost while the owner is still typing. */
export type ProductFormDraft = {
  id?: string;
  own_stock?: boolean;
  name: string; slug: string; emoji: string; short_description: string; description: string;
  features: string; terms: string; image_url: string; logo_url: string; featured: boolean;
  duration_label: string; warranty_label: string; activation_method: string; delivery_time: string;
  requirements: string; activation_steps: string; important_notes: string; replacement_policy: string;
  extra_sections: Array<{ title: string; text: string }>;
  category_id: string; min_per_order: string; credits_per_interval: string; renewal_interval: string;
  price_usdt: string; price_inr: string; price_stars: string;
  stock_mode: string; stock_quantity: string; max_per_order: string; availability: string;
  shop_published: boolean; shop_order: string; delivery_method: string; requires_buyer_email: boolean;
  installation_instructions: string; private_delivery_notes: string; download_url: string; status: string;
};

const FIELDS: Record<string, [label: string, section: ProductSection]> = {
  name: ["Name", "basics"], short_description: ["Short description", "basics"], emoji: ["Emoji", "basics"],
  price_usdt: ["Price USDT", "price"], price_inr: ["Price INR", "price"], price_stars: ["Price in Telegram Stars", "price"],
  availability: ["Availability", "price"], stock_mode: ["Stock mode", "price"], stock_quantity: ["Stock quantity", "price"],
  min_per_order: ["Minimum quantity", "price"], max_per_order: ["Max units per order", "price"],
  image_url: ["Product image", "pictures"], logo_url: ["Brand logo", "pictures"],
  delivery_method: ["Delivery method", "delivery"], delivery_time: ["Delivery time", "delivery"], warranty_label: ["Warranty", "delivery"],
  duration_label: ["Duration label", "delivery"], activation_method: ["Activation method", "delivery"],
  installation_instructions: ["Installation instructions", "delivery"], private_delivery_notes: ["Private delivery notes", "delivery"],
  description: ["Full description", "details"], features: ["Features", "details"], requirements: ["Requirements", "details"],
  activation_steps: ["Activation steps", "details"], important_notes: ["Important notes", "details"],
  replacement_policy: ["Replacement policy", "details"], terms: ["Product terms", "details"], extra_sections: ["Extra sections", "details"],
  slug: ["Short name", "more"], category_id: ["Category", "more"], shop_order: ["Display order", "more"], status: ["State", "more"],
  credits_per_interval: ["Credits per interval", "more"], renewal_interval: ["Renewal interval", "more"], download_url: ["Download URL", "more"],
};

/** Drops broken emoji halves and null characters: the database rejects the whole save when one is present. */
export const wellFormedText = (value: string) => value.replace(/[\uD800-\uDFFF]/gu, "").replace(/\u0000/g, "");

/** The same clean-up for every text inside an object or list. */
export function wellFormed<T>(value: T): T {
  if (typeof value === "string") return wellFormedText(value) as T;
  if (Array.isArray(value)) return value.map((item) => wellFormed(item)) as T;
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, wellFormed(item)])) as T;
  return value;
}

const lines = (value: string) => value.split("\n").map((item) => item.trim()).filter(Boolean);

/** Short names are tidied instead of rejected: "My Product!" becomes "my-product". */
export const tidySlug = (value: string) => value.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 120);

/** Reads a typed number; currency signs, spaces and thousands commas are ignored. Blank is "not set". */
function readNumber(value: string): number | null | "invalid" {
  const text = value.replace(/[₹$,\s]/g, "");
  if (!text) return null;
  const parsed = Number(text);
  return Number.isFinite(parsed) ? parsed : "invalid";
}

function describe(issue: z.ZodIssue): ProductIssue {
  const field = String(issue.path[0] ?? "");
  const [label, section] = FIELDS[field] ?? ["This product", "basics" as ProductSection];
  const inList = typeof issue.path[1] === "number";
  const where = inList ? `${label}: line ${Number(issue.path[1]) + 1}` : label;
  let message = `${where} is not valid.`;
  if (issue.code === "too_big" && issue.type === "string") message = `${where} is too long (maximum ${Number(issue.maximum)} characters).`;
  else if (issue.code === "too_big" && issue.type === "array") message = `${label} has too many lines (maximum ${Number(issue.maximum)}).`;
  else if (issue.code === "too_big") message = `${where} is too high (maximum ${Number(issue.maximum)}).`;
  else if (issue.code === "too_small" && issue.type === "string") message = `${where} is required.`;
  else if (issue.code === "too_small") message = `${where} must be at least ${Number(issue.minimum)}.`;
  else if (issue.code === "invalid_type" && issue.expected === "integer") message = `${where} must be a whole number.`;
  else if (issue.code === "invalid_type" && issue.received === "nan") message = `${where} must be a number.`;
  else if (issue.code === "invalid_string" && field === "slug") message = `${label}: use lowercase letters, numbers and dashes only.`;
  return { field, section, message };
}

/** Turns any rejected input into plain sentences the owner can act on. */
export function productIssues(error: z.ZodError): ProductIssue[] {
  const seen = new Set<string>();
  return error.issues.map(describe).filter((issue) => !seen.has(issue.message) && Boolean(seen.add(issue.message)));
}

/** Checks the typed editor values and builds exactly what the save function accepts. */
export function buildProductPayload(draft: ProductFormDraft, announce = false): { ok: true; data: ProductPayload } | { ok: false; issues: ProductIssue[] } {
  const issues: ProductIssue[] = [];
  const num = (field: string, value: string, fallback: number | null = null) => {
    const parsed = readNumber(value);
    if (parsed === "invalid") {
      const [label, section] = FIELDS[field]!;
      issues.push({ field, section, message: `${label} must be a number.` });
      return fallback;
    }
    return parsed ?? fallback;
  };
  const candidate = {
    ...(draft.id ? { id: draft.id } : { announce: announce && draft.shop_published }),
    own_stock: draft.own_stock === true,
    name: draft.name,
    slug: tidySlug(draft.slug),
    emoji: draft.emoji,
    short_description: draft.short_description,
    description: draft.description,
    features: lines(draft.features),
    terms: draft.terms,
    image_url: draft.image_url,
    logo_url: draft.logo_url,
    featured: draft.featured,
    duration_label: draft.duration_label,
    warranty_label: draft.warranty_label,
    activation_method: draft.activation_method || null,
    delivery_time: draft.delivery_time,
    requirements: lines(draft.requirements),
    activation_steps: lines(draft.activation_steps),
    important_notes: lines(draft.important_notes),
    replacement_policy: draft.replacement_policy,
    extra_sections: draft.extra_sections,
    category_id: draft.category_id || null,
    min_per_order: num("min_per_order", draft.min_per_order, 1),
    credits_per_interval: num("credits_per_interval", draft.credits_per_interval),
    renewal_interval: draft.renewal_interval,
    price_usdt: num("price_usdt", draft.price_usdt),
    price_inr: num("price_inr", draft.price_inr),
    price_stars: num("price_stars", draft.price_stars),
    stock_mode: draft.stock_mode,
    stock_quantity: draft.stock_mode === "tracked" ? num("stock_quantity", draft.stock_quantity) : null,
    max_per_order: num("max_per_order", draft.max_per_order, 1),
    availability: draft.availability,
    shop_published: draft.shop_published,
    shop_order: num("shop_order", draft.shop_order, 0),
    // A blank delivery method falls back to the standard manual delivery instead of blocking the save.
    delivery_method: draft.delivery_method.trim() || "email_manual",
    requires_buyer_email: draft.requires_buyer_email,
    installation_instructions: draft.installation_instructions,
    private_delivery_notes: draft.private_delivery_notes,
    download_url: draft.download_url,
    status: draft.status,
  };
  const parsed = productShopSchema.safeParse(wellFormed(candidate));
  if (!parsed.success) issues.push(...productIssues(parsed.error).filter((issue) => !issues.some((known) => known.field === issue.field)));
  if (issues.length || !parsed.success) return { ok: false, issues };
  return { ok: true, data: parsed.data };
}

/** Used by the save function: rejects with the first plain sentence instead of a technical dump. */
export function parseProductInput(input: unknown): ProductPayload {
  const parsed = productShopSchema.safeParse(wellFormed(input));
  if (parsed.success) return parsed.data;
  throw new Error(productIssues(parsed.error)[0]?.message ?? "Some product details are not valid.");
}

/** "Published in the store" means visible: publishing an archived product makes it active again, so a published product is never silently hidden. */
export function publishedStatus<S extends string>(status: S, published: boolean): S | "active" {
  return published && status === "archived" ? "active" : status;
}
