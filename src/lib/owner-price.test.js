import { describe, expect, it } from "vitest";
import { fixedPrices, ownerMarkup } from "./custom-reseller";

describe("owner's typed price on a reseller product", () => {
  it("keeps the typed USD and INR prices at the same cost", () => {
    const m = ownerMarkup(40, "USDT", 59, 5999, 100);
    expect(m).toMatchObject({ usd: 19, inr: 1999 });
    expect(fixedPrices(40, "USDT", m.usd, 100, m.inr)).toEqual({ usd: 59, inr: 5999 });
  });
  it("moves both prices by the same amount when the reseller cost changes", () => {
    expect(fixedPrices(42, "USDT", 19, 100, 1999)).toEqual({ usd: 61, inr: 6199 });
  });
  it("lets INR follow the USD price when no INR price was typed", () => {
    const m = ownerMarkup(40, "USDT", 59, null, 100);
    expect(fixedPrices(40, "USDT", m.usd, 100, m.inr)).toEqual({ usd: 59, inr: 5900 });
  });
  it("reports a price below the reseller cost as a negative difference", () => {
    expect(ownerMarkup(40, "USDT", 35, null, 100).usd).toBe(-5);
  });
});
