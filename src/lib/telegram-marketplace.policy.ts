/** Quick picks shared by the website and the bot; any other amount is typed through Custom Quantity. */
export const QUANTITY_PICKS = [1, 2, 3, 4, 5, 10] as const;
/** Most units one order may hold, whatever the stock (Admin "Max units per order" tops out here too). */
export const MAX_ORDER_UNITS = 100;
export const quantityChoices = (stock: number, min = 1) => QUANTITY_PICKS.filter(n => n >= min && n <= stock);
/** Bot keyboard rows: three picks per row, as on the website. */
export const quantityRows = (stock: number, min = 1) => {
  const picks = quantityChoices(stock, min);
  const rows: number[][] = [];
  for (let i = 0; i < picks.length; i += 3) rows.push(picks.slice(i, i + 3));
  return rows;
};
export function orderTime(confirmed: string | null, delivered: string | null, minutes: number, now = Date.now()) {
  if (!confirmed) return null;
  const start = Date.parse(confirmed);
  if (!Number.isFinite(start)) return null;
  if (delivered) return `Delivered in ${Math.max(0, Math.ceil((Date.parse(delivered) - start) / 60000))} min`;
  const seconds = Math.ceil((start + minutes * 60000 - now) / 1000);
  return seconds <= 0 ? 'Delayed — support is following up' : `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')} remaining`;
}