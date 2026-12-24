import { adminCanBuy } from "./admin-product-order";
import { compareQuickNames } from "./quick-product";

export type PriceExportScope = "published" | "available";
export type ProductPriceLine = { name: string; usdt: string; inr: string };
type Row = Record<string, unknown>;

function amount(value: unknown): string {
  if (value === null || value === undefined || value === "") return "Not set";
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? number.toFixed(2) : "Not set";
}

/** Export the whole published catalogue, never the current search or visible page. */
export function productPriceLines(rows: Row[], scope: PriceExportScope): ProductPriceLine[] {
  return rows.filter(row => row["shop_published"] === true && row["status"] !== "archived" && row["supplier_removed"] !== true && (scope === "published" || adminCanBuy(row)))
    .map(row => ({
      id: String(row["id"] ?? ""), name: String(row["name"] ?? ""),
      usdt: amount(row["price_usdt"]),
      inr: row["price_inr"] != null ? amount(row["price_inr"]) : `${amount(row["display_price_inr"])}${amount(row["display_price_inr"]) === "Not set" ? "" : " (auto)"}`,
    }))
    .sort(compareQuickNames)
    .map(({ name, usdt, inr }) => ({ name, usdt, inr }));
}