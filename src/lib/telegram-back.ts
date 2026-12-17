/**
 * Where a bot product was opened from, carried as a short token at the end of button data so
 * Back returns to that exact list page instead of restarting the shop.
 * Tokens: `s<page>` all products, `b<brand>.<page>` one brand, `c` the category page,
 * `q` the customer's last search results. At most 14 characters.
 */
const TOKEN = /^(?:s(\d{1,3})|b([a-z0-9]{1,10})\.(\d{1,2})|c|q)$/;
/** Origin tokens for the category page and for the last search results. */
export const CATEGORY_ORIGIN = "c";
export const SEARCH_ORIGIN = "q";

export function listOrigin(list: { brand?: string | null; page: number }): string {
  const page = Math.max(1, Math.floor(list.page) || 1);
  return list.brand ? `b${list.brand}.${Math.min(page, 99)}` : `s${Math.min(page, 999)}`;
}

/** Bot action that reopens the list a token points at; anything unknown falls back to the shop. */
export function backAction(origin: string | null | undefined): string {
  const hit = TOKEN.exec(origin ?? "");
  if (!hit) return "shop";
  if (origin === CATEGORY_ORIGIN) return "categories";
  if (origin === SEARCH_ORIGIN) return "searched";
  return hit[2] ? `brand:${hit[2]}:${Number(hit[3])}` : `shop:${Number(hit[1])}`;
}

/** Keeps a token only when it is well formed, so button data never grows from user input. */
export const cleanOrigin = (origin: string | null | undefined): string => (TOKEN.test(origin ?? "") ? String(origin) : "");

/** `prod:<id>` plus the origin when there is one. */
export const withOrigin = (action: string, origin: string): string => (origin ? `${action}:${origin}` : action);
