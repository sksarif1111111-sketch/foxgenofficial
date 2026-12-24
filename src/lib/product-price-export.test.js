import { expect, test } from "bun:test";
import { productPriceLines } from "./product-price-export";
const product = (name, extra = {}) => ({ id: name, name, shop_published: true, status: "active", supplier_removed: false, availability: "in_stock", stock_mode: "tracked", stock_quantity: 1, price_usdt: 59, price_inr: 5999, ...extra });
test("exports published products including out of stock but not hidden, archived or removed", () => {
  const rows = [product("Available"), product("Sold out", { availability: "out_of_stock" }), product("Hidden", { shop_published: false }), product("Archived", { status: "archived" }), product("Removed", { supplier_removed: true })];
  expect(productPriceLines(rows, "published").map(r => r.name)).toEqual(["Available", "Sold out"]);
});
test("available selection excludes depleted counted stock and out-of-stock products", () => {
  const rows = [product("Yes"), product("Zero", { stock_quantity: 0 }), product("Out", { availability: "out_of_stock" }), product("Soon", { availability: "coming_soon" })];
  expect(productPriceLines(rows, "available").map(r => r.name)).toEqual(["Yes"]);
});
test("preserves the owner's separate selling prices, not supplier costs", () => {
  expect(productPriceLines([product("Gamma", { cost_usd: 4, wholesale_price: 4 })], "published")).toEqual([{ name: "Gamma", usdt: "59.00", inr: "5999.00" }]);
});
test("missing INR uses the existing displayed conversion with auto label, missing prices never become zero", () => {
  expect(productPriceLines([product("A", { price_inr: null, display_price_inr: 5900 }), product("B", { price_inr: null, price_usdt: null })], "published")).toEqual([{ name: "A", usdt: "59.00", inr: "5900.00 (auto)" }, { name: "B", usdt: "Not set", inr: "Not set" }]);
});
test("exports every row without a visible page limit and preserves names", () => {
  const rows = Array.from({ length: 1101 }, (_, i) => product(`পণ্য ${i}`));
  expect(productPriceLines(rows, "published")).toHaveLength(1101);
  expect(productPriceLines([product("AI · Plan 10"), product("AI · Plan 2")], "published").map(r => r.name)).toEqual(["AI · Plan 2", "AI · Plan 10"]);
});