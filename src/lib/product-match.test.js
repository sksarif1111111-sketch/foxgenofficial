import { expect, test } from "bun:test";
import { productMatchKey, resolveDuplicateGroups } from "./product-match";
import { marginPrices } from "./custom-reseller";
import { supplierOf, supplierMargin } from "./supplier-policy";

const item = (over) => ({ id: "a", supplier: "api1", name: "Gemini Plus 6 months", duration: null, override: null, costUsd: 0.5, inStock: true, shown: true, ...over });

test("same product written differently matches; different duration does not", () => {
  expect(productMatchKey("Google Gemini Plus 6 month's")).toBe(productMatchKey("Gemini Plus 6 Months"));
  expect(productMatchKey("Gemini Plus 1 year")).toBe(productMatchKey("Gemini Plus 12 months"));
  expect(productMatchKey("Gemini Pro 3 month")).not.toBe(productMatchKey("Gemini Pro 6 month"));
  expect(productMatchKey("Gemini Plus", "6 months")).toBe(productMatchKey("Gemini Plus 6 months"));
});

test("the cheapest reseller wins and the product is listed once", () => {
  const groups = resolveDuplicateGroups([item({ id: "a", supplier: "api1", costUsd: 0.5 }), item({ id: "b", supplier: "api2", costUsd: 0.3, shown: false })]);
  expect(groups).toHaveLength(1);
  expect(groups[0].winner.id).toBe("b");
  expect(groups[0].losers.map((l) => l.id)).toEqual(["a"]);
});

test("an out-of-stock cheapest listing gives way to one that can be bought", () => {
  const groups = resolveDuplicateGroups([item({ id: "a", supplier: "api1", costUsd: 0.5 }), item({ id: "b", supplier: "api2", costUsd: 0.3, inStock: false })]);
  expect(groups[0].winner.id).toBe("a");
});

test("one reseller alone, or a separated product, is never hidden", () => {
  expect(resolveDuplicateGroups([item({ id: "a" }), item({ id: "b" })])).toHaveLength(0);
  expect(resolveDuplicateGroups([item({ id: "a" }), item({ id: "b", supplier: "api2", override: "solo" })])).toHaveLength(0);
});

test("owner can join products whose names differ", () => {
  const groups = resolveDuplicateGroups([item({ id: "a", name: "Gemini Advanced", override: "join:1" }), item({ id: "b", supplier: "digihup", name: "Bard Pro", override: "join:1", costUsd: 0.2 })]);
  expect(groups[0].winner.id).toBe("b");
});

test("30% margin on a $0.30 cost sells at $0.39", () => {
  expect(marginPrices(0.3, "USD", 30, 100)).toEqual({ usd: 0.39, inr: 39 });
  expect(marginPrices(10, "USD", 10, 100)).toEqual({ usd: 11, inr: 1100 });
  expect(marginPrices(100, "INR", 20, 100)).toEqual({ usd: 1.2, inr: 120 });
  expect(marginPrices(0.333, "USD", 0, 100).usd).toBe(0.333);
});

test("added reseller ids and margins are recognised", () => {
  expect(supplierOf("api12:sku")).toBe("api12");
  expect(supplierOf("custom:1")).toBe("custom");
  expect(supplierOf("plain-uuid")).toBe("reseller");
  expect(supplierMargin("api1", { supplier_margin_api1: "30" })).toBe(30);
  expect(supplierMargin("api1", {})).toBeNull();
  expect(supplierMargin("api1", { supplier_margin_api1: "-5" })).toBeNull();
});
