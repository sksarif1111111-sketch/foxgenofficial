import { test, expect } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { BinanceQr } from "../components/site/binance-qr";

test("Binance Receive QR is never shown for another recipient", () => {
  expect(renderToStaticMarkup(<BinanceQr recipient="different-uid" amount={4.5} currency="USDT" />)).toBe("");
  const html = renderToStaticMarkup(<BinanceQr recipient="1243916662" amount={4.5} currency="USDT" />);
  expect(html).toContain("Binance Pay QR for FOXY AI HUB");
  expect(html).toContain("4.50");
  expect(html).toContain("Enter the exact order amount");
});