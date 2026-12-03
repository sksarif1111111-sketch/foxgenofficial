import type { SendTemplateEmailOptions } from "@/lib/email-templates/send-email";

/** Sends one fixed store template and reports a short outcome code; never throws and never logs credentials. */
export async function sendStoreEmail(template: "order-delivered" | "order-rejected" | "customer-message", to: string, templateData: Record<string, unknown>, idempotencyKey?: string): Promise<"sent" | string> {
  try {
    const { sendTemplateEmail } = await import("@/lib/email-templates/send-email");
    const options: SendTemplateEmailOptions = { templateData, ...(idempotencyKey ? { idempotencyKey } : {}) };
    const result = await sendTemplateEmail(template, to, options);
    return result.sent ? "sent" : result.reason;
  } catch (error) {
    const e = error as { code?: unknown; status?: unknown; message?: unknown };
    console.error("store email failed", template, typeof e.code === "string" ? e.code : typeof e.message === "string" ? e.message : "unknown");
    if (e.status === 429) return "rate_limited";
    return typeof e.code === "string" && ["domain_not_verified", "emails_disabled"].includes(e.code) ? e.code : "email_send_failed";
  }
}
