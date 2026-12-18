import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { ownsWebsiteOrder } from "@/lib/customer-auth.policy";
import type { MyOrder } from "@/lib/shop.functions";
import { accountOrderSummary } from "@/lib/customer-account.policy";
export const customerAccountSummary = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const orders = [];
  for (let offset = 0; ; offset += 500) {
    const result = await context.supabase.from("shop_orders").select("channel,customer_user_id,status,currency,total").eq("customer_user_id", context.userId).eq("channel", "website").order("id").range(offset, offset + 499);
    if (result.error) throw new Error("Could not read your account totals.");
    orders.push(...(result.data ?? []));
    if ((result.data?.length ?? 0) < 500) break;
  }
  return accountOrderSummary(orders, context.userId);
});
export const customerMemberNumber = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const { db } = await import("./hub.server");
  const result = await db.from("shop_customer_accounts").select("member_number").eq("user_id", context.userId).maybeSingle();
  return result.data?.member_number ?? null;
});

async function ownOrder(id: string, userId: string) {
  const { db } = await import("@/lib/hub.server");
  const { data, error } = await db.from("shop_orders").select("*").eq("id", id).eq("customer_user_id", userId).maybeSingle();
  if (error || !data || !ownsWebsiteOrder(data, userId)) throw new Error("Order not found.");
  return data;
}
export const customerPlaceOrder = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
 .inputValidator((input: unknown) => z.object({ productId: z.string().uuid(), quantity: z.number().int().min(1).max(100), paymentMethodId: z.string().uuid(), checkoutKey: z.string().uuid().optional(), couponCode: z.string().trim().max(40).optional() }).parse(input))
 .handler(async ({ data, context }) => {
   // Middleware already verified the caller; this stateless client has no persisted session for getUser().
   const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
   const { data: identity, error } = await supabaseAdmin.auth.admin.getUserById(context.userId);
   if (error || !identity.user?.email_confirmed_at) throw new Error("Verify your email before ordering.");
   const { createOrder } = await import("@/lib/shop.server");
   return createOrder({ ...data, ...(data.checkoutKey ? { checkoutKey: `website:${context.userId}:${data.checkoutKey}` } : {}), channel: "website", profileId: null, telegramUserId: null, customerUserId: context.userId, customerName: identity.user.email ?? null });
 });
export const customerSubmitPayment = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
 .inputValidator((input: unknown) => z.object({ orderId: z.string().uuid(), reference: z.string().trim().min(6).max(200), proofBase64: z.string().min(16).max(7_100_000) }).parse(input))
 .handler(async ({ data, context }) => {
   const order = await ownOrder(data.orderId, context.userId);
   if (!["awaiting_payment", "payment_submitted"].includes(order.status)) throw new Error("This order is no longer waiting for payment.");
   const { storeUploadedProof, removeStoredProof } = await import("@/lib/payment-proof.server");
   const evidence = await storeUploadedProof(data.orderId, data.proofBase64);
   const { submitPayment } = await import("@/lib/shop.server");
   try { return await submitPayment(data.orderId, data.reference, evidence); }
   catch (e) { await removeStoredProof(evidence); throw e; }
 });
export const customerConfirmEmails = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
 .inputValidator((input: unknown) => z.object({ orderId: z.string().uuid(), emails: z.string().trim().min(5).max(600) }).parse(input))
 .handler(async ({ data, context }) => { await ownOrder(data.orderId, context.userId); const { setOrderEmails } = await import("@/lib/shop.server"); return setOrderEmails(data.orderId, data.emails); });
export const customerCancelOrder = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
 .inputValidator((input: unknown) => z.object({ orderId: z.string().uuid() }).parse(input))
 .handler(async ({ data, context }) => { await ownOrder(data.orderId, context.userId); const { cancelOrder } = await import("@/lib/shop.server"); return cancelOrder(data.orderId, "customer", "Cancelled by customer"); });
export const customerMyOrders = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
.inputValidator((v:unknown)=>z.object({page:z.number().int().min(1).max(10000).optional()}).parse(v??{}))
.handler(async ({ context,data }): Promise<MyOrder[]> => {
  const { db } = await import("@/lib/hub.server");
  const expired = await db.rpc('shop_expire_unpaid', { _customer: context.userId });
  if (expired.error) throw new Error('Could not refresh your orders. Please try again.');
  const result = await db.from("shop_orders").select("*").eq("customer_user_id", context.userId).eq("channel", "website").order("created_at", { ascending: false }).order("id").range(((data.page??1)-1)*50,(data.page??1)*50-1);
  if (result.error) throw new Error("Could not read your orders.");
  const orders = result.data ?? [], ids = orders.map(o => o.id);
  if (!ids.length) return [];
  const [items, material] = await Promise.all([db.from("shop_order_items").select("*").in("order_id", ids), db.from("shop_fulfillments").select("order_id,content").in("order_id", ids)]);
  if (items.error || material.error) throw new Error("Could not read your orders.");
  return orders.map(o => ({ ...o, items: (items.data ?? []).filter(i => i.order_id === o.id).map(i => ({ product_name: i.product_name, quantity: i.quantity, unit_price: i.unit_price, currency: i.currency })), fulfillment: o.status === "delivered" ? (material.data ?? []).filter(m => m.order_id === o.id).map(m => m.content) : [] }));
});