import { describe, expect, it } from "vitest";
import { quickProductInput, quickPublished } from "./quick-product";
import { fixedPrices, ownerMarkup } from "./custom-reseller";

describe("quick product pricing rules", () => {
  it("shows published products only, never archived ones", () => {
    expect(quickPublished({ shop_published: true, status: "active" })).toBe(true);
    expect(quickPublished({ shop_published: false, status: "active" })).toBe(false);
    expect(quickPublished({ shop_published: true, status: "archived" })).toBe(false);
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
});