import { expect, test } from "bun:test";
import { apiHost, orderSourceLabel, supplierLabel, toCsv } from "./product-source";
test("supplier label names the API and its host, never the path or key", () => {
  expect(supplierLabel("DIGIHUP", apiHost("https://api.example.com/v1/products?key=secret"))).toBe("DIGIHUP · api.example.com");
  expect(supplierLabel(null, "")).toBe("Store managed");
});
test("order sources are shown per channel", () => {
  expect(orderSourceLabel({ website: 3, telegram: 5 })).toBe("Website 3 · Telegram bot 5");
  expect(orderSourceLabel({ website: 0, telegram: 0 })).toBe("No orders yet");
});
test("downloads quote cells and defuse spreadsheet formulas", () => {
  const out = toCsv(["Name", "Qty"], [['=HYPERLINK("x")', 2], ['Say "hi", ok', -1]]);
  expect(out).toBe('\uFEFF"Name","Qty"\r\n"\'=HYPERLINK(""x"")","2"\r\n"Say ""hi"", ok","-1"\r\n');
});
