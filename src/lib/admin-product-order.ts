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

export type AdminProductGroup = "new" | "published" | "unpublished" | "archived";

/** Which Product management box a product belongs to. New reseller arrivals wait in "new" until the owner decides. */
export function adminProductGroup(row: Row): AdminProductGroup {
  if (row["status"] === "archived") return "archived";
  if (row["shop_published"] === true) return "published";
  return row["review_pending"] === true ? "new" : "unpublished";
}

/** Not published although the reseller can deliver it right now. */
export const resellerStockWaiting = (row: Row) => adminProductGroup(row) === "unpublished" && Boolean(row["reseller_product_id"]) && adminCanBuy(row);

/** Published products on top, unpublished ones below, archived last; in each part in-stock comes first and the same brand stays together. */
export function orderAdminProducts<T extends Row>(rows: T[]): T[] {
  const part = (row: T) => {
    const group = adminProductGroup(row);
    if (group === "archived") return 4;
    return (group === "published" ? 0 : 2) + (adminCanBuy(row) ? 0 : 1);
  };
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
