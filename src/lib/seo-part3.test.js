import { describe, expect, test } from "bun:test";
import { categoryFacts, shopHead } from "./shop-seo";
import { jsonLdScript, productJsonLd } from "./product-seo";
import { sitemapPaths, sitemapXml } from "./sitemap";

const data = (over = {}) => ({ page: 1, total: 30, facts: null, ...over });

describe("Shop search-result text", () => {
  test("category titles follow the owner's wording and carry the page number", () => {
    expect(shopHead({ search: { category: "ai" }, data: data() }).title).toBe("AI Tools & Assistant Subscriptions | FOXY AI HUB");
    expect(shopHead({ search: { category: "build" }, data: data() }).title).toBe("Developer Tools & Coding Subscriptions | FOXY AI HUB");
    expect(shopHead({ search: { category: "entertainment" }, data: data() }).title).toBe("OTT & Streaming Subscriptions | FOXY AI HUB");
    const p2 = shopHead({ search: { category: "ai", page: 2 }, data: data({ page: 2 }) });
    expect(p2.title).toBe("AI Tools & Assistant Subscriptions – Page 2 | FOXY AI HUB");
    expect(p2.canonicalPath).toBe("/shop?category=ai&page=2");
  });
  test("a brand is named only when a listed product carries it", () => {
    const facts = categoryFacts("build", ["Lovable Pro 30 Days + 40 Credits", "Lovable Unlimited Extension", "Bolt Pro – Yearly Plan"]);
    expect(facts.brands).toEqual(["Lovable", "Bolt"]);
    expect(facts.kinds).toEqual(["extensions", "credit packs"]);
    const head = shopHead({ search: { category: "build" }, data: data({ facts }) });
    expect(head.description).toContain("Lovable and Bolt listings");
    expect(head.description).not.toContain("Cursor");
    expect(shopHead({ search: { category: "build" }, data: data({ facts: categoryFacts("build", ["Framer Pro 1 Year"]) }) }).description).not.toMatch(/Lovable|ChatGPT|Prime Video/);
  });
  test("descriptions stay within search-result length", () => {
    const facts = { brands: ["Windows", "Microsoft Office 365", "Notion", "Autodesk", "iLovePDF"], kinds: ["redeem links", "licence keys", "ready accounts"] };
    expect(shopHead({ search: { category: "office", page: 2 }, data: data({ page: 2, facts }) }).description.length).toBeLessThanOrEqual(160);
  });
  test("searches, sorting, personal views and empty or unknown categories are noindex without a canonical", () => {
    for (const search of [{ q: "chatgpt" }, { sort: "low" }, { product: "x" }, { cart: true }, { view: "orders" }, { buy: true }, { category: "nope" }]) {
      const head = shopHead({ search, data: data() });
      expect(head.index).toBe(false);
      expect(head.canonicalPath).toBeNull();
      expect(head.title + head.description).not.toContain("chatgpt nope");
    }
    expect(shopHead({ search: { category: "ai" }, data: data({ total: 0 }) }).index).toBe(false);
    expect(shopHead({ search: {}, data: undefined }).index).toBe(false);
    expect(shopHead({ search: { q: "secret words" }, data: data() }).title).not.toContain("secret");
  });
  test("the broad catalogue stays indexable with its own page URLs", () => {
    expect(shopHead({ search: {}, data: data() })).toMatchObject({ index: true, canonicalPath: "/shop" });
    expect(shopHead({ search: { page: 3 }, data: data({ page: 3 }) }).canonicalPath).toBe("/shop?page=3");
  });
});

describe("Product structured data", () => {
  const base = { site: "https://foxyaihub.com", storeName: "Foxy AI Hub", id: "11111111-1111-4111-8111-111111111111", name: "Lovable Pro — 30 Days", description: "Pro plan", image: "https://cdn.example.com/a.png", duration: "30 days", category: { id: "build", label: "Build & Code" }, rating: null };
  test("never contains an offer, price, review or invented rating", () => {
    const text = JSON.stringify(productJsonLd(base));
    expect(text).not.toMatch(/offers|price|priceCurrency|USD|review"|aggregateRating|warranty/i);
    expect(JSON.stringify(productJsonLd({ ...base, rating: { average: null, count: 0 } }))).not.toContain("aggregateRating");
  });
  test("real ratings, breadcrumb and safe images only", () => {
    const [product, crumbs] = productJsonLd({ ...base, rating: { average: 4.66, count: 3 } });
    expect(product.aggregateRating).toMatchObject({ ratingValue: 4.7, ratingCount: 3 });
    expect(crumbs.itemListElement.map((i) => i.item)).toEqual(["https://foxyaihub.com/shop", "https://foxyaihub.com/shop?category=build", `https://foxyaihub.com/product/${base.id}`]);
    expect(productJsonLd({ ...base, image: "http://x/a.png" })[0].image).toBeUndefined();
    expect(productJsonLd({ ...base, image: "/api/public/media/products/a.png" })[0].image).toBe("https://foxyaihub.com/api/public/media/products/a.png");
    expect(jsonLdScript(productJsonLd({ ...base, name: "</script><b>" }))).not.toContain("</script>");
  });
});

describe("Sitemap", () => {
  test("lists public pages, populated categories and each product once", () => {
    const id = "11111111-1111-4111-8111-111111111111";
    const paths = sitemapPaths({ productIds: [id, id.toUpperCase(), "not-an-id"], categories: [{ id: "ai", count: 3 }, { id: "office", count: 0 }, { id: "invalid", count: 1 }] });
    expect(paths).toContain("/shop?category=ai");
    expect(paths).not.toContain("/shop?category=office");
    expect(paths).not.toContain("/shop?category=invalid");
    expect(paths.filter((p) => p.startsWith("/product/"))).toEqual([`/product/${id}`]);
    expect(paths.join(" ")).not.toMatch(/admin|account|login|api|hub|cart|page=/);
  });
  test("absolute https URLs, escaped XML and never an empty success", () => {
    const xml = sitemapXml("https://foxyaihub.com", ["/", "/shop?category=ai&page=2"]);
    expect(xml).toContain("<loc>https://foxyaihub.com/shop?category=ai&amp;page=2</loc>");
    expect(xml).not.toContain("lastmod");
    expect(() => sitemapXml("https://foxyaihub.com", [])).toThrow();
    expect(() => sitemapXml("http://localhost:8080", ["/"])).toThrow();
  });
  test("never silently truncates a growing catalogue", () => {
    const productIds = Array.from({ length: 50_001 }, (_, i) => `${i.toString(16).padStart(8, "0")}-1111-4111-8111-111111111111`);
    expect(() => sitemapPaths({ productIds, categories: [] })).toThrow("sitemap_requires_index");
  });
});
