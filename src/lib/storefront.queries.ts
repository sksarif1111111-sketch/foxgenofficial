import { queryOptions } from "@tanstack/react-query";
import { homeStorefront, offersStorefront, shopListing } from "./storefront.functions";
import type { ListingCurrency, ListingSort } from "./shop-listing";

/** The currency only changes the order of a price sort, so it joins the cache key (and the request) for those sorts alone. */
export const shopListingOptions = ({ currency, ...rest }: { page: number; brand?: string; category?: string; q?: string; sort?: ListingSort; currency?: ListingCurrency }) => {
  const input = rest.sort === "low" || rest.sort === "high" ? { ...rest, currency: currency ?? "USD" } : rest;
  return queryOptions({
  queryKey: ["shop-listing", input],
  queryFn: () => shopListing({ data: input }),
  staleTime: 20_000,
  refetchInterval: 30_000,
  retry: 1,
  });
};
export const homeStorefrontOptions = () => queryOptions({
  queryKey: ["home-catalog"],
  queryFn: () => homeStorefront(),
  staleTime: 20_000,
  refetchInterval: 30_000,
  retry: 1,
});
export const offersStorefrontOptions = () => queryOptions({
  queryKey: ["offers-storefront"],
  queryFn: () => offersStorefront(),
  staleTime: 20_000,
  refetchInterval: 30_000,
  retry: 1,
});
