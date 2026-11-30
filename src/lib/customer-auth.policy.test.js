import { test, expect } from "bun:test";
import { ownsWebsiteOrder, safeCustomerRedirect, customerSignupMetadata, validSignupCode } from "./customer-auth.policy";
test("website customer can read only own website order", () => {
 expect(ownsWebsiteOrder({ channel: "website", customer_user_id: "a" }, "a")).toBe(true);
 expect(ownsWebsiteOrder({ channel: "website", customer_user_id: "b" }, "a")).toBe(false);
});
test("Telegram and website identities never merge", () => { expect(ownsWebsiteOrder({ channel: "telegram", customer_user_id: "a" }, "a")).toBe(false); expect(ownsWebsiteOrder({ channel: "website" }, "a")).toBe(false); });
test("login returns to selected product, never external origins", () => { expect(safeCustomerRedirect("/shop?product=abc&buy=true")).toBe("/shop?product=abc&buy=true"); expect(safeCustomerRedirect("//evil.test")).toBe("/account"); expect(safeCustomerRedirect("/shop\\evil.test")).toBe("/account"); });
test("signup saves first name and optional middle name as display metadata only", () => {
 expect(customerSignupMetadata(" Mirza ", " Muzaffar ")).toEqual({ first_name: "Mirza", middle_name: "Muzaffar", last_name: "", country_code: "", display_name: "Mirza Muzaffar" });
 expect(customerSignupMetadata("Mirza", "").display_name).toBe("Mirza");
});
test("verification supports the hosted 6 to 8 digit code, not incomplete or nonnumeric codes", () => {
 expect(validSignupCode("123456")).toBe(true); expect(validSignupCode("12345678")).toBe(true);
 expect(validSignupCode("12345")).toBe(false); expect(validSignupCode("123456789")).toBe(false); expect(validSignupCode("12345a")).toBe(false);
});
import { signupEmailTaken } from './customer-auth.policy';
test('an already-registered email is detected from the error or empty identities', () => {
  expect(signupEmailTaken({ error: { message: 'User already registered' }, data: { user: null } })).toBe(true);
  expect(signupEmailTaken({ error: null, data: { user: { identities: [] } } })).toBe(true);
  expect(signupEmailTaken({ error: null, data: { user: { identities: [{}] } } })).toBe(false);
});
test('signup metadata keeps last name and a valid country code only', () => {
  const m = customerSignupMetadata(' Mirza ', '', ' Hossain ', 'in');
  expect(m.last_name).toBe('Hossain'); expect(m.country_code).toBe('IN'); expect(m.display_name).toBe('Mirza Hossain');
  expect(customerSignupMetadata('A', '', 'B', 'India').country_code).toBe('');
});
