import { dualPrice } from './wallet-rate';
import { alertHeader, type ProductAlertKind } from './bot-alert-policy';
type Listed = { purchasable: boolean };
/** Website "recommended" order: purchasable first, keeping the existing shop_order order inside each group. */
export function sortForCatalogue<T extends Listed>(rows: T[]): T[] {
  return [...rows.filter(r => r.purchasable), ...rows.filter(r => !r.purchasable)];
}
const esc = (v: unknown) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
/** Supplier text carries Telegram custom-emoji codes like {ce:123:⚡}; keep the plain emoji, drop the code. */
export const plainEmoji = (v: string | null | undefined) => (v ?? '').replace(/\{ce:\d+:([^}]*)\}/gu, '$1');
/** Short photo caption that always fits Telegram's 1024-character limit; long text lives behind Details. */
export function botCaption(p: { name: string; price_usdt: number | null; price_inr: number | null; stock_label: string; short_description: string | null }, displayCurrency?: 'INR' | 'USD'): string {
  const head = `<b>${esc(p.name)}</b>\nPrice: ${esc(dualPrice(p, displayCurrency))}\n○ ${esc(p.stock_label)}`;
  const room = 1000 - head.length;
  const plain = plainEmoji(p.short_description).replace(/\s+/g, ' ').trim();
  if (!plain || room < 40) return head.slice(0, 1000);
  let short = plain;
  while (esc(short).length > room - 4) short = short.slice(0, Math.floor(short.length * 0.9));
  return `${head}\n\n${esc(short)}${short.length < plain.length ? '…' : ''}`;
}
type CardProduct = { name: string; price_usdt: number | null; price_inr: number | null; stock_label: string; purchasable: boolean; short_description: string | null; description?: string | null; duration_label: string | null; warranty_label?: string | null; delivery_method: string; activation_method: string | null; requires_buyer_email: boolean; features: string[]; activation_steps: string[]; requirements: string[]; important_notes: string[]; replacement_policy: string | null };
export type ProductStats = { sold: number; ratingAvg: number | null; ratingCount: number };
const label = (v: string | null | undefined) => (v ?? '').replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
/** "🔥 120 sold · ⭐ 4.8 (12)" from real delivered orders and buyer ratings; empty when nothing to show. */
export function statsLine(s: ProductStats | null | undefined): string {
  if (!s) return '';
  const parts = [s.sold > 0 ? `🔥 ${s.sold} sold` : '', s.ratingCount > 0 && s.ratingAvg !== null ? `⭐ ${s.ratingAvg.toFixed(1)} (${s.ratingCount})` : ''].filter(Boolean);
  return parts.join(' · ');
}
/** Single-message product card (≤4096 chars) with the full details in an expandable quote. */
export function botProductCard(p: CardProduct, displayCurrency?: 'INR' | 'USD', stats?: ProductStats | null): string {
  const head = [`<b>${esc(p.name)}</b>`, `💵 Price: <b>${esc(dualPrice(p, displayCurrency))}</b>`, `${p.purchasable ? '○' : '●'} ${p.purchasable ? esc(p.stock_label) : '<b>Out of stock</b>'}`, statsLine(stats)].filter(Boolean).join('\n');
  const meta = [p.duration_label ? `⏳ Duration: ${esc(p.duration_label)}` : '', p.warranty_label ? `🛡 Warranty: ${esc(p.warranty_label)}` : '', p.activation_method ? `📦 Delivery Format: ${esc(label(p.activation_method))}` : '', `🚚 Delivery Type: ${p.requires_buyer_email ? 'Email' : esc(label(p.delivery_method) || 'Telegram chat')}`].filter(Boolean).join('\n');
  const list = (title: string, items: string[], numbered = false) => items.length ? `\n\n<b>${title}</b>\n${items.map((t, i) => `${numbered ? `${i + 1}.` : '✓'} ${esc(t)}`).join('\n')}` : '';
  const delivery = `🚚 Delivery Type: ${p.requires_buyer_email ? 'Email' : esc(label(p.delivery_method) || 'Telegram chat')}`;
  // A supplier's own step-by-step text is shown in full; its delivery line is replaced by how this store delivers.
  const supplied = !p.features.length && (p.description ?? '').trim().includes('\n') ? plainEmoji(p.description) : '';
  const rich = supplied ? (() => {
    let replaced = false;
    const lines = supplied.split('\n').map(line => line.replace(/\s+/g, ' ').trim()).map(line => /^[^A-Za-z]*delivery type\s*:/i.test(line) ? (replaced = true, delivery) : esc(line));
    const text = lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
    return replaced ? text : `${text}\n${delivery}`;
  })() : '';
  const blocks = [rich || meta, list('Product Information', p.features), list('🔄 Activation Requirements', [...p.requirements, ...p.activation_steps], true), p.important_notes.length ? `\n\n<b>⚠️ Important Note</b>\n${p.important_notes.map(esc).join('\n')}` : '', p.replacement_policy ? `\n\n<b>❗ Replacement Policy</b>\n${esc(p.replacement_policy)}` : ''];
  let inner = blocks.join('');
  const intro = !rich && !p.features.length && p.short_description ? `\n\n${esc(plainEmoji(p.short_description).replace(/\s+/g, ' ').trim())}` : '';
  const shell = (body: string) => `${head}${intro}\n\n<blockquote${rich ? '' : ' expandable'}>${body}</blockquote>`;
  // Trim whole lines so HTML tags never break, keeping the card inside Telegram's limit.
  while (shell(inner).length > 4000) { const cut = inner.lastIndexOf('\n'); if (cut <= 0) { inner = meta; break; } inner = inner.slice(0, cut); }
  const open = (inner.match(/<b>/g) ?? []).length - (inner.match(/<\/b>/g) ?? []).length;
  return shell(open > 0 ? `${inner}</b>` : inner);
}

