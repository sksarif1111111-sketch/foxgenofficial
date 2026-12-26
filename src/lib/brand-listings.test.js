import { describe, expect, test } from "bun:test";
import { comparisonBrands } from "./brand-listings";
import { listProducts, listingPage } from "./shop-listing";
import { listingHeading, shopHead } from "./shop-seo";
import { productSearchText } from "./product-seo";
import { sitemapPaths } from "./sitemap";

const rows = ["ChatGPT Plus", "Chat GPT Go", "Gemini Pro", " GEMINI   PRO ", "Codex", "Google Drive", "Lovable Pro"].map((name, i) => ({
  name, price_usdt: i + 1, purchasable: i !== 1,
}));
const brands = comparisonBrands(rows);
const data = { page: 1, total: 2, brands, facts: null };

describe("Product discovery", () => {
  test("groups distinct listed products without conflating a company's other services", () => {
    expect(brands).toEqual([{ id: "chatgpt", label: "ChatGPT" }]);
    expect(listProducts(rows, { brand: "chatgpt" })).toEqual(rows.slice(0, 2));
    expect(listProducts(rows, { brand: "unknown" })).toEqual([]);
    expect(listProducts(rows, { brand: "chatgpt", q: "go" })).toEqual([rows[1]]);
  });

  test("brand filters keep the new local currency sort order", () => {
    const products = [{ ...rows[0], price_inr: 500 }, { ...rows[1], price_inr: 300 }, rows[2]];
    const sorted = (currency) => listProducts(products, { brand: "chatgpt", currency, sort: "low" }).map((item) => item.name);
    expect(sorted("INR")).toEqual(["Chat GPT Go", "ChatGPT Plus"]);
    expect(sorted("USD")).toEqual(["ChatGPT Plus", "Chat GPT Go"]);
  });

  test("category headings and brand titles correspond to the list", () => {
    expect(listingHeading({ category: "build" })).toBe("Developer Tools & Coding Subscriptions");
    expect(listingHeading({ category: "ai" })).toBe("AI Tools & Assistant Subscriptions");
    expect(listingHeading({ brand: "chatgpt" })).toBe("ChatGPT plans and subscriptions");
    expect(listingHeading({ q: "private query" })).toBe("Search results");
    expect(listingHeading({ category: "constructor" })).toBe("All products");
  });

  test("pagination, canonical URLs and sitemap agree", () => {
    const products = Array.from({ length: 26 }, (_, i) => ({ ...rows[0], name: `ChatGPT plan ${i}` }));
    const slice = listingPage(listProducts([...products, ...rows.slice(2)], { brand: "chatgpt" }), 2);
    expect(slice.items).toEqual(products.slice(24));
    const head = shopHead({ search: { brand: "chatgpt", page: 2 }, data: { ...data, page: 2, total: slice.total } });
    expect(head.canonicalPath).toBe("/shop?brand=chatgpt&page=2");
    expect(head.title).toContain("Page 2");
    const paths = sitemapPaths({ categories: [], productIds: [], brands: [...brands, ...brands, { id: "invalid" }] });
    expect(paths.filter((path) => path.includes("brand="))).toEqual(["/shop?brand=chatgpt"]);
  });

  test("no indexing of empty, individual, private or mixed views", () => {
    for (const extra of [{ q: "go" }, { cart: true }, { buy: true }, { view: "orders" }, { product: "one" }, { sort: "low" }, { category: "ai" }, { brand: "gemini" }, { brand: "unknown" }]) {
      expect(shopHead({ search: { brand: "chatgpt", ...extra }, data })).toMatchObject({ index: false, canonicalPath: null });
    }
    expect(shopHead({ search: { brand: "chatgpt" }, data: { ...data, total: 0 } }).index).toBe(false);
  });

  test("token links never opt in to indexing or copy tokens into metadata", () => {
    for (const t of ["private-value", "", 123]) {
      for (const view of [{}, { category: "ai" }, { brand: "chatgpt" }]) {
        const head = shopHead({ search: { ...view, t }, data });
        expect(head).toMatchObject({ index: false, canonicalPath: null });
        expect(JSON.stringify(head)).not.toContain("private-value");
      }
    }
  });

  test("product snippets use public listing details and do not repeat a duration", () => {
    const input = { name: "Example Pro", storeName: "Foxy AI Hub", duration: "1 month", description: "For existing users" };
    expect(productSearchText(input).title).toBe("Example Pro · 1 month — Foxy AI Hub");
    expect(productSearchText(input).description).toContain("Example Pro · 1 month. For existing users");
    expect(productSearchText({ ...input, name: "Example Pro 1M" }).title).toBe("Example Pro 1M — Foxy AI Hub");
    expect(productSearchText({ ...input, description: null }).description).not.toMatch(/verified|guaranteed|instant/i);
  });
});
