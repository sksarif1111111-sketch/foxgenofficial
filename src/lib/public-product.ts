/**
 * What imported catalogue text may reach buyers. Applied on the server before any public
 * response; display-only, so catalogue records, Admin, Telegram and CRM data stay untouched.
 */

/** Sections written by a supplier feed hold service IDs, rates and order configuration. */
export const isSupplierSection = (title: string): boolean => /^supplier details$/i.test(title.trim());

/** Only owner-written sections are public; raw supplier sections are dropped whole, never line-filtered. */
export function publicExtraSections<T extends { title: string }>(sections: readonly T[] | null | undefined): T[] {
  return (sections ?? []).filter((section) => !isSupplierSection(section.title));
}

const SPEED = /\b(?:auto(?:matic(?:ally)?)?|instant(?:ly)?|immediate(?:ly)?)\b/i;
const DELIVERY = /\bdeliver(?:y|ed|ies)?\b|\barrives?\b/i;
const SUPPLIER_DELIVERY_FIELD = /^[^\p{L}]*delivery type\s*:/iu;
const speedClaim = (text: string) => SPEED.test(text) && DELIVERY.test(text);

/**
 * Every order waits for the store's payment check, so a supplier's "auto / instant delivery"
 * line is not a promise this store makes. Those claims are removed; warranty, restrictions
 * and every other line stay exactly as written.
 */
export function publicProductText(value: string | null | undefined): string | null {
  if (value == null) return null;
  return value
    .split(/\r\n?|\n/)
    .flatMap((line) => {
      if (SUPPLIER_DELIVERY_FIELD.test(line)) return [];
      if (!speedClaim(line)) return [line];
      const kept = line.split(/\s+[•|]\s+/).filter((part) => !speedClaim(part));
      return kept.length && kept.length < line.split(/\s+[•|]\s+/).length ? [kept.join(" • ")] : [];
    })
    .join("\n")
    .trim();
}
