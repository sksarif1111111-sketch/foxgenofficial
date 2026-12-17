import { expect, test } from "bun:test";
import { announcementAudience, announcementText, campaignCanRun, isBroadcastQuietHours, nextBroadcastRun, userCanReceivePromotion } from "./broadcast-policy";

test("private promotions stop at 22:00 and resume at 09:00 IST", () => {
  expect(isBroadcastQuietHours(new Date("2026-11-30T16:29:59Z"))).toBe(false);
  expect(isBroadcastQuietHours(new Date("2026-11-30T16:30:00Z"))).toBe(true);
  expect(isBroadcastQuietHours(new Date("2026-12-01T03:29:59Z"))).toBe(true);
  expect(isBroadcastQuietHours(new Date("2026-12-01T03:30:00Z"))).toBe(false);
});

test("a user can receive at most two promotions per Kolkata day", () => {
  const now = new Date("2026-11-30T10:00:00Z");
  expect(userCanReceivePromotion({ sentToday: 1, now })).toBe(true);
  expect(userCanReceivePromotion({ sentToday: 2, now })).toBe(false);
});

test("two private promotions cannot arrive less than 30 minutes apart", () => {
  const now = new Date("2026-11-30T10:00:00Z");
  expect(userCanReceivePromotion({ sentToday: 1, lastSentAt: "2026-11-30T09:31:00Z", now })).toBe(false);
  expect(userCanReceivePromotion({ sentToday: 1, lastSentAt: "2026-11-30T09:30:00Z", now })).toBe(true);
});

test("old opt-outs receive promotions but blocked users do not", () => {
  const now = new Date("2026-11-30T10:00:00Z");
  expect(userCanReceivePromotion({ sentToday: 0, promoOptOut: true, now })).toBe(true);
  expect(userCanReceivePromotion({ sentToday: 0, blockedAt: "2026-11-30T09:00:00Z", now })).toBe(false);
});

test("campaign master switch and 30 minute gap are enforced", () => {
  const now = new Date("2026-11-30T10:00:00Z");
  expect(campaignCanRun({ masterEnabled: false, now })).toBe(false);
  expect(campaignCanRun({ masterEnabled: true, lastRunAt: "2026-11-30T09:31:00Z", now })).toBe(false);
  expect(campaignCanRun({ masterEnabled: true, lastRunAt: "2026-11-30T09:30:00Z", now })).toBe(true);
});

test("one-off campaigns do not repeat", () => {
  const now = new Date("2026-11-30T10:00:00Z");
  expect(nextBroadcastRun(now, "none")).toBeNull();
  expect(nextBroadcastRun(now, "daily")?.toISOString()).toBe("2026-12-01T10:00:00.000Z");
});

test("announcements include Stop offers users but exclude blocked chats", () => {
  expect(announcementAudience([{}, { promo_opt_out: true }, { bot_blocked_at: "2026-12-01T00:00:00Z" }, { promo_opt_out: true, bot_blocked_at: "2026-12-01T00:00:00Z" }])).toEqual({ total: 4, eligible: 2, opted_out: 1, blocked: 2 });
});

test("announcement text is escaped for Telegram and refused when it no longer fits", () => {
  expect(announcementText(" Sale <today> & more ")).toBe("Sale &lt;today&gt; &amp; more");
  expect(announcementText("&".repeat(701))).toBe(null);
});
