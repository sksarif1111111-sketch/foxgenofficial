import { expect, test } from "bun:test";
import { upiPayLink, qrPng, qrSvgDataUrl } from "./upi-qr";
import { paymentDisplayName, paymentReferenceLabel } from "./payment-display";
import { quantityChoices } from "./telegram-marketplace.policy";

test("UPI scanner carries the store UPI ID and the exact order amount", () => {
  const link = upiPayLink({ upiId: "foxyaihub.com@ybl", name: "Mirza Muzaffar Hosen", amount: 1499, note: "FX-1234" });
  expect(link).toBe("upi://pay?pa=foxyaihub.com@ybl&pn=Mirza%20Muzaffar%20Hosen&am=1499.00&cu=INR&tn=FX-1234");
  const png = qrPng(link);
  expect([...png.slice(0, 4)]).toEqual([137, 80, 78, 71]);
  expect(qrSvgDataUrl(link).startsWith("data:image/svg+xml,")).toBe(true);
});

test("buyers are asked for a UTR / reference number or an Order ID, never a transaction ID", () => {
  expect(paymentReferenceLabel({ provider: "upi" })).toBe("UTR number / Reference number");
  expect(paymentReferenceLabel({ provider: "binance_id" })).toBe("Order ID");
  expect(paymentReferenceLabel({ provider: "usdt_bep20" })).toBe("Order ID");
  expect(paymentDisplayName({ provider: "upi", name: "PhonePe" })).toBe("UPI");
});

test("quick quantity picks are 1× to 5× and 10× within stock", () => {
  expect(quantityChoices(18)).toEqual([1, 2, 3, 4, 5, 10]);
  expect(quantityChoices(3)).toEqual([1, 2, 3]);
});
