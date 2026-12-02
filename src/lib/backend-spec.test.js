import { test, expect, mock } from "bun:test";
const { actionErrorResult, canApproveAndDeliver } = await import("./crm-action-policy");
const { shopActionSchema } = await import("./shop-actions.contract");
const { crmOrderRecord } = await import("./shop-crm.payload");

test("store errors map to the CRM status contract", () => {
  expect(actionErrorResult(new Error("ORDER_NOT_FOUND")).status).toBe(404);
  expect(actionErrorResult(new Error("ORDER_STATE_CONFLICT: under_review -> cancelled")).body.code).toBe("ORDER_STATE_CONFLICT");
  expect(actionErrorResult(new Error("ORDER_STATE_CONFLICT: x")).status).toBe(409);
  expect(actionErrorResult(new Error("network down")).status).toBe(500);
});

test("approve-and-deliver only starts from review or an already confirmed order", () => {
  expect(canApproveAndDeliver({ status: "under_review", confirmed_at: null, stock_consumed: false })).toBe(true);
  expect(canApproveAndDeliver({ status: "awaiting_fulfillment", confirmed_at: "t", stock_consumed: true })).toBe(true);
  expect(canApproveAndDeliver({ status: "awaiting_email", confirmed_at: "t", stock_consumed: true })).toBe(true);
  for (const status of ["awaiting_payment", "awaiting_email", "cancelled", "expired", "rejected", "delivered"]) expect(canApproveAndDeliver({ status, confirmed_at: null, stock_consumed: false })).toBe(false);
  // Older Telegram orders stuck in the retired email step can still be approved and delivered in chat.
  expect(canApproveAndDeliver({ status: "awaiting_email", confirmed_at: null, stock_consumed: false, channel: "telegram" })).toBe(true);
  expect(canApproveAndDeliver({ status: "awaiting_email", confirmed_at: null, stock_consumed: false, channel: "website" })).toBe(false);
});

test("upsert_product accepts partial updates and resend_delivery needs a channel", () => {
  expect(shopActionSchema.safeParse({ action: "upsert_product", reseller_product_id: "r1", stock_quantity: 3 }).success).toBe(true);
  expect(shopActionSchema.safeParse({ action: "resend_delivery", order_id: crypto.randomUUID(), channels: ["telegram"] }).success).toBe(true);
  expect(shopActionSchema.safeParse({ action: "resend_delivery", order_id: crypto.randomUUID(), channels: [] }).success).toBe(false);
});

test("CRM order record carries money, items and delivery results but no proof location or delivery content", () => {
  const order = { id: "o1", order_number: "FG-000001", channel: "website", status: "delivered", currency: "INR", total: 270, subtotal: 300, discount: 30, coupon_code: "FOXGEN STUDENT", updated_at: "2026-12-01T00:00:00Z", payment_evidence_url: "storage:orders/a/b.png", activation_email: "a@b.co", rejected_reason: null, country_code: "IN", delivery_results: [{ channel: "email", kind: "delivered", status: "sent" }] };
  const rec = crmOrderRecord(order, [{ product_id: "p1", product_name: "Tool", quantity: 2, unit_price: 150, line_total: 300, currency: "INR" }], true, 30);
  expect([rec.amount, rec.currency, rec.data.discount, rec.data.coupon_code, rec.data.country_code]).toEqual([270, "INR", 30, "FOXGEN STUDENT", "IN"]);
  expect(rec.data.items[0]).toEqual({ product_id: "p1", product_name: "Tool", quantity: 2, unit_price: 150, line_total: 300, currency: "INR" });
  expect(rec.data.delivery_results).toEqual([{ channel: "email", kind: "delivered", status: "sent" }]);
  expect(JSON.stringify(rec)).not.toContain("storage:");
});

test("Stars orders keep their own currency and are never added to USD", () => {
  const rec = crmOrderRecord({ id: "o2", currency: "XTR", stars_total: 150, total: 1.5 }, [], false, 30);
  expect([rec.amount, rec.currency]).toEqual([150, "XTR"]);
});
