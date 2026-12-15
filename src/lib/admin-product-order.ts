import { brandKeyFor } from "./brand-logos";
import { STORE_CATEGORIES, categoryOf } from "./store-categories";

type Row = Record<string, unknown>;

/** Brands that belong to one company sit next to each other in the Admin list. */
const FAMILY: Record<string, string> = {
  chatgpt: "openai", codex: "openai",
  gemini: "google", "google ai": "google", gmail: "google", youtube: "google",
  copilot: "microsoft", outlook: "microsoft",
};

export function brandFamily(name: string): string {
  const brand = brandKeyFor(name) ?? (name.trim().toLowerCase().split(/[^a-z0-9]+/).find(Boolean) ?? "");
  return FAMILY[brand] ?? brand;
}

export const adminCanBuy = (row: Row) => row["availability"] === "in_stock" && (row["stock_mode"] !== "tracked" || Number(row["stock_quantity"] ?? 0) > 0);

/** In-stock products shown in the store first, hidden in-stock ones next, out-of-stock after, archived last; inside each part the same brand stays together. */
export function orderAdminProducts<T extends Row>(rows: T[]): T[] {
  const part = (row: T) => row["status"] === "archived" ? 3 : !adminCanBuy(row) ? 2 : row["shop_published"] === false ? 1 : 0;
  const category = (name: string) => { const i = STORE_CATEGORIES.findIndex((c) => c.id === categoryOf(name)); return i < 0 ? STORE_CATEGORIES.length : i; };
  const items = rows.map((row, index) => {
    const name = String(row["name"] ?? "");
    return { row, index, part: part(row), category: category(name), family: brandFamily(name), brand: brandKeyFor(name) ?? "", name: name.toLowerCase() };
  });
  // A brand family takes the earliest category any of its products has, so the whole family stays in one run.
  const familyCategory = new Map<string, number>();
  for (const item of items) familyCategory.set(item.family, Math.min(familyCategory.get(item.family) ?? item.category, item.category));
  const cat = (family: string) => familyCategory.get(family) ?? 0;
  return items.sort((a, b) => a.part - b.part || cat(a.family) - cat(b.family) || a.family.localeCompare(b.family) || a.brand.localeCompare(b.brand) || a.name.localeCompare(b.name) || a.index - b.index).map((x) => x.row);
}
