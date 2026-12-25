import { queryOptions } from "@tanstack/react-query";
import { createServerFn } from "@tanstack/react-start";
import type { SeasonOffer } from "@/lib/season-offer";

/** The seasonal poster's offer, or null when its coupon is not usable right now. Display only: checkout computes the discount. */
export const publicSeasonOffer = createServerFn({ method: "GET" }).handler(async (): Promise<SeasonOffer | null> => {
  const { db } = await import("@/lib/hub.server");
  const { liveSeasonOffer } = await import("@/lib/season-offer");
  const { SEASON_OFFER } = await import("@/config/season-offer");
  const { data, error } = await db.from("shop_coupons").select("code,aliases,discount_type,value,active,starts_at,ends_at,product_ids,channels").eq("active", true).limit(500);
  if (error) return null;
  return liveSeasonOffer(data ?? [], SEASON_OFFER.name, SEASON_OFFER.couponCode);
});

/** One cached answer for every seasonal element; the first page load carries it so nothing swaps in afterwards. */
export const seasonOfferQuery = queryOptions({
  queryKey: ["season-offer"],
  queryFn: () => publicSeasonOffer(),
  staleTime: 5 * 60_000,
});
