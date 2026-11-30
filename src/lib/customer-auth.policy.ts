export function safeCustomerRedirect(value: unknown) {
  if (typeof value !== "string" || !/^\/(shop|account)([/?#]|$)/.test(value) || /[\\\r\n]/.test(value)) return "/account";
  return value;
}
export function ownsWebsiteOrder(order: { customer_user_id?: string | null; channel: string }, userId: string) {
  return order.channel === "website" && order.customer_user_id === userId;
}

export function customerSignupMetadata(firstName: string, middleName: string, lastName = "", countryCode = "") {
  const first = firstName.trim().slice(0, 80);
  const middle = middleName.trim().slice(0, 80);
  const last = lastName.trim().slice(0, 80);
  const country = /^[A-Za-z]{2}$/.test(countryCode.trim()) ? countryCode.trim().toUpperCase() : "";
  return { first_name: first, middle_name: middle, last_name: last, country_code: country, display_name: [first, middle, last].filter(Boolean).join(" ") };
}

/** Supabase hides existing accounts on signUp: an error mentioning "registered" or a user with no identities means the email is taken. */
export function signupEmailTaken(result: { error: { message: string } | null; data: { user: { identities?: unknown[] | null } | null } }) {
  if (result.error) return /already (been )?registered|already exists/i.test(result.error.message);
  const ids = result.data.user?.identities;
  return Array.isArray(ids) && ids.length === 0;
}

export function validSignupCode(code: string) {
  return /^[0-9]{6,8}$/.test(code);
}