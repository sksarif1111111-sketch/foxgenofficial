import { z } from "zod";

const image = z.string().trim().max(700).refine(value => !value || /^https?:\/\//i.test(value) || /^\/api\/public\/media\//.test(value), "Use an image URL or upload an image.");
export const quickProductInput = z.object({
  id: z.string().uuid(),
  price_usdt: z.number().finite().min(0).max(1000000).optional(),
  price_inr: z.number().finite().min(0).max(100000000).nullable().optional(),
  logo_url: image.optional(),
  image_url: image.optional(),
});

export function quickPublished(row: { shop_published: boolean | null; status: string | null }) {
  return row.shop_published === true && row.status !== "archived";
}

export function compareQuickNames(a: { name: string; id: string }, b: { name: string; id: string }) {
  const numberLast = Number(/^\d/.test(a.name.trim())) - Number(/^\d/.test(b.name.trim()));
  return numberLast || a.name.trim().localeCompare(b.name.trim(), "en", { numeric: true, sensitivity: "base" }) || a.id.localeCompare(b.id);
}

export function quickStock(row: { availability: string; stock_mode: string; stock_quantity: number | null }) {
  if (row.availability === "coming_soon") return "Coming soon";
  if (row.availability !== "in_stock") return "Out of stock";
  if (row.stock_mode !== "tracked") return "In stock · quantity not tracked";
  const quantity = Math.max(0, row.stock_quantity ?? 0);
  return quantity > 0 ? `In stock · ${quantity} available` : "Out of stock · 0 available";
}

/** Remove a successfully unpublished product from every loaded page immediately. */
export function removeQuickProduct<Page extends { rows: { id: string }[] }>(pages: Page[], id: string): Page[] {
  return pages.map(page => ({ ...page, rows: page.rows.filter(row => row.id !== id) }));
}

/** USD-only edits keep INR automatic unless the owner previously chose a separate INR profit. */
export function quickInrPrice(current: { price_inr: number | null; markup_fixed_inr: number | null }, input: number | null | undefined) {
  return input !== undefined ? input : current.markup_fixed_inr === null ? null : current.price_inr;
}