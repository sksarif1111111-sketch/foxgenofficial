/**
 * The seasonal poster shown when a visitor enters the store.
 *
 * The poster only appears while the coupon named here is switched on and inside its dates
 * in Admin → Coupons; the percentage and end date shown always come from that coupon.
 * To change season, edit the name and coupon code here. No other code change is needed.
 */
export const SEASON_OFFER = {
  name: "Winter Offer",
  couponCode: "FOXYWINTER10",
} as const;
