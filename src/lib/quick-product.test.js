import { describe, expect, it } from "vitest";
import { quickProductInput, quickPublished, quickInrPrice, removeQuickProduct, compareQuickNames, quickStock } from "./quick-product";
import { fixedPrices, ownerMarkup } from "./custom-reseller";

describe("quick product pricing rules", () => {
  it("groups names A–Z, sorts numeric variants naturally and puts number-leading names last", () => {
    const names = ["2 Tools", "Lovable 10", "Cloud Pro", "Lovable 2", "1 Tool", "Adobe", "cloud Basic"];
    expect(names.map((name, id) => ({ name, id: String(id) })).sort(compareQuickNames).map(row => row.name)).toEqual(["Adobe", "cloud Basic", "Cloud Pro", "Lovable 2", "Lovable 10", "1 Tool", "2 Tools"]);
  });
  it("shows actual counted stock without inventing manual quantities", () => {
    expect(quickStock({ availability: "in_stock", stock_mode: "tracked", stock_quantity: 12 })).toBe("In stock · 12 available");
    expect(quickStock({ availability: "in_stock", stock_mode: "tracked", stock_quantity: 0 })).toBe("Out of stock · 0 available");
    expect(quickStock({ availability: "in_stock", stock_mode: "manual", stock_quantity: null })).toBe("In stock · quantity not tracked");
    expect(quickStock({ availability: "out_of_stock", stock_mode: "tracked", stock_quantity: 12 })).toBe("Out of stock");
    expect(quickStock({ availability: "coming_soon", stock_mode: "manual", stock_quantity: null })).toBe("Coming soon");
  });
  it("shows published products only, never archived ones", () => {
    expect(quickPublished({ shop_published: true, status: "active" })).toBe(true);
    expect(quickPublished({ shop_published: false, status: "active" })).toBe(false);
    expect(quickPublished({ shop_published: true, status: "archived" })).toBe(false);
    expect(quickPublished({ shop_published: null, status: "active" })).toBe(false);
  });
  it("immediately removes an unpublished product from all loaded quick pages without deleting the management record", () => {
    const product = { id: "unpublished", name: "Kept in management" };
    const pages = [{ rows: [product, { id: "published" }], next: 24 }, { rows: [product], next: null }];
    expect(removeQuickProduct(pages, product.id)).toEqual([
      { rows: [{ id: "published" }], next: 24 }, { rows: [], next: null },
    ]);
    expect(pages[0].rows).toContain(product);
  });
  it("keeps the owner's $2 profit when supplier $4 changes", () => {
    const profit = ownerMarkup(4, "USD", 6, null, 100);
    expect(profit.usd).toBe(2);
    expect(fixedPrices(5, "USD", profit.usd, 100)).toEqual({ usd: 7, inr: 700 });
    expect(fixedPrices(3, "USD", profit.usd, 100)).toEqual({ usd: 5, inr: 500 });
  });
  it("image-only saves cannot overwrite prices or publication", () => {
    expect(quickProductInput.parse({ id: "00000000-0000-4000-8000-000000000001", logo_url: "https://example.com/logo.png", shop_published: false, price: 1 })).toEqual({ id: "00000000-0000-4000-8000-000000000001", logo_url: "https://example.com/logo.png" });
  });
  it("USD-only edits leave INR following USD unless the owner chose its own profit", () => {
    expect(quickInrPrice({ price_inr: 800, markup_fixed_inr: null }, undefined)).toBeNull();
    expect(quickInrPrice({ price_inr: 5999, markup_fixed_inr: 1999 }, undefined)).toBe(5999);
    expect(quickInrPrice({ price_inr: 5999, markup_fixed_inr: 1999 }, null)).toBeNull();
    expect(quickInrPrice({ price_inr: 800, markup_fixed_inr: null }, 650)).toBe(650);
  });
});