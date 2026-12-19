import { validUnits, type CartLine } from "./store-cart";

type PricedProduct = { id: string; min_units: number; max_units: number; purchasable: boolean; price_usdt: number | null; price_inr: number | null };
/** Catalogue prices are only a preview; locked checkout calculates the charged total. */
export function cartTotal(lines: CartLine[], products: PricedProduct[], currency: string, rate: number) {
  if (!lines.length) return null;
  let cents = 0;
  for (const line of lines) {
    const product = products.find(p => p.id === line.id);
    if (!product?.purchasable || !validUnits(line.quantity, product)) return null;
    const price = currency === "INR" ? product.price_inr ?? (product.price_usdt === null ? null : product.price_usdt * rate) : product.price_usdt;
    if (price === null || !Number.isFinite(price) || price <= 0) return null;
    cents += Math.round(price * line.quantity * 100);
  }
  return cents / 100;
}