import { MORE_CATEGORY, STORE_CATEGORIES, categoryOf } from "./store-categories";

/** One listing rule for the server-rendered Shop pages and the hydrated list, so page URLs show the same products either way. */
export const LIST_STEP = 24;
export type ListingSort = "recommended" | "low" | "high";

type Listable = { name: string; short_description?: string | null; purchasable: boolean; price_usdt: number | null };

/** Filters and orders products. Input order (shop order, created, id) is the stable tiebreaker, so pages never gap or repeat. */
export function listProducts<T extends Listable>(products: readonly T[], opts: { category?: string | undefined; q?: string | undefined; sort?: ListingSort | undefined }): T[] {
  const q = (opts.q ?? "").trim().toLowerCase();
  const category = opts.category && opts.category !== "all" ? opts.category : null;
  const list = products.filter(
    (p) => (!category || categoryOf(p.name) === category) && (!q || p.name.toLowerCase().includes(q) || (p.short_description ?? "").toLowerCase().includes(q)),
  );
  const sort = opts.sort ?? "recommended";
  if (sort === "recommended") return list.sort((a, b) => Number(b.purchasable) - Number(a.purchasable));
  return list.sort((a, b) =>
    sort === "low"
      ? (a.price_usdt ?? Number.POSITIVE_INFINITY) - (b.price_usdt ?? Number.POSITIVE_INFINITY)
      : (b.price_usdt ?? -1) - (a.price_usdt ?? -1),
  );
}

export function categoryCounts(products: ReadonlyArray<{ name: string }>): Array<{ id: string; label: string; count: number }> {
  const counts = new Map<string, number>();
  for (const p of products) counts.set(categoryOf(p.name), (counts.get(categoryOf(p.name)) ?? 0) + 1);
  return [...STORE_CATEGORIES, MORE_CATEGORY].map((c) => ({ id: c.id as string, label: c.label, count: counts.get(c.id) ?? 0 })).filter((c) => c.count > 0);
}

export const pageCountOf = (total: number) => Math.max(1, Math.ceil(total / LIST_STEP));

/** URL page value: undefined when absent, 1 for anything that must normalise to the base listing, otherwise the page (2 or more). */
export function parsePageParam(value: unknown): number | undefined {
  if (value === undefined || value === null || value === "") return undefined;
  const n = typeof value === "number" ? value : typeof value === "string" && /^\d{1,6}$/.test(value) ? Number(value) : Number.NaN;
  return Number.isSafeInteger(n) && n >= 2 && n <= 999_999 ? n : 1;
}

/** One page of a list; a page past the end is reported, never silently replaced with page one. */
export function listingPage<T>(list: readonly T[], page: number): { items: T[]; total: number; pageCount: number; outOfRange: boolean } {
  const pageCount = pageCountOf(list.length);
  const outOfRange = page > pageCount;
  const start = (page - 1) * LIST_STEP;
  return { items: outOfRange ? [] : list.slice(start, start + LIST_STEP), total: list.length, pageCount, outOfRange };
}

/** Next page link for the first page while more products were already opened by scrolling. */
export function nextPageAfter(page: number, shown: number, pageCount: number): number | null {
  const next = page === 1 ? Math.max(1, Math.ceil(shown / LIST_STEP)) + 1 : page + 1;
  return next <= pageCount ? next : null;
}

/** Canonical path for a listing view; page one and unknown categories fall back to the base listing. */
export function shopListingPath(input: { category?: string | undefined; page?: number | undefined }): string {
  const params: string[] = [];
  const known = input.category && [...STORE_CATEGORIES, MORE_CATEGORY].some((c) => c.id === input.category);
  if (known) params.push(`category=${encodeURIComponent(input.category as string)}`);
  if (input.page && input.page > 1) params.push(`page=${input.page}`);
  return params.length ? `/shop?${params.join("&")}` : "/shop";
}
