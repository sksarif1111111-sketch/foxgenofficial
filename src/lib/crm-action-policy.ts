/** Pure CRM action rules shared by the Store's action handler and tests. */
export type ActionResult = { status: number; body: Record<string, unknown> };
const fail = (status: number, error: string, message?: string): ActionResult => ({ status, body: { ok: false, error, code: error, ...(message ? { message } : {}) } });

/** Approve-and-deliver starts from review, or from an order whose payment is already confirmed. */
export function canApproveAndDeliver(order: { status: string; confirmed_at: string | null; stock_consumed: boolean; channel?: string }) {
  if (["under_review", "payment_submitted", "payment_confirmed", "awaiting_fulfillment"].includes(order.status)) return true;
  // Older Telegram orders may still sit in the retired email step; they are reviewed like any other proof.
  return order.status === "awaiting_email" && (order.channel === "telegram" || order.confirmed_at !== null || order.stock_consumed);
}

/** Statuses whose payment is still unconfirmed; only these can be rejected. */
export const REJECTABLE_STATUSES = ["under_review", "payment_submitted", "awaiting_email"];

/** Rejection is allowed only before payment is confirmed or stock is consumed. */
export function canRejectOrder(order: { status: string; confirmed_at: string | null; stock_consumed: boolean }) {
  return REJECTABLE_STATUSES.includes(order.status) && order.confirmed_at === null && !order.stock_consumed;
}

/** Map a thrown Store error to the CRM status contract. */
export function actionErrorResult(error: unknown): ActionResult {
  const message = error instanceof Error ? error.message : String(error);
  if (/ORDER_NOT_FOUND|order not found/i.test(message)) return fail(404, "ORDER_NOT_FOUND");
  if (/ORDER_STATE_CONFLICT|cannot be cancelled|not waiting|no longer waiting/i.test(message)) return fail(409, "ORDER_STATE_CONFLICT", "The order is not in a state that allows this action.");
  return fail(500, "ACTION_FAILED", "The action could not be completed. Retry with the same request.");
}

