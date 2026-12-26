/** Structured data for a product page. Only facts the page itself shows; no Offer, because the shown price follows the visitor's country (INR or a USDT amount), so one URL has no single exact price. */
export type ProductSeoInput = {
  site: string;
  storeName: string;
  id: string;
  name: string;
  description: string | null;
  image: string | null;
  duration: string | null;
  category: { id: string; label: string };
  rating: { average: number | null; count: number } | null;
};

export function absoluteImage(site: string, value: string | null): string | null {
  if (!value) return null;
  if (/^https:\/\/[^\s"<>]+$/.test(value)) return value;
  return /^\/api\/public\/media\/[A-Za-z0-9/_.-]+$/.test(value) ? site + value : null;
}

export function productJsonLd(p: ProductSeoInput): Array<Record<string, unknown>> {
  const url = `${p.site}/product/${p.id}`;
  const image = absoluteImage(p.site, p.image);
  const rated = p.rating && p.rating.count > 0 && p.rating.average !== null && Number.isFinite(p.rating.average) && p.rating.average >= 1 && p.rating.average <= 5;
  return [
    {
      "@type": "Product",
      "@id": `${url}#product`,
      name: p.name,
      url,
      category: p.category.label,
      ...(p.description && p.description !== p.name ? { description: p.description } : {}),
      ...(image ? { image } : {}),
      ...(p.duration ? { additionalProperty: [{ "@type": "PropertyValue", name: "Duration", value: p.duration }] } : {}),
      ...(rated && p.rating ? { aggregateRating: { "@type": "AggregateRating", ratingValue: Number((p.rating.average as number).toFixed(1)), ratingCount: p.rating.count, bestRating: 5, worstRating: 1 } } : {}),
    },
    {
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Shop", item: `${p.site}/shop` },
        { "@type": "ListItem", position: 2, name: p.category.label, item: `${p.site}/shop?category=${encodeURIComponent(p.category.id)}` },
        { "@type": "ListItem", position: 3, name: p.name, item: url },
      ],
    },
  ];
}

/** JSON for a script tag; "<" is escaped so product text can never close the tag. */
export const jsonLdScript = (graph: Array<Record<string, unknown>>) =>
  JSON.stringify({ "@context": "https://schema.org", "@graph": graph }).replace(/</g, "\\u003c");

const singleLine = (text: string | null) => (text ?? "").replace(/\s+/g, " ").trim();

/** Keep the listed name intact. Only add a duration when it is short and not already in the name. */
export function productSearchText(input: Pick<ProductSeoInput, "name" | "description" | "duration" | "storeName">) {
  const name = singleLine(input.name);
  const duration = singleLine(input.duration);
  const summary = singleLine(input.description);
  const alreadyTimed = /\b\d+\s*(?:d|days?|w|weeks?|m|mo|months?|y|yrs?|years?)\b|\b(?:monthly|yearly|annual|lifetime)\b/i.test(name);
  const addDuration = duration && duration.length <= 24 && !alreadyTimed && !name.toLowerCase().includes(duration.toLowerCase());
  const heading = addDuration ? `${name} · ${duration}` : name;
  const title = `${heading} — ${input.storeName}`;
  const prefix = `${heading}. `;
  const fallback = "Check the current price, availability and order details before you buy.";
  // Avoid repeating supplier boilerplate across product pages or clipping a qualification mid-sentence.
  const description = !summary || summary.toLowerCase() === name.toLowerCase()
    ? prefix + fallback
    : summary.toLowerCase().includes(name.toLowerCase()) ? summary : prefix + summary;
  return { title, description: description.length <= 180 ? description : prefix + fallback };
}
