export const runningDeliveryStatuses = ["payment_confirmed", "awaiting_fulfillment"];

export function deliverySlaMinutes(raw?: string | number) {
  const n = Number(raw ?? 30);
  return Number.isFinite(n) && n > 0 ? n : 30;
}

/** Telegram bot orders deliver only in the buyer's bot chat and never ask for an email; website orders keep email. */
export function needsDeliveryEmail(order: { channel: string; telegram_user_id?: number | null }, required: boolean) {
  if (order.channel === "telegram") return false;
  return order.telegram_user_id != null ? required : true;
}

export const TELEGRAM_THANK_YOU = "🙏 <b>Thank you for your order!</b>\nWe hope you enjoy it. If you need any help, just message us here.";

/** Bot message sent when an order is rejected; the reason is HTML-escaped. */
export function telegramRejectionText(orderNumber: string, reason: string) {
  const esc = (v: string) => v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return `❌ <b>Your order has been cancelled</b>\n\n<b>Order ID:</b> #${esc(orderNumber.replace(/^#/, ""))}\n<b>Reason:</b> ${esc(reason)}\n\nIf you have any questions or believe this is an error, please reach out to our support team.`;
}

export function deliveryClock(order: { status: string; confirmed_at?: string | null; delivered_at?: string | null }, minutes = 30, now = Date.now()) {
  const start = Date.parse(order.confirmed_at ?? "");
  if (!Number.isFinite(start)) return null;
  const window = minutes * 60000;
  if (order.status === "delivered") {
    const end = Date.parse(order.delivered_at ?? "");
    if (!Number.isFinite(end)) return null;
    const elapsed = Math.max(0, end - start);
    return { label: `Delivered in ${Math.ceil(elapsed / 60000)} min`, tone: elapsed <= window ? "success" : "warning", overdue: false };
  }
  if (!runningDeliveryStatuses.includes(order.status)) return null;
  const left = start + window - now;
  return { label: left > 0 ? `${Math.ceil(left / 60000)} min left` : `${Math.floor(-left / 60000)} min overdue`, tone: left <= 0 ? "destructive" : left > window / 2 ? "success" : "warning", overdue: left <= 0 };
}

export function telegramDeliveryText(product: string, material: string[], number: string, support: string) {
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return `<b>Your order is ready</b>\n${esc(product)}\n\n${material.map(esc).join("\n\n")}\n\nOrder: ${esc(number)}\nSupport: ${esc(support)}`;
}