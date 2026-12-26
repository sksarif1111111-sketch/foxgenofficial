import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { PublicOffer } from "@/lib/offers.functions";

/** Card facts a listing needs before the visitor does anything; never payment methods or long text. */
export type ProductCardData = {
  id: string;
  name: string;
  image_url: string | null;
  logo_url: string | null;
  price_usdt: number | null;
  price_inr: number | null;
  emoji: string | null;
  duration_label: string | null;
  featured: boolean;
  stock_label: string;
  availability: string;
  purchasable: boolean;
  max_units: number;
  min_units: number;
};

export type ShopListing = {
  cards: ProductCardData[];
  page: number;
  pageCount: number;
  total: number;
  allCount: number;
  brands: Array<{ id: string; label: string }>;
  inStock: number;
  categories: Array<{ id: string; label: string; count: number }>;
  category: string | null;
  q: string | null;
  outOfRange: boolean;
  /** Brand and access words found in this category's product names; null without a known category. */
  facts: { brands: string[]; kinds: string[] } | null;
};

async function websiteRows() {
  const { getSettings } = await import("@/lib/hub.server");
  const { shopProductRows, LISTING_COLUMNS } = await import("@/lib/shop.server");
  const { resolveInrRate } = await import("@/lib/currency");
  // Cards only: descriptions and other long text are read on the product page, not for every list.
  return shopProductRows("website", resolveInrRate((await getSettings())["inr_per_usd"] ?? 100), LISTING_COLUMNS);
}

/** One server-made page of the Shop list. Throws when the catalogue cannot be read, so an outage is never shown as an empty store. */
export const shopListing = createServerFn({ method: "GET" })
  .inputValidator((input: unknown) =>
    z.object({ page: z.number().int().min(1).max(999_999), sort: z.enum(["recommended", "low", "high"]).optional(), currency: z.enum(["INR", "USD"]).optional(), brand: z.string().max(40).optional(), category: z.string().max(40).optional(), q: z.string().max(80).optional() }).parse(input),
  )
  .handler(async ({ data }): Promise<ShopListing> => {
    const { toProductCard } = await import("@/lib/shop.server");
    const { categoryCounts, listProducts, listingPage } = await import("@/lib/shop-listing");
    const { comparisonBrands } = await import("@/lib/brand-listings");
    const { categoryFacts, isKnownCategory } = await import("@/lib/shop-seo");
    const { categoryOf } = await import("@/lib/store-categories");
    const rows = await websiteRows();
    const slice = listingPage(listProducts(rows, { brand: data.brand, category: data.category, q: data.q, sort: data.sort, currency: data.currency }), data.page);
    return {
      cards: slice.items.map(toProductCard),
      page: data.page,
      pageCount: slice.pageCount,
      total: slice.total,
      allCount: rows.length,
      brands: comparisonBrands(rows),
      inStock: rows.filter((p) => p.purchasable).length,
      categories: categoryCounts(rows),
      category: data.category ?? null,
      q: data.q ?? null,
      outOfRange: slice.outOfRange,
      facts: isKnownCategory(data.category) ? categoryFacts(data.category, rows.filter((p) => categoryOf(p.name) === data.category).map((p) => p.name)) : null,
    };
  });

export type HomeStorefront =
  | { ok: true; cards: ProductCardData[]; inStock: number; groups: Array<{ id: string; label: string; count: number }>; offers: PublicOffer[] | null; methods: string[]; reviewMinutes: number; lastSupplierSync: string | null }
  | { ok: false };

export const HOME_CARD_COUNT = 24;

/** Home's first products: in stock only, featured first, with live offers checked against the same read. */
export const homeStorefront = createServerFn({ method: "GET" }).handler(async (): Promise<HomeStorefront> => {
  try {
    const { toProductCard, websitePaymentMethods, reviewMinutes, lastSupplierSync } = await import("@/lib/shop.server");
    const { paymentDisplayName } = await import("@/lib/payment-display");
    const { categoryCounts } = await import("@/lib/shop-listing");
    const { livePublicOffers } = await import("@/lib/offers.server");
    // Every read starts together; the page waits for the slowest one, not for their sum.
    const pending = websiteRows();
    const [rows, offers, methods, minutes, lastSync] = await Promise.all([
      pending, livePublicOffers(pending).catch(() => null), websitePaymentMethods().catch(() => []), reviewMinutes(), lastSupplierSync().catch(() => null),
    ]);
    const live = rows.filter((p) => p.purchasable);
    const featuredFirst = [...live].sort((a, b) => Number(b.featured) - Number(a.featured));
    // The compact public pool preserves Home category filters and logo rows; only 20/24 cards are drawn.
    return { ok: true, cards: featuredFirst.map(toProductCard), inStock: live.length, groups: categoryCounts(live), offers,
      methods: methods.filter((m) => m.provider !== "wallet").map((m) => paymentDisplayName({ provider: String(m.provider), name: String(m.name) })),
      reviewMinutes: minutes, lastSupplierSync: lastSync };
  } catch (error) {
    console.error("home storefront unavailable", error instanceof Error ? error.message : "unknown");
    return { ok: false };
  }
});

export type OffersStorefront = {
  /** null = could not be checked right now (never shown as "no offers"). */
  offers: PublicOffer[] | null;
  deals: ProductCardData[] | null;
  lastSupplierSync: string | null;
};

/** Offers page: live promotions and the newest in-stock supplier products from one catalogue read. */
export const offersStorefront = createServerFn({ method: "GET" }).handler(async (): Promise<OffersStorefront> => {
  const { toProductCard, lastSupplierSync } = await import("@/lib/shop.server");
  const { livePublicOffers } = await import("@/lib/offers.server");
  const reading = websiteRows();
  const [lastSync, read] = await Promise.all([lastSupplierSync().catch(() => null), reading.then((rows) => ({ rows }), (error: unknown) => ({ error }))]);
  try {
    if ("error" in read) throw read.error;
    const rows = read.rows;
    const deals = rows
      .filter((p) => p.source !== "manual" && p.purchasable)
      .sort((a, b) => (b.updated_at ?? "").localeCompare(a.updated_at ?? ""))
      .slice(0, 12)
      .map(toProductCard);
    return { offers: await livePublicOffers(rows).catch(() => null), deals, lastSupplierSync: lastSync };
  } catch (error) {
    console.error("offers storefront unavailable", error instanceof Error ? error.message : "unknown");
    return { offers: null, deals: null, lastSupplierSync: lastSync };
  }
});
