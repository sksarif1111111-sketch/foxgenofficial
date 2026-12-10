import { expect, test } from "bun:test";
import { canReceiveBotAlert, alertButtons, alertMatchesStock, alertNotBefore, announcementMessage, netStockEvent } from "./bot-alert-policy";

test("an announcement leaves at once, even at night", () => {
  const night = new Date("2026-12-03T20:00:00Z"); // 01:30 IST
  expect(alertNotBefore("announcement", night, false).getTime()).toBe(night.getTime());
});

test("product notices wait for 09:00 IST at night unless night sending is on", () => {
  const lateEvening = new Date("2026-12-03T17:00:00Z"); // 22:30 IST
  const earlyMorning = new Date("2026-12-03T20:00:00Z"); // 01:30 IST next day
  expect(alertNotBefore("product_new", lateEvening, false).toISOString()).toBe("2026-12-04T03:30:00.000Z");
  expect(alertNotBefore("product_hot", earlyMorning, false).toISOString()).toBe("2026-12-04T03:30:00.000Z");
  expect(alertNotBefore("product_hot", earlyMorning, true).getTime()).toBe(earlyMorning.getTime());
  const day = new Date("2026-12-03T08:00:00Z"); // 13:30 IST
  expect(alertNotBefore("product_back", day, false).getTime()).toBe(day.getTime());
});

test("sellable products get Buy now, sold-out products get Notify me", () => {
  expect(alertButtons("product_new", "p1")[0]).toEqual([{ text: "🛒 Buy now", callback_data: "prod:p1" }]);
  expect(alertButtons("product_hot", "p1")[0]?.[0]?.callback_data).toBe("prod:p1");
  expect(alertButtons("product_back", "p1")[0]?.[0]?.text).toBe("🛒 Buy now");
  expect(alertButtons("product_out", "p1")[0]).toEqual([{ text: "🔔 Notify me", callback_data: "notify:p1" }]);
  expect(alertButtons("product_out", "p1")[1]?.[0]?.callback_data).toBe("promo_stop");
  expect(alertButtons("announcement", null)).toEqual([]);
});

test("out-of-stock is announced only for sold-out products, the rest only for sellable ones", () => {
  expect(alertMatchesStock("product_out", false)).toBe(true);
  expect(alertMatchesStock("product_out", true)).toBe(false);
  expect(alertMatchesStock("product_new", true)).toBe(true);
  expect(alertMatchesStock("product_hot", false)).toBe(false);
  expect(alertMatchesStock("product_back", false)).toBe(false);
});

test("a product that ran out and came straight back is not announced", () => {
  expect(netStockEvent(["product_out"])).toBe("product_out");
  expect(netStockEvent(["product_out", "product_back"])).toBeNull();
  expect(netStockEvent(["product_back", "product_out", "product_back"])).toBe("product_back");
  expect(netStockEvent([])).toBeNull();
});

test("announcement text is escaped and limited to one message", () => {
  expect(announcementMessage("  Bot <b>down</b> & back soon ")).toBe("📢 <b>ANNOUNCEMENT</b>\n\nBot &lt;b&gt;down&lt;/b&gt; &amp; back soon");
  expect(announcementMessage("   ")).toBeNull();
  expect(announcementMessage("x".repeat(3501))).toBeNull();
});

test("alerts have no daily cap: only product opt-out and blocked chats are excluded", () => {
  expect(canReceiveBotAlert("announcement", { promo_opt_out: true })).toBe(true);
  expect(canReceiveBotAlert("product_hot", { promo_opt_out: true })).toBe(false);
  expect(canReceiveBotAlert("product_new", { bot_blocked_at: "2026-12-04T00:00:00Z" })).toBe(false);
  for (let i = 0; i < 10; i++) expect(canReceiveBotAlert("product_back", {})).toBe(true);
});

test("stock down to the last units is announced as almost gone unless it then sold out", () => {
  expect(netStockEvent(["product_low"])).toBe("product_low");
  expect(netStockEvent(["product_low", "product_out"])).toBe("product_out");
  expect(netStockEvent(["product_out", "product_back", "product_low"])).toBe("product_low");
});
