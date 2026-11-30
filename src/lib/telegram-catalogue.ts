import { dualPrice } from './wallet-rate';
type Listed = { purchasable: boolean };
/** Website "recommended" order: purchasable first, keeping the existing shop_order order inside each group. */
export function sortForCatalogue<T extends Listed>(rows: T[]): T[] {
  return [...rows.filter(r => r.purchasable), ...rows.filter(r => !r.purchasable)];
}
const esc = (v: unknown) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
/** Short photo caption that always fits Telegram's 1024-character limit; long text lives behind Details. */
export function botCaption(p: { name: string; price_usdt: number | null; price_inr: number | null; stock_label: string; short_description: string | null }, displayCurrency?: 'INR' | 'USD'): string {
  const head = `<b>${esc(p.name)}</b>\nPrice: ${esc(dualPrice(p, displayCurrency))}\n○ ${esc(p.stock_label)}`;
  const room = 1000 - head.length;
  const plain = (p.short_description ?? '').replace(/\s+/g, ' ').trim();
  if (!plain || room < 40) return head.slice(0, 1000);
  let short = plain;
  while (esc(short).length > room - 4) short = short.slice(0, Math.floor(short.length * 0.9));
  return `${head}\n\n${esc(short)}${short.length < plain.length ? '…' : ''}`;
}
