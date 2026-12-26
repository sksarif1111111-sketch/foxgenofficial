import { expect, test } from "bun:test";
import { seasonCouponReminder } from "./season-coupon-memory";

test("checkout reminds only about the live campaign coupon the visitor copied", () => {
  expect(seasonCouponReminder("FOXYWINTER10", "FOXYWINTER10", "")).toBe("FOXYWINTER10");
  expect(seasonCouponReminder("foxywinter10", "FOXYWINTER10", "OTHER")).toBe("FOXYWINTER10");
});
test("no reminder when nothing was copied, the campaign is over, or the code is already entered", () => {
  expect(seasonCouponReminder(null, "FOXYWINTER10", "")).toBeNull();
  expect(seasonCouponReminder("FOXYWINTER10", null, "")).toBeNull();
  expect(seasonCouponReminder("OLDCODE", "FOXYWINTER10", "")).toBeNull();
  expect(seasonCouponReminder("FOXYWINTER10", "FOXYWINTER10", " foxywinter10 ")).toBeNull();
});
