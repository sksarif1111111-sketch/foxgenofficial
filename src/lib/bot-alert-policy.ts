import { isBroadcastQuietHours, kolkataParts } from "./broadcast-policy";

export const ALERT_KINDS = ["announcement", "product_new", "product_hot", "product_out", "product_back", "product_low", "product_price_up", "product_price_down"] as const;
export type AlertKind = (typeof ALERT_KINDS)[number];
export type ProductAlertKind = Exclude<AlertKind, "announcement">;

/** Messages claimed and sent together; one group a second at most keeps well under Telegram's bulk limit of about 30 a second. */
export const ALERT_BATCH = 15;
/** A stock or price notice still waiting after this long is out of date and is dropped instead of sent late. */
export const ALERT_MAX_AGE_HOURS = 3;
/** The same stock notice for one product is not repeated inside this window. */
export const STOCK_ALERT_COOLDOWN_MS = 6 * 3600_000;
/** Stock changes older than this are dropped instead of announced late. */
export const STOCK_EVENT_MAX_AGE_MS = 14 * 3600_000;

/** Price changes are shown as a neutral update: the owner does not want "increased" or "dropped" wording. */
const HEADERS: Record<ProductAlertKind, string> = {
  product_new: "✨ <b>NEW IN STORE</b>",
  product_hot: "🔥 <b>HOT PRODUCT</b>",
  product_out: "⛔ <b>OUT OF STOCK</b>",
  product_back: "🔥 <b>BACK IN STOCK</b>",
  product_low: "🚨 <b>ALMOST GONE</b>",
  product_price_up: "🔔 <b>NEW UPDATE</b>",
  product_price_down: "🔔 <b>NEW UPDATE</b>",
};
export const ALERT_LABELS: Record<AlertKind, string> = {
  announcement: "📢 Announcement",
  product_new: "✨ New product",
  product_hot: "🔥 Hot product",
  product_out: "⛔ Out of stock",
  product_back: "🔥 Back in stock",
  product_low: "🚨 Almost gone",
  product_price_up: "🔔 New update",
  product_price_down: "🔔 New update",
};
/** "Almost gone" is announced when tracked stock is between 1 and this many units. */
export const LOW_STOCK_UNITS = 3;

export const alertHeader = (kind: ProductAlertKind) => HEADERS[kind];

/** New, hot and back-in-stock need something to buy; out-of-stock needs the opposite. */
export function alertMatchesStock(kind: ProductAlertKind, purchasable: boolean): boolean {
  return kind === "product_out" ? !purchasable : purchasable;
}

type AlertButton = { text: string; callback_data: string };
/** Buy now under sellable products, Notify me under sold-out ones; announcements carry no buttons. */
export function alertButtons(kind: AlertKind, productId: string | null): AlertButton[][] {
  if (kind === "announcement" || !productId) return [];
  const main: AlertButton = kind === "product_out"
    ? { text: "🔔 Notify me", callback_data: `notify:${productId}` }
    : { text: "🛒 Buy now", callback_data: `prod:${productId}` };
  return [[main], [{ text: "🔕 Stop offers", callback_data: "promo_stop" }]];
}

/** Announcements always leave at once; product notices wait for 09:00 IST when night sending is off. */
export function alertNotBefore(kind: AlertKind, now: Date, sendAtNight: boolean): Date {
  if (kind === "announcement" || sendAtNight || !isBroadcastQuietHours(now)) return now;
  const { hour, dayStart } = kolkataParts(now);
  return new Date(dayStart.getTime() + (hour >= 22 ? 33 : 9) * 3600_000);
}

/** The stock change still worth announcing for one product, or null when it went back to where it started. */
export function netStockEvent(kinds: ReadonlyArray<string>): "product_out" | "product_back" | "product_low" | null {
  const turns = kinds.filter((kind) => kind === "product_out" || kind === "product_back");
  const first = turns[0];
  const last = turns[turns.length - 1];
  if (first && last && first === last) return last as "product_out" | "product_back";
  // Stock that ended where it began is not announced, unless it is now down to the last units.
  return kinds[kinds.length - 1] === "product_low" ? "product_low" : null;
}

/** Plain admin text made safe for Telegram and framed as an announcement; null when empty or too long. */
export function announcementMessage(text: string): string | null {
  const safe = text.trim().replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return safe && safe.length <= 3500 ? `📢 <b>ANNOUNCEMENT</b>\n\n${safe}` : null;
}

/** No daily limit or quiet hours for alerts; only recipient preferences and blocking restrict delivery. */
export function canReceiveBotAlert(kind: AlertKind, profile: { promo_opt_out?: boolean | null; bot_blocked_at?: string | null }): boolean {
  return !profile.bot_blocked_at && (kind === "announcement" || !profile.promo_opt_out);
}
