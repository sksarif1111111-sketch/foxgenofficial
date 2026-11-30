import { expect, test } from "bun:test";
import { couponErrorMessage, normalizeCouponCode } from "./coupons";
test("coupon errors from the server are shown without the internal prefix", () => {
  expect(couponErrorMessage('COUPON: This coupon has expired.')).toBe("This coupon has expired.");
  expect(couponErrorMessage("Product unavailable")).toBe(null);
});
test("student code matches with any spacing or case", () => { expect(normalizeCouponCode("foxgen student")).toBe("FOXGENSTUDENT"); });
