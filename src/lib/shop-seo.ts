import { brandListing } from "./brand-listings";
import { MORE_CATEGORY, STORE_CATEGORIES } from "./store-categories";
import { shopListingPath } from "./shop-listing";

/** Search-result text for the existing Shop URLs. Brand and access words come from the live product names, so nothing is claimed that the category does not list. */
const SITE = "FOXY AI HUB";

type CategorySeo = { title: string; fallback: string; brands: ReadonlyArray<readonly [string, RegExp]> };

const CATEGORY_SEO: Record<string, CategorySeo> = {
  ai: {
    title: "AI Tools & Assistant Subscriptions",
    fallback: "AI assistant subscriptions",
    brands: [["ChatGPT", /chat\s?gpt/i], ["Gemini", /gemini/i], ["Google AI", /google ai/i], ["Claude", /claude/i], ["Grok", /gro\.?k/i], ["Codex", /codex/i], ["Manus", /manus/i], ["Gamma", /gamma/i], ["Wispr Flow", /wispr/i], ["Perplexity", /perplexity/i], ["Copilot", /copilot/i]],
  },
  build: {
    title: "Developer Tools & Coding Subscriptions",
    fallback: "Developer tool subscriptions",
    brands: [["Lovable", /lovable/i], ["Cursor", /cursor/i], ["Bolt", /bolt/i], ["Replit", /replit/i], ["GitHub", /github/i], ["Supabase", /supabase/i], ["Framer", /framer/i], ["Linear", /linear/i], ["Vercel", /vercel/i], ["Railway", /railway/i]],
  },
  entertainment: {
    title: "OTT & Streaming Subscriptions",
    fallback: "Streaming subscriptions",
    brands: [["Prime Video", /prime video/i], ["Amazon Prime", /amazon prime(?! video)/i], ["Netflix", /netflix/i], ["Spotify", /spotify/i], ["YouTube", /youtube/i], ["Disney+ Hotstar", /disney|hotstar/i]],
  },
  creative: {
    title: "Design & Video Tool Subscriptions",
    fallback: "Design and video tool subscriptions",
    brands: [["Canva", /canva/i], ["CapCut", /capcut/i], ["Adobe", /adobe/i], ["Figma", /figma/i], ["HeyGen", /heygen/i], ["ElevenLabs", /eleven\s?labs?/i], ["Descript", /descript/i]],
  },
  office: {
    title: "Productivity Software & Licence Keys",
    fallback: "Productivity software",
    brands: [["Windows", /windows/i], ["Microsoft 365", /microsoft (office )?365/i], ["Notion", /notion/i], ["Autodesk", /autodesk|fusion/i], ["iLovePDF", /ilovepdf/i], ["Outlook", /outlook/i], ["Hotmail", /hotmail/i]],
  },
  security: {
    title: "VPN Subscriptions",
    fallback: "VPN subscriptions",
    brands: [["NordVPN", /nord\s?vpn/i], ["Surfshark", /surfshark/i], ["ExpressVPN", /expressvpn/i], ["Proton VPN", /proton/i], ["HMA VPN", /\bhma\b/i]],
  },
  learning: {
    title: "Online Learning Subscriptions",
    fallback: "Online learning subscriptions",
    brands: [["Coursera", /coursera/i], ["Udemy", /udemy/i], ["Duolingo", /duolingo/i], ["Skillshare", /skillshare/i]],
  },
  more: { title: "More Software & Digital Subscriptions", fallback: "More software and digital subscriptions", brands: [] },
};

/** How a listing is delivered or sized, named only when a product title in the category says so. */
const KINDS: ReadonlyArray<readonly [string, RegExp]> = [
  ["extensions", /extension/i],
  ["API access", /\bapi\b/i],
  ["credit packs", /credits?\b|tokens?\b/i],
  ["team seats", /\bseats?\b|\bslots?\b|\bteam\b/i],
  ["redeem links", /\blinks?\b|\binvites?\b/i],
  ["coupons", /coupon|promo/i],
  ["licence keys", /\bkey\b/i],
  ["ready accounts", /\baccounts?\b/i],
];

