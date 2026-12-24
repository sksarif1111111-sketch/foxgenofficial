import { queryOptions } from "@tanstack/react-query";
import { homeStorefront, offersStorefront, shopListing } from "./storefront.functions";
import type { ListingSort } from "./shop-listing";

export const shopListingOptions = (input: { page: number; category?: string; q?: string; sort?: ListingSort }) => queryOptions({
  queryKey: ["shop-listing", input],
  queryFn: () => shopListing({ data: input }),
  staleTime: 20_000,
  refetchInterval: 30_000,
  retry: 1,
});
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
