/** Client-safe coupon helpers. The real discount is always computed on the server. */
export function couponErrorMessage(raw: string | undefined | null): string | null {
  if (!raw) return null;
  const at = raw.indexOf("COUPON:");
  return at >= 0 ? raw.slice(at + 7).trim() : null;
}
export function normalizeCouponCode(code: string) {
  return code.replace(/\s+/g, "").toUpperCase();
}
