import { describe, expect, it, mock } from "bun:test";
let fixture = [];
let failure = false;
let reads = [];
mock.module("@/lib/hub.server", () => ({ db: { from: () => {
  let start = 0;
  const q = {
    select: () => q, eq: () => q, neq: () => q, order: () => q,
    range: (offset) => { start = offset; reads.push(start); return q; },
    then: (resolve) => Promise.resolve({ data: failure ? null : fixture.slice(start, start + 2), count: fixture.length, error: failure ? { message: "simulated outage" } : null }).then(resolve),
  };
  return q;
} }, getSettings: async () => ({}), logActivity: async () => {}, tg: async () => {} }));
const { shopProductRows, toProductCard } = await import("./shop.server");
const row = (id, extra = {}) => ({ id, name: `Plan ${id}`, price_usdt: 5, availability: "in_stock", stock_mode: "manual", ...extra });
describe("website catalogue reads", () => {
  it("reads beyond a short database cap until all matching rows arrive", async () => {
    reads = []; failure = false; fixture = Array.from({ length: 5 }, (_, i) => row(String(i)));
    const rows = await shopProductRows("website");
    expect(rows.map((p) => p.id)).toEqual(["0", "1", "2", "3", "4"]);
    expect(reads).toEqual([0, 2, 4]);
  });
  it("keeps unavailable products but omits removed suppliers and unpriced listings", async () => {
    failure = false; fixture = [row("ok"), row("removed", { supplier_removed: true }), row("no-price", { price_usdt: 0 }), row("sold", { availability: "out_of_stock" })];
    const rows = await shopProductRows("website");
    expect(rows.map((p) => p.id)).toEqual(["ok", "sold"]);
    expect(rows[1].purchasable).toBe(false);
  });
  it("throws on a temporary failure but returns a confirmed empty inventory", async () => {
    failure = true;
    await expect(shopProductRows("website")).rejects.toThrow("catalogue_unavailable");
    failure = false; fixture = [];
    expect(await shopProductRows("website")).toEqual([]);
  });
  it("serialises only card facts, not descriptions, private nested fields or payments", async () => {
    failure = false; fixture = [row("card", { private_delivery_notes: "PRIVATE_FIXTURE", description: "PRIVATE_FIXTURE", extra_sections: [{ title: "Supplier details", text: "PRIVATE_FIXTURE" }] })];
    const [p] = await shopProductRows("website");
    const card = toProductCard(p);
    expect(JSON.stringify(card)).not.toContain("PRIVATE_FIXTURE");
    expect(Object.keys(card).sort()).toEqual(["id", "name", "image_url", "logo_url", "price_usdt", "price_inr", "availability", "purchasable", "max_units", "min_units", "emoji", "duration_label", "featured", "stock_label"].sort());
  });
});
