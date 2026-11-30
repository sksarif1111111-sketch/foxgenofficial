import type { TelegramKeyboard } from './telegram-navigation';
import { paymentDisplayName } from './payment-display';

type Method = { id: string; name: string; provider: string; currency: string; recipient: string | null };
/** Wallet appears only when the balance covers the total; other methods need a configured recipient and a price in their currency. */
export function paymentMenu(productId: string, quantity: number, methods: Method[], prices: { price_inr: number | null; price_usdt: number | null }, balance: number, total: number | null = null): TelegramKeyboard {
  return methods.filter(m => ['wallet', 'upi', 'binance_id', 'usdt_bep20'].includes(m.provider)
    && (m.provider === 'wallet' ? total !== null && balance >= total : Boolean(m.recipient))
    && (m.currency === 'INR' ? prices.price_inr !== null : prices.price_usdt !== null))
    .map(m => [{ text: m.provider === 'wallet' ? `👛 Pay with balance ($${balance.toFixed(2)})` : `${m.provider === 'upi' ? '🇮🇳' : m.provider === 'usdt_bep20' ? '💎' : '🟡'} ${paymentDisplayName(m)}`,
      // UUID + UUID exceeds Telegram's 64-byte callback limit. Resolve provider server-side.
      callback_data: `pay:${productId}:${quantity}:${m.provider}`, style: m.provider === 'wallet' ? 'success' : 'primary' }]);
}
