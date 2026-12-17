import { describe, expect, test } from "bun:test";
import { customFeedDisplayUrl, initialCustomPrices, normalizeCustomFeedUrl, parseCustomResellerFeed } from "./custom-reseller";

describe("custom reseller JSON feed", () => {
  test("maps the SMF SHOP base URL to its documented product catalogue", () => {
    expect(normalizeCustomFeedUrl("https://shop.smfollows.com/api/v1")).toBe("https://shop.smfollows.com/api/v1/products");
    expect(normalizeCustomFeedUrl("https://shop.smfollows.com/api/v1/")).toBe("https://shop.smfollows.com/api/v1/products");
    expect(normalizeCustomFeedUrl("https://example.com/api/v1")).toBe("https://example.com/api/v1");
  });

  test("uses SMF SHOP API wholesale pricing instead of the retail price and imports real stock", () => {
    const result = parseCustomResellerFeed([{
      id: 13, sku: "gemini-ai", name: "Gemini AI Plus 12M", api_price: 4.5,
      price: 5, default_price: 6, stock: 18, description: "12-month subscription", category: "AI Tools",
    }]);
    expect(result.products[0]).toMatchObject({
      id: "custom:13", wholesale_price: 4.5, stock: 18, currency: "USD", description: "12-month subscription",
    });
  });

  test("imports complete product details from a nested products response", () => {
    const result = parseCustomResellerFeed({ data: { products: [{
      product_id: "gemini-1", product_name: "Gemini AI Pro — 1 Month", cost: "$4.50", currency: "USD",
      available_stock: "12", details: "Private AI access", instructions: "Activate from the delivered link.",
      image: "https://cdn.example.com/gemini.png", features: ["Fast answers", "Private account"],
      duration: "1 Month", warranty: "7 days", region: "Global",
    }] } });
    expect(result.skipped).toBe(0);
    expect(result.products[0]).toMatchObject({
      id: "custom:gemini-1", name: "Gemini AI Pro — 1 Month", wholesale_price: 4.5, currency: "USD",
      stock: 12, description: "Private AI access", delivery_instruction: "Activate from the delivered link.",
      image_url: "https://cdn.example.com/gemini.png", features: ["Fast answers", "Private account"],
      duration_label: "1 Month", warranty_label: "7 days",
      extra_sections: [{ title: "Supplier details", text: "region: Global" }],
    });
  });

  test("accepts a root array and preserves an INR wholesale price", () => {
    const result = parseCustomResellerFeed([{ sku: "ott-12", title: "OTT Premium", price: "₹1,250", currency_code: "INR", in_stock: false }]);
    expect(result.products[0]).toMatchObject({ id: "custom:ott-12", wholesale_price: 1250, currency: "INR", stock: 0 });
  });

  test("deduplicates supplier ids and reports rows missing an id or name", () => {
    const result = parseCustomResellerFeed({ items: [
      { id: "a", name: "Product A" }, { id: "a", name: "Duplicate" }, { name: "Missing ID" }, { id: "b" },
    ] });
    expect(result.products.map((product) => product.id)).toEqual(["custom:a"]);
    expect(result.skipped).toBe(3);
  });

  test("does not import HTML image addresses or private feed URLs", () => {
    const result = parseCustomResellerFeed([{ id: "img", name: "Image", image_url: "http://example.com/a.png" }]);
    expect(result.products[0]?.image_url).toBeUndefined();
    expect(() => normalizeCustomFeedUrl("http://example.com/products")).toThrow("HTTPS");
    expect(() => normalizeCustomFeedUrl("https://localhost/products")).toThrow("public");
    expect(() => normalizeCustomFeedUrl("https://user:pass@example.com/products")).toThrow("Remove");
  });

  test("sets only the initial INR and USD prices using the configured exchange rate", () => {
    expect(initialCustomPrices(1250, "INR", 100)).toEqual({ usd: 12.5, inr: 1250 });
    expect(initialCustomPrices(4.5, "USD", 100)).toEqual({ usd: 4.5, inr: 450 });
  });

  test("shows feed URLs without query values", () => {
    expect(customFeedDisplayUrl("https://example.com/products.json?token=private")).toBe("https://example.com/products.json");
  });

  test("explains unsupported responses instead of importing an empty catalogue", () => {
    expect(() => parseCustomResellerFeed({ ok: true, message: "Nothing here" })).toThrow("No product list");
    expect(() => parseCustomResellerFeed([{ price: 10 }])).toThrow("No product list");
  });
});

 test("an API key in a URL is rejected so it cannot appear on the dashboard", () => {
  expect(() => normalizeCustomFeedUrl("https://example.com/products?api_key=test-only-key")).toThrow("separate key field");
 });

 test("a feed that prices in unit_price or cents is read, so a product is never imported at zero", () => {
  const result = parseCustomResellerFeed({ products: [
    { id: "a", name: "Spotify Premium 3M", unit_price: "1.30", unit_price_cents: 130, stock: 9 },
    { id: "b", name: "Coursera Premium 12 Months", unit_price_cents: 325 },
    { id: "c", name: "No price given" },
  ] }, "api5:");
  expect(result.products.map((p) => p.wholesale_price)).toEqual([1.3, 3.25, 0]);
  expect(result.products[0].extra_sections).toBeUndefined();
 });
