import { describe, expect, it } from "bun:test";
import { cartItems, consumeCartLine, parseCart, removeCartLine, setCartUnits, subscribeCart, validUnits } from "./store-cart";
import { MAX_ORDER_UNITS } from "./telegram-marketplace.policy";

const id = "00000000-0000-4000-8000-000000000001";
const other = "00000000-0000-4000-8000-000000000002";
const product = { id, min_units: 2, max_units: 7 };

describe("store cart", () => {
  it("accepts whole quantities within the current product and order limits", () => {
    for (const n of [1, 0, -1, 2.5, 8, Infinity, NaN, "5"]) expect(validUnits(n, product)).toBe(false);
    for (const n of [2, 3, 7]) expect(validUnits(n, product)).toBe(true);
    expect(validUnits(MAX_ORDER_UNITS + 1, { ...product, max_units: 500 })).toBe(false);
    expect(validUnits(2, { ...product, max_units: 0 })).toBe(false);
  });

  it("discards malformed storage, unknown fields, duplicates and invalid quantities", () => {
    expect(parseCart("broken")).toEqual([]);
    expect(parseCart(null)).toEqual([]);
    expect(parseCart("{}")).toEqual([]);
    expect(parseCart(JSON.stringify([null, { id: "invalid", quantity: 1 },
      { id, quantity: 1 }, { id, quantity: 4, price: 0 }, { id: other, quantity: -3 },
    ]))).toEqual([{ id, quantity: 4 }]);
  });

  it("changes a single line and keeps items that were not ordered, including below-minimum balances", () => {
    const original = globalThis.window;
    const writes = [];
    globalThis.window = { sessionStorage: { getItem: () => null, setItem: (_, text) => writes.push(text) } };
    const changes = [];
    const unsubscribe = subscribeCart(() => changes.push(cartItems().length));
    try {
      setCartUnits(product, 4);
      setCartUnits({ ...product, id: other }, 3);
      setCartUnits(product, 5);
      setCartUnits(product, 8);
      consumeCartLine(id, 4);
      expect(cartItems()).toEqual([{ id, quantity: 1 }, { id: other, quantity: 3 }]);
      expect(validUnits(cartItems()[0].quantity, product)).toBe(false);
      consumeCartLine(other, 3);
      expect(parseCart(writes.at(-1))).toEqual([{ id, quantity: 1 }]);
      removeCartLine(id);
      expect(changes).toEqual([1, 2, 2, 2, 1, 0]);
    } finally {
      unsubscribe();
      if (original === undefined) delete globalThis.window;
      else globalThis.window = original;
    }
  });
});