type NoticeProduct = { name: string; price_usdt: number | null; price_inr: number | null };
const NOTICE_TEXT: Record<ProductAlertKind, { lead: string; close: string }> = {
  product_new: { lead: 'A new product just arrived.', close: 'Tap below to see the full details and order.' },
  product_hot: { lead: 'Picked for you by our team.', close: 'Tap below to see the full details and order.' },
  product_out: { lead: 'This product just sold out.', close: 'Tap Notify me and we will message you when it returns.' },
  product_back: { lead: 'Fresh units just landed.', close: 'Restocked units go fast — order now before it runs out again!' },
  product_low: { lead: 'Only the last units are left.', close: 'Final units remaining — grab yours before it sells out!' },
  product_price_up: { lead: 'This product has a fresh price.', close: 'Tap below to see the full details.' },
  product_price_down: { lead: 'This product has a fresh price.', close: 'Tap below to see the full details.' },
};
/** Short bot notice: heading, one line, a small product / stock / price table and a closing line. `stock` is the live tracked count, or null when stock is not counted. */
export function productNotice(kind: ProductAlertKind, p: NoticeProduct, stock: number | null, note?: string): string {
  const text = NOTICE_TEXT[kind];
  const units = stock !== null && stock > 0 ? stock : null;
  const lead = kind === 'product_low' && units ? `🔥 <b>Just ${units} left</b> in stock` : kind === 'product_back' && units ? `📦 <b>${units}</b> ${units === 1 ? 'unit is' : 'units are'} ready.` : text.lead;
  const stockLine = kind === 'product_out' ? '📦 Stock: <b>Sold out</b>' : kind === 'product_low' && units ? `📦 Stock left: <b>${units}</b>` : units ? `📦 In stock: <b>${units} ready</b>` : '📦 In stock: <b>Available</b>';
  return `${alertHeader(kind)}\n${note ? esc(note) : lead}\n<blockquote>🛒 Product: <b>${esc(p.name)}</b>\n${stockLine}\n💰 Price: <b>${esc(dualPrice(p))}</b></blockquote>\n${text.close}`;
}
