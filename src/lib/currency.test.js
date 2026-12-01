import { expect, test } from "bun:test";
import { productPriceParts, resolveDisplayCurrency, resolveInrRate } from "./currency";

test("manual currency preference wins over account and detected countries", () => {
  expect(resolveDisplayCurrency({ preference: "USD", accountCountry: "IN", detectedCountry: "IN" })).toBe("USD");
  expect(resolveDisplayCurrency({ preference: "INR", accountCountry: "US", detectedCountry: "US" })).toBe("INR");
});

test("visitors located in India see INR, visitors located elsewhere see USD", () => {
  expect(resolveDisplayCurrency({ detectedCountry: "IN" })).toBe("INR");
  expect(resolveDisplayCurrency({ accountCountry: "US", detectedCountry: "in" })).toBe("INR");
  expect(resolveDisplayCurrency({ accountCountry: "IN", detectedCountry: "US" })).toBe("USD");
});

test("account country is used only when the location is unknown", () => {
  expect(resolveDisplayCurrency({ accountCountry: "in" })).toBe("INR");
});

test("non-Indian and unknown guests use USD", () => {
  expect(resolveDisplayCurrency({ detectedCountry: "GB" })).toBe("USD");
  expect(resolveDisplayCurrency({})).toBe("USD");
});

test("India shows INR primary with approximate USD secondary", () => {
  expect(productPriceParts({ price_usdt: 14.99, price_inr: 1499 }, "INR")).toEqual({ primary: "₹1,499", secondary: "≈ $14.99" });
});

test("other countries show only USD primary", () => {
  expect(productPriceParts({ price_usdt: 14.99, price_inr: 1499 }, "USD")).toEqual({ primary: "$14.99", secondary: null });
});

test("INR fallback uses the configured rate and rejects invalid rates", () => {
  expect(resolveInrRate("105")).toBe(105);
  expect(resolveInrRate("0")).toBe(100);
  expect(resolveInrRate("not-a-number")).toBe(100);
  expect(productPriceParts({ price_usdt: 10, price_inr: null }, "INR", 105)).toEqual({ primary: "₹1,050", secondary: "≈ $10.00" });
});
