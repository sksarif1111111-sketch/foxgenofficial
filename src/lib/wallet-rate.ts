/** Owner-defined accounting rate; not a live exchange-rate quote. */
export const INR_PER_WALLET_USD = 100;
export function walletUsd(amount: number, currency: string) { return currency === 'INR' ? amount / INR_PER_WALLET_USD : amount; }
/** Telegram always shows both prices, rupees first: "₹1499 INR · $14.99 USD". */
export function dualPrice(p: { price_usdt: number | null; price_inr: number | null }, _displayCurrency?: 'INR' | 'USD') {
  return [p.price_inr === null ? null : `₹${Math.round(p.price_inr)} INR`, p.price_usdt === null ? null : `$${p.price_usdt.toFixed(2)} USD`].filter(Boolean).join(' · ') || 'Price not configured';
}