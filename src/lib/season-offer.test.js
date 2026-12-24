import { expect, test } from "bun:test";
import { liveSeasonOffer, seasonPosterPath } from "./season-offer";

const now = new Date("2026-12-16T00:00:00Z");
const winter = { code: "FOXYWINTER10", aliases: [], discount_type: "percent", value: 10, active: true, starts_at: null, ends_at: "2026-12-31T18:29:59Z", product_ids: [], channels: ["website", "telegram"] };

test("the Winter Offer poster shows coupon FOXYWINTER10 at 10% off every product until 31 December", () => {
  expect(liveSeasonOffer([winter], "Winter Offer", "foxywinter10", now)).toEqual({ name: "Winter Offer", code: "FOXYWINTER10", percent: 10, endsAt: "2026-12-31T18:29:59Z", allProducts: true });
});

test("extended 10% offer runs from 25 December through the end of 10 January IST", () => {
  const extended = { ...winter, starts_at: "2026-12-25T00:00:00+05:30", ends_at: "2027-01-11T00:00:00+05:30" };
  const at = time => liveSeasonOffer([extended], "Winter Offer", "FOXYWINTER10", new Date(time));
  expect(at("2026-12-24T23:59:59+05:30")).toBeNull();
  expect(at("2026-12-25T00:00:00+05:30").percent).toBe(10);
  expect(at("2027-01-10T23:59:59+05:30").percent).toBe(10);
  expect(at("2027-01-11T00:00:00+05:30")).toBeNull();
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

test("a product banner is only labelled with the winter offer when the coupon covers every product", () => {
  const { seasonBannerBadge } = require("./season-offer");
  const badges = ["Hot winter offer", "Festive savings"];
  expect(seasonBannerBadge({ allProducts: true }, 0, badges)).toBe("Hot winter offer");
  expect(seasonBannerBadge({ allProducts: true }, 3, badges)).toBe("Festive savings");
  expect(seasonBannerBadge({ allProducts: false }, 0, badges)).toBeNull();
  expect(seasonBannerBadge(null, 0, badges)).toBeNull();
});

test("the countdown only exists while the offer has a real end date in the future", () => {
  const { seasonTimeLeft } = require("./season-offer");
  const at = Date.parse("2026-12-31T18:00:00Z");
  expect(seasonTimeLeft("2026-12-31T18:29:59Z", at)).toBe(1799000);
  expect(seasonTimeLeft("2026-12-31T18:29:59Z", Date.parse("2026-12-31T18:30:00Z"))).toBeNull();
  expect(seasonTimeLeft(null, at)).toBeNull();
});

test("The Big Winter Sale headline reads 10% to 20% off, and falls back to the live coupon without a range", () => {
  const { seasonSavingsLabel } = require("./season-offer");
  expect(seasonSavingsLabel(10, { from: 10, to: 20 })).toBe("10% to 20% off");
  expect(seasonSavingsLabel(10, null)).toBe("10% off");
  expect(seasonSavingsLabel(15, { from: 20, to: 10 })).toBe("15% off");
});

test("Christmas artwork shows only for its own campaign, inside its dates and never past the coupon's end", () => {
  const { seasonCreativeLive } = require("./season-offer");
  const creative = { campaign: "Winter Offer", showFrom: "2026-12-24T00:00:00+05:30", showUntil: "2027-01-01T00:00:00+05:30" };
  const offer = { name: "Winter Offer", endsAt: "2026-12-31T18:29:59Z" };
  const christmasDay = Date.parse("2026-12-25T06:00:00Z");
  expect(seasonCreativeLive(offer, creative, christmasDay)).toBe(true);
  expect(seasonCreativeLive(null, creative, christmasDay)).toBe(false);
  expect(seasonCreativeLive({ ...offer, name: "Spring Offer" }, creative, christmasDay)).toBe(false);
  expect(seasonCreativeLive(offer, creative, Date.parse("2026-12-20T06:00:00Z"))).toBe(false);
  expect(seasonCreativeLive(offer, creative, Date.parse("2026-12-31T18:29:59Z"))).toBe(false);
  expect(seasonCreativeLive({ ...offer, endsAt: "2026-12-26T00:00:00Z" }, creative, Date.parse("2026-12-27T00:00:00Z"))).toBe(false);
  expect(seasonCreativeLive({ ...offer, endsAt: null }, creative, Date.parse("2027-01-02T00:00:00Z"))).toBe(false);
});

test("a live coupon or product deals never shows a global no-promotions message", () => {
  const { promotionEmptyState } = require("./season-offer");
  expect(promotionEmptyState({ coupon: true, deals: 0, pending: false, error: false })).toBe("additional");
  expect(promotionEmptyState({ coupon: true, deals: 2, pending: false, error: false })).toBe("additional");
  expect(promotionEmptyState({ coupon: false, deals: 2, pending: false, error: false })).toBe("additional");
  expect(promotionEmptyState({ coupon: false, deals: 0, pending: false, error: false })).toBe("empty");
});
test("pending or failed checks are not confirmed empty promotions", () => {
  const { promotionEmptyState } = require("./season-offer");
  expect(promotionEmptyState({ coupon: false, deals: 0, pending: true, error: false })).toBe("unconfirmed");
  expect(promotionEmptyState({ coupon: false, deals: 0, pending: false, error: true })).toBe("unconfirmed");
  expect(promotionEmptyState({ coupon: false, deals: null, pending: false, error: false })).toBe("unconfirmed");
  expect(promotionEmptyState({ coupon: true, deals: null, pending: false, error: true })).toBe("additional");
});
