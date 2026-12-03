/** Channel isolation: a bot order is only ever served in its Telegram chat, a website order only by email and the account. */
export type OrderChannel = "telegram" | "website";

export function orderChannel(order: { channel: string; telegram_user_id?: number | null }): OrderChannel {
  if (order.channel === "telegram") return "telegram";
  return order.channel !== "website" && order.telegram_user_id != null ? "telegram" : "website";
}

/** Channels an operator message may use for this buyer; a request for the other side falls back to the buyer's own channel. */
export function routeChannels(channel: OrderChannel, requested: readonly string[]): Array<"telegram" | "email" | "account"> {
  const allowed: Array<"telegram" | "email" | "account"> = channel === "telegram" ? ["telegram", "account"] : ["email", "account"];
  const kept = allowed.filter(c => requested.includes(c));
  return kept.length ? kept : channel === "telegram" ? ["telegram"] : ["email", "account"];
}

const EMAIL_REASONS: Record<string, string> = {
  no_email: "no email address on this order",
  recipient_suppressed: "this address has unsubscribed or bounced",
  domain_not_verified: "the sender domain is not verified yet",
  emails_disabled: "app emails are turned off",
  rate_limited: "the hourly sending limit was reached",
};

/** `true` when the email went out, otherwise a readable note; never a raw provider body. */
export function emailOutcome(sent: boolean, reason?: string | null): true | string {
  if (sent) return true;
  return `Email provider error: ${EMAIL_REASONS[reason ?? ""] ?? "the email could not be sent"}`;
}

/** Delivery block of a CRM action response: only the keys of the order's own channel. */
export function deliveryReceipt(channel: OrderChannel, r: { telegram?: boolean; email?: true | string; account?: boolean }): Record<string, boolean | string> {
  if (channel === "telegram") return { telegram: r.telegram === true };
  return { email: r.email ?? emailOutcome(false), account: r.account === true };
}
