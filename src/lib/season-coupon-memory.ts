/**
 * Remembers, for this browser tab's shopping session only, the campaign coupon a visitor chose to copy,
 * so checkout can offer it again. A reminder only: the existing coupon check still decides the discount.
 */
const KEY = "foxy-season-coupon";

export function rememberSeasonCoupon(code: string): void {
  try { window.sessionStorage.setItem(KEY, code); } catch { /* private mode: nothing to remember */ }
}

export function rememberedSeasonCoupon(): string | null {
  try { return window.sessionStorage.getItem(KEY); } catch { return null; }
}

/** The reminder is offered only for the coupon of the campaign that is live right now and only while no code is in use. */
export function seasonCouponReminder(remembered: string | null, liveCode: string | null, current: string): string | null {
  if (!remembered || !liveCode) return null;
  const same = (a: string, b: string) => a.trim().toUpperCase() === b.trim().toUpperCase();
  if (!same(remembered, liveCode) || same(current, liveCode)) return null;
  return liveCode;
}
