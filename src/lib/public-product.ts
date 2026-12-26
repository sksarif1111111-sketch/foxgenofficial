/** Display-only public content policy. Apply before serialization; never alter catalogue records. */

/** Known customer sections only. Unknown/imported configuration sections are private by default. */
const PUBLIC_SECTIONS = new Set([
  "overview", "product overview", "description", "features", "included benefits", "benefits",
  "available plan", "subscription details", "how it works", "what you receive", "usage guide",
  "activation", "activation guide", "activation instructions", "installation guide", "setup guide",
  "requirements", "account requirements", "important notes", "delivery information", "delivery details",
  "warranty", "warranty & support", "warranty and support", "support", "support information",
  "coverage", "what is covered", "what is not covered", "important terms", "terms",
  "terms & conditions", "terms and conditions", "conditions", "restrictions", "region", "supported devices",
]);
const keyOf = (value: string) => value.trim().toLowerCase().replace(/\s+/g, " ");
export function publicExtraSections(sections: readonly unknown[] | null | undefined): Array<{ title: string; text: string }> {
  return (sections ?? []).flatMap((section) => {
    if (!section || typeof section !== "object") return [];
    const item = section as Record<string, unknown>;
    if (typeof item["title"] !== "string" || typeof item["text"] !== "string" || !PUBLIC_SECTIONS.has(keyOf(item["title"]))) return [];
    const text = publicProductText(item["text"]);
    return text ? [{ title: item["title"], text }] : [];
  });
}

const SPEED = /\b(?:auto(?:matic(?:ally)?)?|instant(?:ly)?|immediate(?:ly)?)\b/i;
const DELIVERY = /\bdeliver(?:y|ed|ies)?\b|\barrives?\b/i;
const speedClaim = (text: string) => SPEED.test(text) && DELIVERY.test(text);
const PAYMENT_REVIEW = "We check your payment before delivery.";

/** Letters that English product copy never uses: Vietnamese-only letters and tone marks, and non-Latin scripts. */
const FOREIGN = /[ăđơưĂĐƠƯ\u1EA0-\u1EF9\u0300-\u036F\u0400-\u04FF\u0590-\u06FF\u0E00-\u0E7F\u3040-\u30FF\u4E00-\u9FFF\uAC00-\uD7AF]/u;
/** A supplier selling to other sellers (bulk pricing, reseller API, private contact), which is not an offer of this store. */
const SUPPLIER_PROMO = /\bspecial pricing\b|\b(?:bulk|wholesale)\b[^.\n]*\b(?:orders?|pric\w*|discounts?|contact)\b|\breseller api\b|liên hệ riêng/i;
/** Shown once where untranslated supplier lines were hidden, so a buyer knows conditions exist and can ask before paying. */
export const SUPPLIER_CONDITIONS_NOTE = "More conditions apply to this product. Please ask support for the details before you buy.";

/**
 * Display only: hides supplier sales pitches, replaces untranslated foreign-language lines with one notice
 * (never a guessed translation) and drops a long paragraph that repeats word for word. The saved text is untouched.
 */
function customerLines(lines: string[]): string[] {
  const seen = new Set<string>();
  let noted = false;
  return lines.flatMap((line) => {
    if (SUPPLIER_PROMO.test(line)) return [];
    if (FOREIGN.test(line)) { if (noted) return []; noted = true; return [SUPPLIER_CONDITIONS_NOTE]; }
    const key = line.replace(/[^\p{L}\p{N}]+/gu, " ").trim().toLowerCase();
    if (key.length >= 40) { if (seen.has(key)) return []; seen.add(key); }
    return [line];
  });
}

/** Preserve approved facts and prose. Replace fulfilment-speed claims, not restrictions or tool automation features. */
export function publicProductText(value: unknown): string | null {
  if (typeof value !== "string") return null;
  // JSON configuration is not prose: never serialize a supplier payload as customer copy.
  if (/^\s*[\[{]/.test(value)) {
    try { JSON.parse(value); return null; } catch { /* Normal prose with brackets is allowed. */ }
  }
  return customerLines(value.split(/\r\n?|\n/)).flatMap((line) => {
    // This is customer prose, not raw supplier configuration. Do not guess that an
    // unfamiliar heading (Rules / Warranty void if / Full access) is private data.
    if (/^[^\p{L}]*delivery type\s*:/iu.test(line)) return [PAYMENT_REVIEW];
    if (!speedClaim(line)) return [line];
    const parts = line.split(/\s*[•|]\s*|(?<=[.!?])\s+/);
    const kept = parts.filter((part) => !speedClaim(part));
    return [kept.length && kept.length < parts.length ? [PAYMENT_REVIEW, ...kept].join(" • ") : PAYMENT_REVIEW];
  }).join("\n").trim();
}
const textList = (value: unknown): string[] => Array.isArray(value)
  ? value.flatMap((item) => { const text = publicProductText(item); return text ? [text] : []; }) : [];

/** One allowlisted DTO for detail, catalogue, offers and the shopping assistant. Nested objects never get spread. */
export function publicProductContent(input: {
  short_description?: unknown; description?: unknown; features?: unknown; requirements?: unknown;
  activation_steps?: unknown; important_notes?: unknown; extra_sections?: readonly unknown[];
  activation_method?: unknown; delivery_time?: unknown; replacement_policy?: unknown; terms?: unknown;
  duration_label?: unknown; renewal_interval?: unknown; installation_instructions?: unknown; warranty_label?: unknown;
}) {
  return {
    short_description: publicProductText(input.short_description), description: publicProductText(input.description),
    features: textList(input.features), requirements: textList(input.requirements), activation_steps: textList(input.activation_steps),
    important_notes: textList(input.important_notes), extra_sections: publicExtraSections(input.extra_sections),
    activation_method: publicProductText(input.activation_method), delivery_time: publicProductText(input.delivery_time),
    replacement_policy: publicProductText(input.replacement_policy), terms: publicProductText(input.terms),
    duration_label: publicProductText(input.duration_label), renewal_interval: publicProductText(input.renewal_interval),
    installation_instructions: publicProductText(input.installation_instructions), warranty_label: publicProductText(input.warranty_label),
  };
}
