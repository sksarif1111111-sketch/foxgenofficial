import { expect, test } from "bun:test";
import { accountOrderSummary, liveStudentCoupon, studentCouponOf } from "./customer-account.policy";
const order = (status, total, currency = "USDT", extra = {}) => ({ channel: "website", customer_user_id: "buyer", status, total, currency, ...extra });
test("spending counts only confirmed purchases, separated by currency", () => {
  expect(accountOrderSummary([order("delivered", 12), order("awaiting_fulfillment", 8), order("payment_confirmed", 300, "INR"), order("awaiting_payment", 99), order("cancelled", 55), order("refunded", 10)], "buyer")).toEqual({ orderCount: 6, paidCount: 3, deliveredCount: 1, spending: [{currency: "INR", amount: 300}, {currency: "USDT", amount: 20}] });
});
test("account totals never include Telegram orders or another buyer", () => {
  expect(accountOrderSummary([order("delivered", 12, "USDT", { channel: "telegram" }), order("delivered", 9, "USDT", { customer_user_id: "other" })], "buyer").orderCount).toBe(0);
});
const coupon = (id, code, extra = {}) => ({ id, code, active: true, starts_at: null, ends_at: null, ...extra });
const now = new Date("2026-12-02T00:00:00Z");
test("the coupon chosen in Admin is the student voucher, whatever it is called", () => {
  const list = [coupon("a", "FOXGEN STUDENT"), coupon("b", "CAMPUS20")];
  expect(liveStudentCoupon(list, "b", now).code).toBe("CAMPUS20");
  expect(studentCouponOf([coupon("a", "RENAMED")], "a").code).toBe("RENAMED");
});
test("before any choice the original student code is used, and it can be switched off", () => {
  const list = [coupon("a", "foxgen student"), coupon("b", "CAMPUS20")];
  expect(liveStudentCoupon(list, "", now).id).toBe("a");
  expect(liveStudentCoupon(list, "none", now)).toBe(null);
  expect(liveStudentCoupon([coupon("b", "CAMPUS20")], null, now)).toBe(null);
});
test("students never see a disabled, expired or not yet started voucher", () => {
  expect(liveStudentCoupon([coupon("a", "S", { active: false })], "a", now)).toBe(null);
  expect(liveStudentCoupon([coupon("a", "S", { ends_at: "2026-12-01T00:00:00Z" })], "a", now)).toBe(null);
  expect(liveStudentCoupon([coupon("a", "S", { starts_at: "2026-12-03T00:00:00Z" })], "a", now)).toBe(null);
});