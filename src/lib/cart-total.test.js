import { describe, expect, it } from "bun:test";
import { cartTotal } from "./cart-total";

const products = [
  { id: "a", min_units: 1, max_units: 5, purchasable: true, price_usdt: 2.26, price_inr: 226 },
  { id: "b", min_units: 1, max_units: 10, purchasable: true, price_usdt: 1.2, price_inr: null },
];
describe("one cart total", () => {
  it("combines all products and follows plus/minus quantities", () => {
    expect(cartTotal([{ id: "a", quantity: 1 }, { id: "b", quantity: 1 }], products, "INR", 100)).toBe(346);
    expect(cartTotal([{ id: "a", quantity: 2 }, { id: "b", quantity: 1 }], products, "INR", 100)).toBe(572);
    expect(cartTotal([{ id: "a", quantity: 2 }, { id: "b", quantity: 1 }], products, "USD", 100)).toBe(5.72);
  });
  it("blocks the whole checkout when any product is unavailable or exceeds stock", () => {
    expect(cartTotal([{ id: "a", quantity: 6 }, { id: "b", quantity: 1 }], products, "INR", 100)).toBeNull();
    expect(cartTotal([{ id: "missing", quantity: 1 }], products, "USD", 100)).toBeNull();
    expect(cartTotal([{ id: "a", quantity: 1 }], [{ ...products[0], purchasable: false }], "USD", 100)).toBeNull();
    expect(cartTotal([], products, "USD", 100)).toBeNull();
  });
});