import { expect, it } from "bun:test";
import { parsePendingCart } from "./cart-checkout-retry";
it("preserves the same submitted cart and retry identity across close/reload", () => {
  const pending = { items: [{ id: "00000000-0000-4000-8000-000000000001", quantity: 2 }],
    paymentMethodId: "00000000-0000-4000-8000-000000000002", checkoutKey: "00000000-0000-4000-8000-000000000003", couponCode: "FOXYWINTER10" };
  expect(parsePendingCart(JSON.stringify(pending))).toEqual(pending);
  expect(parsePendingCart("broken")).toBeNull();
  expect(parsePendingCart(JSON.stringify({ ...pending, checkoutKey: "new" }))).toBeNull();
});