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

/** Approved labels inside human-readable plan text; unapproved colon fields and their continuation omit by default. */
const PUBLIC_LABELS = new Set([
  ...PUBLIC_SECTIONS, "product name", "name", "duration", "plan duration", "validity", "warranty duration",
  "delivery format", "delivery method", "format", "account format", "account format is", "account type",
  "access type", "subscription type", "plan", "credits", "included credits", "renewal", "renewal interval",
  "replacement policy", "supported platforms", "devices", "note", "notes", "important", "warning",
  "login guide", "login", "getting started", "product information", "canva education features",
  "strict warranty policy", "available formats", "current account formats", "access link",
  "delivery time", "activation method", "activation steps", "installation instructions",
  "device compatibility", "region restrictions", "renewal conditions", "warranty policy", "warranty terms",
]);
const SPEED = /\b(?:auto(?:matic(?:ally)?)?|instant(?:ly)?|immediate(?:ly)?)\b/i;
const DELIVERY = /\bdeliver(?:y|ed|ies)?\b|\barrives?\b/i;
const speedClaim = (text: string) => SPEED.test(text) && DELIVERY.test(text);
const PAYMENT_REVIEW = "We check your payment before delivery.";

/** Preserve approved facts and prose. Replace fulfilment-speed claims, not restrictions or tool automation features. */
export function publicProductText(value: unknown): string | null {
  if (typeof value !== "string") return null;
  // JSON configuration is not prose: never serialize a supplier payload as customer copy.
  if (/^\s*[\[{]/.test(value)) {
    try { JSON.parse(value); return null; } catch { /* Normal prose with brackets is allowed. */ }
  }
  let omitContinuation = false;
  return value.split(/\r\n?|\n/).flatMap((line) => {
    if (!line.trim()) { omitContinuation = false; return [line]; }
    const field = line.match(/^\s*(?:[^\p{L}\p{N}]|\{ce:[^}]+\})*([\p{L}][\p{L}\p{N} _&/-]{0,65})[:=]\s*(.*)$/u);
    if (field && field[1] && !/^https?$/i.test(field[1])) {
      const key = keyOf(field[1]);
      if (key === "delivery type") { omitContinuation = false; return [PAYMENT_REVIEW]; }
      omitContinuation = !PUBLIC_LABELS.has(key) && !/^step \d+$/.test(key);
      if (omitContinuation) return [];
    } else if (omitContinuation) return [];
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
