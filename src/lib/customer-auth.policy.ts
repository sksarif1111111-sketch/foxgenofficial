export function safeCustomerRedirect(value: unknown) {
  if (typeof value !== "string" || !/^\/(shop|account)([/?#]|$)/.test(value) || /[\\\r\n]/.test(value)) return "/account";
  return value;
}
export function ownsWebsiteOrder(order: { customer_user_id?: string | null; channel: string }, userId: string) {
  return order.channel === "website" && order.customer_user_id === userId;
}

export function customerSignupMetadata(firstName: string, middleName: string) {
  const first = firstName.trim().slice(0, 80);
  const middle = middleName.trim().slice(0, 80);
  return { first_name: first, middle_name: middle, display_name: [first, middle].filter(Boolean).join(" ") };
}

export function validSignupCode(code: string) {
  return /^[0-9]{6,8}$/.test(code);
}