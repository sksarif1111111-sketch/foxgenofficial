import { expect, test } from "bun:test";
import { liveSeasonOffer, seasonPosterPath } from "./season-offer";

const now = new Date("2026-12-16T00:00:00Z");
const winter = { code: "FOXYWINTER10", aliases: [], discount_type: "percent", value: 10, active: true, starts_at: null, ends_at: "2026-12-31T18:29:59Z", product_ids: [], channels: ["website", "telegram"] };

test("the Winter Offer poster shows coupon FOXYWINTER10 at 10% off every product until 31 December", () => {
  expect(liveSeasonOffer([winter], "Winter Offer", "foxywinter10", now)).toEqual({ name: "Winter Offer", code: "FOXYWINTER10", percent: 10, endsAt: "2026-12-31T18:29:59Z", allProducts: true });
});

test("the poster never advertises a coupon that checkout would refuse", () => {
  expect(liveSeasonOffer([winter], "Winter Offer", "FOXYWINTER10", new Date("2026-12-31T18:30:00Z"))).toBeNull();
  expect(liveSeasonOffer([{ ...winter, active: false }], "Winter Offer", "FOXYWINTER10", now)).toBeNull();
  expect(liveSeasonOffer([{ ...winter, starts_at: "2026-12-20T00:00:00Z" }], "Winter Offer", "FOXYWINTER10", now)).toBeNull();
  expect(liveSeasonOffer([{ ...winter, channels: ["telegram"] }], "Winter Offer", "FOXYWINTER10", now)).toBeNull();
  expect(liveSeasonOffer([{ ...winter, code: "OTHER" }], "Winter Offer", "FOXYWINTER10", now)).toBeNull();
});

test("the poster stays off Admin and sign-in pages", () => {
  expect(seasonPosterPath("/")).toBe(true);
  expect(seasonPosterPath("/shop")).toBe(true);
  expect(seasonPosterPath("/admin")).toBe(false);
  expect(seasonPosterPath("/hub-admin")).toBe(false);
  expect(seasonPosterPath("/login")).toBe(false);
});
