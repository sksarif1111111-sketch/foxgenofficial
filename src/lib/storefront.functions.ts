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
  inStock: number;
  categories: Array<{ id: string; label: string; count: number }>;
  category: string | null;
  q: string | null;
  outOfRange: boolean;
};

async function websiteRows() {
  const { getSettings } = await import("@/lib/hub.server");
  const { shopProductRows } = await import("@/lib/shop.server");
  const { resolveInrRate } = await import("@/lib/currency");
  return shopProductRows("website", resolveInrRate((await getSettings())["inr_per_usd"] ?? 100));
}

/** One server-made page of the Shop list. Throws when the catalogue cannot be read, so an outage is never shown as an empty store. */
export const shopListing = createServerFn({ method: "GET" })
  .inputValidator((input: unknown) =>
    z.object({ page: z.number().int().min(1).max(999_999), category: z.string().max(40).optional(), q: z.string().max(80).optional() }).parse(input),
  )
  .handler(async ({ data }): Promise<ShopListing> => {
    const { toProductCard } = await import("@/lib/shop.server");
    const { categoryCounts, listProducts, listingPage } = await import("@/lib/shop-listing");
    const rows = await websiteRows();
    const slice = listingPage(listProducts(rows, { category: data.category, q: data.q }), data.page);
    return {
      cards: slice.items.map(toProductCard),
      page: data.page,
      pageCount: slice.pageCount,
      total: slice.total,
      allCount: rows.length,
      inStock: rows.filter((p) => p.purchasable).length,
      categories: categoryCounts(rows),
      category: data.category ?? null,
      q: data.q ?? null,
      outOfRange: slice.outOfRange,
    };
  });

export type HomeStorefront =
  | { ok: true; cards: ProductCardData[]; inStock: number; groups: Array<{ id: string; label: string; count: number }>; offers: PublicOffer[] | null }
  | { ok: false };

export const HOME_CARD_COUNT = 24;

/** Home's first products: in stock only, featured first, with live offers checked against the same read. */
export const homeStorefront = createServerFn({ method: "GET" }).handler(async (): Promise<HomeStorefront> => {
  try {
    const { toProductCard } = await import("@/lib/shop.server");
    const { categoryCounts } = await import("@/lib/shop-listing");
    const { livePublicOffers } = await import("@/lib/offers.server");
    const rows = await websiteRows();
    const live = rows.filter((p) => p.purchasable);
    const featuredFirst = [...live].sort((a, b) => Number(b.featured) - Number(a.featured));
    const offers = await livePublicOffers(rows).catch(() => null);
    return { ok: true, cards: featuredFirst.slice(0, HOME_CARD_COUNT).map(toProductCard), inStock: live.length, groups: categoryCounts(live), offers };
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
  const lastSync = await lastSupplierSync().catch(() => null);
  try {
    const rows = await websiteRows();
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
