import { describe, expect, it } from "bun:test";
import { categoryCounts, listProducts, listingPage, parsePageParam, shopListingPath } from "./shop-listing";

const products = Array.from({ length: 75 }, (_, i) => ({ id: `p${i}`, name: i % 2 ? `Canva plan ${i}` : `ChatGPT plan ${i}`, short_description: "One month", purchasable: i < 50, price_usdt: (i % 4) + 1 }));
describe("public product pages", () => {
  it("keeps pages at 24 items without a gap or repeated product", () => {
    const list = listProducts(products, {});
    const pages = [1, 2, 3, 4].map((p) => listingPage(list, p));
    expect(pages.map((p) => p.items.length)).toEqual([24, 24, 24, 3]);
    expect(pages.flatMap((p) => p.items.map((i) => i.id))).toEqual(list.map((i) => i.id));
    expect(new Set(pages.flatMap((p) => p.items.map((i) => i.id))).size).toBe(75);
  });
  it("puts stock first and preserves input tiebreakers", () => {
    const list = listProducts(products, {});
    expect(list[0].id).toBe("p0");
    expect(list[49].purchasable).toBe(true);
    expect(list[50].purchasable).toBe(false);
  });
  it("returns only the selected category and a category-aware total", () => {
    const list = listProducts(products, { category: "ai" });
    const page = listingPage(list, 2);
    expect(page.total).toBe(38);
    expect(page.pageCount).toBe(2);
    expect(page.items).toHaveLength(14);
    expect(page.items.every((p) => p.name.startsWith("ChatGPT"))).toBe(true);
    expect(categoryCounts(products).find((c) => c.id === "ai").count).toBe(38);
  });
  it("preserves search and sort on every slice", () => {
    const list = listProducts(products, { q: "ONE MONTH", sort: "high" });
    expect(list).toHaveLength(75);
    expect(list[0].price_usdt).toBe(4);
    expect(list[0].id).toBe("p3");
    expect(listProducts(products, { q: "not found" })).toHaveLength(0);
  });
  it("empty inventory is one empty page, not an endless page chain", () => {
    expect(listingPage([], 1)).toEqual({ items: [], total: 0, pageCount: 1, outOfRange: false });
    expect(listingPage([], 2).outOfRange).toBe(true);
  });
  it("out-of-range pages never pretend to be page one", () => {
    expect(listingPage(products, 5).outOfRange).toBe(true);
    expect(listingPage(products, 5).items).toEqual([]);
  });
  it("normalises invalid and explicit page-one values", () => {
    expect(parsePageParam(undefined)).toBeUndefined();
    for (const value of [1, "1", "no", -1, 0, 1.2, "2.5", 1000000, "<script>"]) expect(parsePageParam(value)).toBe(1);
    expect(parsePageParam("2")).toBe(2);
    expect(parsePageParam(3)).toBe(3);
  });
  it("gives page two its own canonical and keeps a useful category", () => {
    expect(shopListingPath({ page: 2 })).toBe("/shop?page=2");
    expect(shopListingPath({ page: 1 })).toBe("/shop");
    expect(shopListingPath({ category: "ai", page: 2 })).toBe("/shop?category=ai&page=2");
    expect(shopListingPath({ category: "<script>" })).toBe("/shop");
  });
});
