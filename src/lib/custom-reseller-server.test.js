import { afterEach, describe, expect, test } from "bun:test";
import { fetchCustomResellerProducts } from "./custom-reseller.server";

const originalFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = originalFetch;
  delete process.env.CUSTOM_RESELLER_API_KEY;
});

describe("custom reseller server request", () => {
  test("reads SMF SHOP products with a bearer key using GET, never creating an order", async () => {
    process.env.CUSTOM_RESELLER_API_KEY = "test-server-key";
    globalThis.fetch = async (input, init) => {
      expect(input).toBe("https://shop.smfollows.com/api/v1/products");
      expect(init?.method ?? "GET").toBe("GET");
      expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer test-server-key");
      expect(init?.body).toBeUndefined();
      return new Response(JSON.stringify([{ id: 13, name: "Gemini AI Plus 12M", api_price: 4.5, stock: 18 }]));
    };
    const result = await fetchCustomResellerProducts("https://shop.smfollows.com/api/v1");
    expect(result.products[0]).toMatchObject({ id: "custom:13", wholesale_price: 4.5, stock: 18 });
  });

  test("uses the server key without cookies and parses the returned products", async () => {
    process.env.CUSTOM_RESELLER_API_KEY = "test-server-key";
    globalThis.fetch = async (_input, init) => {
      const headers = new Headers(init?.headers);
      expect(headers.get("Authorization")).toBe("Bearer test-server-key");
      expect(init?.credentials).toBe("omit");
      expect(init?.redirect).toBe("manual");
      return new Response(JSON.stringify({ products: [{ id: "p1", name: "Product One", price: 5 }] }), { status: 200 });
    };
    const result = await fetchCustomResellerProducts("https://example.com/products.json");
    expect(result.products[0]).toMatchObject({ id: "custom:p1", name: "Product One", wholesale_price: 5 });
  });

  test("a redirect is rejected rather than forwarding the key elsewhere", async () => {
    process.env.CUSTOM_RESELLER_API_KEY = "test-server-key";
    globalThis.fetch = async () => new Response(null, { status: 302 });
    await expect(fetchCustomResellerProducts("https://example.com/products.json")).rejects.toThrow("final HTTPS URL");
  });
});

test("each added reseller has a separate product namespace and only its own key", async () => {
  process.env.CUSTOM_RESELLER_API_KEY = "wrong-legacy-test-key";
  globalThis.fetch = async (_input, init) => {
    expect(new Headers(init.headers).get("Authorization")).toBe("Bearer own-test-key");
    return Response.json([{ id: "same-id", name: "Gemini Plus", api_price: 0.3 }]);
  };
  const result = await fetchCustomResellerProducts("https://example.com/products", { key: "own-test-key", prefix: "api2:" });
  expect(result.products[0].id).toBe("api2:same-id");
});
