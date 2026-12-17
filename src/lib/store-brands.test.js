import { describe, expect, it } from "bun:test";
import { brandOf, brandById, brandGroups, matchesSearch, OTHER_BRAND } from "./store-brands";
import { backAction, cleanOrigin, listOrigin, withOrigin } from "./telegram-back";

describe("bot brand groups", () => {
  it("sorts products under their brand from the name", () => {
    expect(brandOf("Gemini Plus 12 Months").id).toBe("gemini");
    expect(brandOf("Google AI / Gemini AI Pro + 5 TB 1 Year").id).toBe("gemini");
    expect(brandOf("Lovable Pro 1 Month - 100 Credits").id).toBe("lovable");
    expect(brandOf("YouTube Premium 3-month Ready Account").id).toBe("youtube");
    expect(brandOf("Spotify Premium 3M").id).toBe("spotify");
    expect(brandOf("NordVPN Account – 3M (2MW)").id).toBe("vpn");
    expect(brandOf("Mystery Tool").id).toBe(OTHER_BRAND.id);
  });
  it("lists only brands that have products, biggest first and More software last", () => {
    const groups = brandGroups(["Gemini A", "Gemini B", "Mystery", "Mystery 2", "Mystery 3", "Spotify 3M"]);
    expect(groups.map((g) => g.id)).toEqual(["gemini", "spotify", "other"]);
    expect(groups[0]?.count).toBe(2);
  });
  it("keeps every brand id short enough for Telegram button data", () => {
    for (const name of ["Magic Patterns Starter 1 Year", "Higgsfield Pro", "Apple Music 5M"]) {
      const id = brandOf(name).id;
      expect(id.length).toBeLessThanOrEqual(10);
      expect(brandById(id)?.id).toBe(id);
    }
  });
  it("search finds a product by its brand as well as its name", () => {
    expect(matchesSearch("Gemini Plus 12 Months", "google")).toBe(true);
    expect(matchesSearch("Gemini Plus 12 Months", "plus 12")).toBe(true);
    expect(matchesSearch("Surfshark 2 months | 1 Device", "vpn")).toBe(true);
    expect(matchesSearch("Spotify Premium 3M", "google")).toBe(false);
  });
});

describe("bot Back returns to the list a product was opened from", () => {
  it("remembers the shop page and the brand page", () => {
    expect(backAction(listOrigin({ page: 3 }))).toBe("shop:3");
    expect(backAction(listOrigin({ brand: "gemini", page: 2 }))).toBe("brand:gemini:2");
  });
  it("falls back to the shop for a missing or malformed origin", () => {
    expect(backAction(undefined)).toBe("shop");
    expect(backAction("x; drop")).toBe("shop");
    expect(cleanOrigin("b<script>.1")).toBe("");
  });
  it("keeps the longest button data inside Telegram's 64 bytes", () => {
    const id = "2caa2069-0000-4000-8000-000000000000";
    const origin = listOrigin({ brand: "higgsfield", page: 99 });
    for (const action of [`prod:${id}`, `buy:${id}:100`, `customqty:${id}`, `unnotify:${id}`, `couponrm:${id}:100`]) {
      expect(new TextEncoder().encode(withOrigin(action, origin)).length).toBeLessThanOrEqual(64);
    }
  });
});

it("Search Back returns to its entry page and product Back returns to search results", () => {
  for (const [origin, expected] of [["c", "categories"], ["s3", "shop:3"], ["bgemini.2", "brand:gemini:2"]]) {
    expect(backAction(cleanOrigin(origin))).toBe(expected);
    expect(withOrigin("search", origin)).toBe(`search:${origin}`);
  }
  expect(backAction(cleanOrigin("q"))).toBe("searched");
});
