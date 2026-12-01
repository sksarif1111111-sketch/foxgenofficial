export type DisplayCurrency = "INR" | "USD";

export function resolveInrRate(value: unknown): number {
  const rate = Number(value);
  return Number.isFinite(rate) && rate >= 1 && rate <= 10000 ? rate : 100;
}

export function resolveDisplayCurrency(input: {
  preference?: string | null;
  accountCountry?: string | null;
  detectedCountry?: string | null;
}): DisplayCurrency {
  if (input.preference === "INR" || input.preference === "USD") return input.preference;
  // The visitor's detected location decides; the account country is only a fallback when no location is known.
  const country = (input.detectedCountry || input.accountCountry || "").toUpperCase();
  return country === "IN" ? "INR" : "USD";
}

const usd = (value: number) => `$${value.toFixed(2)}`;
const inr = (value: number) => `₹${Math.round(value).toLocaleString("en-IN")}`;

/** Display only. Checkout still charges the exact currency returned by the server. */
export function productPriceParts(
  product: { price_usdt: number | null; price_inr: number | null },
  currency: DisplayCurrency,
  inrRate = 100,
): { primary: string; secondary: string | null } | null {
  if (product.price_usdt === null) return null;
  if (currency === "INR") {
    const inrValue = product.price_inr ?? product.price_usdt * resolveInrRate(inrRate);
    return { primary: inr(inrValue), secondary: `≈ ${usd(product.price_usdt)}` };
  }
  return { primary: usd(product.price_usdt), secondary: null };
}

export function moneyLabel(value: number, currency: string): string {
  if (currency === "INR") return inr(value);
  if (currency === "XTR") return `${value} ⭐`;
  return usd(value);
}
