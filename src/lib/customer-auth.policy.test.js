import { test, expect } from "bun:test";
import { ownsWebsiteOrder, safeCustomerRedirect, customerSignupMetadata, validSignupCode } from "./customer-auth.policy";
test("website customer can read only own website order", () => {
 expect(ownsWebsiteOrder({ channel: "website", customer_user_id: "a" }, "a")).toBe(true);
 expect(ownsWebsiteOrder({ channel: "website", customer_user_id: "b" }, "a")).toBe(false);
});
test("Telegram and website identities never merge", () => { expect(ownsWebsiteOrder({ channel: "telegram", customer_user_id: "a" }, "a")).toBe(false); expect(ownsWebsiteOrder({ channel: "website" }, "a")).toBe(false); });
test("login returns to selected product, never external origins", () => { expect(safeCustomerRedirect("/shop?product=abc&buy=true")).toBe("/shop?product=abc&buy=true"); expect(safeCustomerRedirect("//evil.test")).toBe("/account"); expect(safeCustomerRedirect("/shop\\evil.test")).toBe("/account"); });
test("signup saves first name and optional middle name as display metadata only", () => {
 expect(customerSignupMetadata(" Mirza ", " Muzaffar ")).toEqual({ first_name: "Mirza", middle_name: "Muzaffar", display_name: "Mirza Muzaffar" });
 expect(customerSignupMetadata("Mirza", "").display_name).toBe("Mirza");
});
test("verification supports the hosted 6 to 8 digit code, not incomplete or nonnumeric codes", () => {
 expect(validSignupCode("123456")).toBe(true); expect(validSignupCode("12345678")).toBe(true);
 expect(validSignupCode("12345")).toBe(false); expect(validSignupCode("123456789")).toBe(false); expect(validSignupCode("12345a")).toBe(false);
});