export type CategoryFacts = { brands: string[]; kinds: string[] };

export const isKnownCategory = (id: string | null | undefined): id is string =>
  !!id && [...STORE_CATEGORIES, MORE_CATEGORY].some((c) => c.id === id);

export function categoryFacts(category: string, names: readonly string[]): CategoryFacts {
  const present = (list: ReadonlyArray<readonly [string, RegExp]>) => list.filter(([, re]) => names.some((n) => re.test(n))).map(([label]) => label);
  return { brands: present(CATEGORY_SEO[category]?.brands ?? []).slice(0, 5), kinds: present(KINDS).slice(0, 3) };
}

const join = (items: readonly string[]) => (items.length < 2 ? (items[0] ?? "") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`);

export type ShopHeadInput = {
  search: { t?: unknown; brand?: string; category?: string | undefined; page?: number | undefined; q?: string | undefined; sort?: string | undefined; product?: string | undefined; buy?: boolean | undefined; cart?: boolean | undefined; view?: string | undefined };
  data: { page: number; total: number; brands?: ReadonlyArray<{ id: string }>; facts: CategoryFacts | null } | undefined;
};

/** One decision for title, description and indexing, so a page never carries both a canonical link and noindex. */
export function shopHead({ search, data }: ShopHeadInput): { title: string; description: string; canonicalPath: string | null; index: boolean } {
  const page = data && data.page > 1 ? data.page : 1;
  const category = isKnownCategory(search.category) ? search.category : null;
  // The legacy account link may contain a token. Never include its value in search metadata.
  const personalOrFiltered = Object.hasOwn(search, "t") || !!(search.q || search.sort || search.product || search.buy || search.cart || search.view);
  const index = !!data && !search.brand && !personalOrFiltered && (!search.category || (category !== null && data.total > 0));
  const seo = category ? CATEGORY_SEO[category] : undefined;
  const pageTitle = page > 1 ? ` – Page ${page}` : "";
  const pageNote = page > 1 ? ` Page ${page}.` : "";
  const brand = brandListing(search.brand);
  if (brand && !search.category && !personalOrFiltered && data && data.total > 0 && data.brands?.some((b) => b.id === brand.id)) {
    return {
      title: `${brand.title}${pageTitle} | ${SITE}`,
      description: `Compare ${brand.label} listings by price, duration and availability at ${SITE}. Check activation details and terms before you order.${pageNote}`,
      canonicalPath: shopListingPath({ brand: brand.id, page }),
      index: true,
    };
  }
  if (!seo || !index) {
    return {
      title: `AI Tools & Software Subscriptions${page > 1 ? ` — Page ${page}` : ""} — Foxy AI Hub`,
      description: `Compare AI tools, software and streaming subscriptions at Foxy AI Hub. Check each plan’s price, duration and availability before you order.${pageNote}`,
      canonicalPath: index ? shopListingPath({ page }) : null,
      index,
    };
  }
  const facts = data?.facts ?? { brands: [], kinds: [] };
  const describe = (brands: readonly string[], kinds: readonly string[]) =>
    `${brands.length ? `${join(brands)} listings` : seo.fallback} on ${SITE}. Compare ${join(["plans", ...kinds])} by duration, price and current stock.${pageNote}`;
  // Search results cut long text: drop the least important words first, never the meaning.
  let brands = facts.brands, kinds = facts.kinds;
  while (describe(brands, kinds).length > 160 && (kinds.length > 1 || brands.length > 3)) {
    if (kinds.length > 1) kinds = kinds.slice(0, -1);
    else brands = brands.slice(0, -1);
  }
  return {
    title: `${seo.title}${pageTitle} | ${SITE}`,
    description: describe(brands, kinds),
    canonicalPath: shopListingPath({ category: category ?? undefined, page }),
    index,
  };
}

/** Show the scope of the current list, never raw query text or an unrecognised filter. */
export function listingHeading(search: ShopHeadInput["search"]) {
  if (search.q) return "Search results";
  const brand = brandListing(search.brand);
  if (brand) return brand.title;
  if (isKnownCategory(search.category)) return CATEGORY_SEO[search.category].title;
  return "All products";
}
