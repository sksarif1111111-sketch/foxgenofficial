import { db, getSettings, tg } from "@/lib/hub.server";
import { orderEvent } from "@/lib/shop.server";
import { actionErrorResult, canApproveAndDeliver } from "@/lib/crm-action-policy";
import { deliveryReceipt, emailOutcome, orderChannel, routeChannels, type OrderChannel } from "@/lib/order-channel";
export { actionErrorResult, canApproveAndDeliver };

export type ActionResult = { status: number; body: Record<string, unknown> };
const ok = (extra: Record<string, unknown> = {}): ActionResult => ({ status: 200, body: { ok: true, ...extra } });
const fail = (status: number, error: string, message?: string): ActionResult => ({ status, body: { ok: false, error, code: error, ...(message ? { message } : {}) } });
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Run an action once per request key; retries replay the stored response and never repeat side effects. */
export async function onceForRequest(key: string, action: string, run: () => Promise<ActionResult>): Promise<ActionResult> {
  const claim = await db.from("shop_crm_action_requests").insert({ request_key: key, action }).select("request_key");
  if (claim.error) {
    const prior = await db.from("shop_crm_action_requests").select("status,http_status,response").eq("request_key", key).maybeSingle();
    if (prior.data?.status === "done" && prior.data.response) return { status: prior.data.http_status ?? 200, body: { ...(prior.data.response as Record<string, unknown>), replayed: true } };
    if (prior.data?.status === "processing") return fail(409, "REQUEST_IN_PROGRESS", "The same request is still running.");
    // A previous attempt failed before doing anything durable; allow a retry.
    const reclaimed = await db.from("shop_crm_action_requests").update({ status: "processing", updated_at: new Date().toISOString() }).eq("request_key", key).eq("status", "failed").select("request_key");
    // Another retry claimed the row first (or it is not in a failed state): never run the action twice.
    if (reclaimed.error || !reclaimed.data?.length) return fail(409, "REQUEST_IN_PROGRESS", "The same request is still running.");
  }
  let result: ActionResult;
  try { result = await run(); } catch (e) {
    console.error("crm action failed", action, e instanceof Error ? e.message : e);
    result = fail(500, "ACTION_FAILED", "The action could not be completed. Retry with the same request.");
  }
  // Server errors and failed deliveries may be retried; definitive answers (success, 4xx) are replayed.
  await db.from("shop_crm_action_requests").update({ status: result.status >= 500 || result.body["error"] === "DELIVERY_FAILED" ? "failed" : "done", http_status: result.status, response: result.body as import("@/integrations/supabase/types").Json, updated_at: new Date().toISOString() }).eq("request_key", key);
  return result;
}

type Customer = { id: string; kind: "member" | "website"; telegramId: number | null; email: string | null; name: string };

async function resolveCustomer(id: string): Promise<Customer | null> {
  const profile = await db.from("profiles").select("id,telegram_user_id,first_name").eq("id", id).maybeSingle();
  if (profile.data) {
    const last = await db.from("shop_orders").select("delivery_emails").eq("customer_external_id", id).not("delivery_emails", "is", null).order("created_at", { ascending: false }).limit(1).maybeSingle();
    return { id, kind: "member", telegramId: profile.data.telegram_user_id, email: last.data?.delivery_emails?.split(",")[0]?.trim() || null, name: profile.data.first_name ?? "there" };
  }
  const account = await db.from("shop_customer_accounts").select("user_id,email").eq("user_id", id).maybeSingle();
  if (account.data) return { id, kind: "website", telegramId: null, email: account.data.email, name: "there" };
  return null;
}

async function sendEmail(to: string, subject: string, text: string): Promise<string> {
  const { sendStoreEmail } = await import("@/lib/store-email.server");
  return sendStoreEmail("customer-message", to, { subject, message: text });
}

async function sendTelegram(chatId: number, html: string): Promise<string> {
  try { const r = await tg("sendMessage", { chat_id: chatId, text: html, parse_mode: "HTML", disable_web_page_preview: true }); return r.ok ? "sent" : "telegram_failed"; }
  catch { return "telegram_failed"; }
}

async function resync(orderId: string | null, customerId: string | null) {
  if (orderId) await db.from("shop_orders").update({ updated_at: new Date().toISOString() }).eq("id", orderId);
  if (customerId) await db.rpc("shop_enqueue_customer", { _id: customerId });
  const { kickCrmSync } = await import("@/lib/shop-crm.server");
  await kickCrmSync();
}

export async function messageCustomer(input: { order_id?: string; customer_id?: string; message: string; channels: Array<"telegram" | "email" | "account"> }): Promise<ActionResult> {
  let orderId: string | null = null, customerId = input.customer_id ?? null, orderTelegram: number | null = null, orderEmail: string | null = null, orderNumber: string | null = null, websiteUser: string | null = null, side: OrderChannel | null = null;
  if (input.order_id) {
    const o = await db.from("shop_orders").select("id,order_number,channel,customer_external_id,customer_user_id,telegram_user_id,delivery_emails").eq("id", input.order_id).maybeSingle();
    if (!o.data) return fail(404, "ORDER_NOT_FOUND");
    orderId = o.data.id; orderNumber = o.data.order_number; customerId = customerId ?? o.data.customer_external_id;
    side = orderChannel(o.data);
    orderTelegram = o.data.telegram_user_id; orderEmail = o.data.delivery_emails?.split(",")[0]?.trim() || null; websiteUser = o.data.customer_user_id;
  }
  const customer = customerId ? await resolveCustomer(customerId) : null;
  if (!customer && !orderId) return fail(404, "CUSTOMER_NOT_FOUND");
  // Channel isolation: a bot buyer is reached in Telegram only, a website buyer by email and account only.
  side = side ?? (customer?.kind === "website" ? "website" : "telegram");
  const telegramId = side === "telegram" ? orderTelegram ?? customer?.telegramId ?? null : null;
  const email = side === "website" ? orderEmail ?? customer?.email ?? null : null;
  const accountUser = websiteUser ?? (customer?.kind === "website" ? customer.id : null);
  const subject = orderNumber ? `Update on your Foxy AI Hub order ${orderNumber}` : "Message from Foxy AI Hub";
  const results: Record<string, string> = {};
  for (const channel of routeChannels(side, input.channels)) {
    if (channel === "telegram") results["telegram"] = telegramId ? await sendTelegram(telegramId, `<b>${esc(subject)}</b>\n\n${esc(input.message)}`) : "chat_unavailable";
    if (channel === "email") results["email"] = email ? await sendEmail(email, subject, input.message) : "no_email";
    if (channel === "account") {
      if (accountUser) {
        const r = await db.from("customer_notices").insert({ user_id: accountUser, title: subject, body: input.message, order_id: orderId });
        results["account"] = r.error ? "account_failed" : "sent";
      } else if (customer?.kind === "member") {
        const r = await db.from("notifications").insert({ user_id: customer.id, title: subject, body: input.message, kind: "crm" });
        results["account"] = r.error ? "account_failed" : "sent";
      } else results["account"] = "no_account";
    }
  }
  if (orderId) await orderEvent(orderId, "customer_messaged", "crm", `Channels: ${Object.entries(results).map(([k, v]) => `${k}=${v}`).join(", ")}`);
  await resync(orderId, customerId);
  if (!Object.values(results).includes("sent")) return fail(409, "NOT_DELIVERED", "No selected channel could reach this customer.");
  return ok({ channels: results });
}

export type DeliveryFields = { account_email?: string; account_username?: string; account_number?: string; password?: string; link?: string; notes?: string };
export function deliveryContent(f: DeliveryFields) {
  const rows: Array<[string, string | undefined]> = [["Account email", f.account_email], ["Username", f.account_username], ["Account number", f.account_number], ["Password", f.password], ["Link", f.link], ["Notes", f.notes]];
  return rows.flatMap(([k, v]) => v?.trim() ? [`${k}: ${v.trim()}`] : []).join("\n");
}



export async function approveAndDeliver(input: { order_id: string; fields: DeliveryFields }): Promise<ActionResult> {
  const content = deliveryContent(input.fields);
  if (!content) return fail(400, "NO_DELIVERY_FIELDS");
  const read = await db.from("shop_orders").select("*").eq("id", input.order_id).maybeSingle();
  const order = read.data;
  if (!order) return fail(404, "ORDER_NOT_FOUND");
  if (!canApproveAndDeliver(order)) return fail(409, "ORDER_STATE_CONFLICT", `Order is ${order.status}.`);
  const { shopApproveOrder } = await import("@/lib/shop-actions.server");
  const { sendTelegramDelivery, sendFulfillmentEmail, notifyBuyerTelegram } = await import("@/lib/shop.server");
  if (!order.stock_consumed) {
    try { await shopApproveOrder({ id: order.id, notes: "Approved from CRM", quiet: true }, "crm"); }
    catch { return fail(409, "ORDER_STATE_CONFLICT", "Order is not waiting for payment approval."); }
  }
  // A confirmed order still waiting for its activation email receives credentials with this action.
  if ((order.status === "awaiting_email" && (order.confirmed_at !== null || order.stock_consumed)) || order.status === "payment_confirmed") {
    const moved = await db.rpc("shop_transition_order", { _id: order.id, _to: "awaiting_fulfillment", _actor: "crm", _reason: "Delivery details supplied by CRM" });
    if (moved.error) return fail(409, "ORDER_STATE_CONFLICT", "Order is not ready for delivery.");
  }
  // Retries replace this order's CRM delivery text instead of adding a second fulfillment row.
  const existing = await db.from("shop_fulfillments").select("id").eq("order_id", order.id).eq("kind", "instructions").order("created_at", { ascending: false }).limit(1).maybeSingle();
  const saved = existing.data
    ? await db.from("shop_fulfillments").update({ content }).eq("id", existing.data.id)
    : await db.from("shop_fulfillments").insert({ order_id: order.id, kind: "instructions", content });
  if (saved.error) return fail(500, "FULFILLMENT_SAVE_FAILED");
  await orderEvent(order.id, existing.data ? "fulfillment_updated" : "fulfillment_added", "crm", "instructions");
  const side = orderChannel(order);
  const failed = async (detail: Record<string, boolean | string>, note: string): Promise<ActionResult> => {
    await orderEvent(order.id, "delivery_failed", "crm", note);
    await resync(order.id, order.customer_external_id);
    return { status: 409, body: { ok: false, error: "DELIVERY_FAILED", code: "DELIVERY_FAILED", message: "The delivery did not reach the customer. The order stays awaiting fulfillment.", order_id: order.id, delivery: detail } };
  };
  let delivery: Record<string, boolean | string>;
  let note: string;
  if (side === "telegram") {
    // Bot orders go only to the chat recorded on this exact order; email is never attempted.
    const r = order.telegram_user_id ? await sendTelegramDelivery(order.id, "crm", order.telegram_user_id) : { ok: false, reason: "chat_unavailable" };
    if (!r.ok) {
      // The approval notice was held back for the delivery; send it now so the buyer knows the payment is confirmed.
      if (!order.stock_consumed && r.reason !== "blocked") await notifyBuyerTelegram(order.id, "Payment successful. Please wait while we prepare your access. We will notify you when your access is ready.", "payment_approved").catch(() => undefined);
      return failed({ telegram: `Telegram delivery error: ${r.reason ?? "failed"}` }, `telegram=${r.reason ?? "failed"}`);
    }
    delivery = deliveryReceipt(side, { telegram: true });
    note = "telegram=sent";
  } else {
    // Website orders go only to the buyer's email and their account; the Telegram API is never contacted.
    const r = await sendFulfillmentEmail(order.id, "crm");
    const account = Boolean(order.customer_user_id);
    // The credentials are already saved on the order, so a signed-in buyer sees them under My orders even when the email fails.
    if (!r.ok && !account) return failed({ email: emailOutcome(false, r.reason) }, `email=${r.reason ?? "failed"}`);
    if (!r.ok) {
      const moved = await db.rpc("shop_transition_order", { _id: order.id, _to: "delivered", _actor: "crm", _reason: "Delivered to the customer account" });
      if (moved.error) return fail(500, "DELIVERY_RECORD_FAILED");
    }
    if (order.customer_user_id) await db.from("customer_notices").insert({ user_id: order.customer_user_id, title: `Order ${order.order_number} is ready`, body: "Your order has been approved. Open My orders to view your delivery details.", order_id: order.id });
    delivery = deliveryReceipt(side, { email: emailOutcome(r.ok, r.reason), account });
    note = `email=${r.ok ? "sent" : r.reason ?? "failed"}, account=${account ? "saved" : "none"}`;
  }
  await orderEvent(order.id, "approved_and_delivered", "crm", note);
  await resync(order.id, order.customer_external_id);
  return ok({ status: "completed", order_id: order.id, delivery });
}

/** Resend an already delivered order's details on the chosen channels; never changes order state. */
export async function resendDelivery(input: { order_id: string; channels: Array<"telegram" | "email"> }): Promise<ActionResult> {
  const read = await db.from("shop_orders").select("*").eq("id", input.order_id).maybeSingle();
  const order = read.data;
  if (!order) return fail(404, "ORDER_NOT_FOUND");
  if (order.status !== "delivered") return fail(409, "ORDER_STATE_CONFLICT", "Only delivered orders can be resent.");
  const [items, materials, settings] = await Promise.all([
    db.from("shop_order_items").select("product_name,quantity").eq("order_id", order.id),
    db.from("shop_fulfillments").select("content").eq("order_id", order.id).order("created_at"), getSettings(),
  ]);
  if (items.error || materials.error) return fail(500, "DELIVERY_READ_FAILED");
  if (!materials.data?.length) return fail(409, "NO_DELIVERY_MATERIAL");
  const product = (items.data ?? []).map(i => `${i.product_name} x${i.quantity}`).join(", ");
  const support = settings["support_url"] ?? settings["whatsapp_support_url"] ?? "our support channel";
  const results: Record<string, string> = {};
  // Channel isolation: the resend always uses the order's own channel, whatever was requested.
  const side = orderChannel(order);
  const channel = side === "telegram" ? "telegram" : "email";
  if (side === "telegram") {
    const chat = order.telegram_user_id;
    const { telegramDeliveryText } = await import("@/lib/shop-fulfillment");
    const text = telegramDeliveryText(product, materials.data.map(m => m.content), order.order_number, support);
    results["telegram"] = !chat ? "chat_unavailable" : text.length > 4096 ? "telegram_material_too_long" : await sendTelegram(chat, text);
  } else {
    let email = order.activation_email ?? order.delivery_emails?.split(",")[0]?.trim() ?? null;
    if (!email && order.customer_user_id) email = (await db.from("shop_customer_accounts").select("email").eq("user_id", order.customer_user_id).maybeSingle()).data?.email ?? null;
    const { sendStoreEmail } = await import("@/lib/store-email.server");
    results["email"] = email ? await sendStoreEmail("order-delivered", email, { orderNumber: order.order_number, productName: product, credentials: materials.data.map(m => m.content).join("\n\n") }) : "no_email";
    // The details stay visible under My orders for a signed-in buyer.
    if (order.customer_user_id) results["account"] = "sent";
  }
  await db.from("shop_delivery_jobs").insert({ order_id: order.id, channel, kind: "delivery_resend", target: null, status: results[channel] === "sent" ? "sent" : "failed", attempts: 1, sent_at: results[channel] === "sent" ? new Date().toISOString() : null, last_error: results[channel] === "sent" ? null : results[channel] ?? "failed", payload: { resend: true } });
  await orderEvent(order.id, "delivery_resent", "crm", Object.entries(results).map(([k, v]) => `${k}=${v}`).join(", "));
  await resync(order.id, order.customer_external_id);
  if (!Object.values(results).includes("sent")) return { status: 409, body: { ok: false, error: "NOT_DELIVERED", code: "NOT_DELIVERED", message: "No selected channel reached the customer.", channels: results } };
  return ok({ channels: results });
}

type ShopAction = import("zod").infer<typeof import("@/lib/shop-actions.contract").shopActionSchema>;

/** One dispatcher for every CRM action; each order action re-syncs the order and its customer. */
export async function runShopAction(data: ShopAction): Promise<ActionResult> {
  if (data.action === "message_customer") return messageCustomer(data);
  if (data.action === "approve_and_deliver") return approveAndDeliver(data);
  if (data.action === "adjust_wallet") return adjustWallet(data);
  if (data.action === "resend_delivery") return resendDelivery(data);
  if (data.action === "broadcast_announcement") return (await import("@/lib/broadcasts.server")).broadcastAnnouncement(data);
  if (data.action === "upsert_product") {
    const { data: product, error } = await db.rpc("shop_crm_upsert_product", { _input: data as unknown as import("@/integrations/supabase/types").Json });
    return error ? fail(400, "PRODUCT_UPDATE_FAILED") : ok({ product_id: product });
  }
  const read = await db.from("shop_orders").select("id,customer_external_id,channel,telegram_user_id").eq("id", data.order_id).maybeSingle();
  if (read.error) return fail(500, "SERVICE_UNAVAILABLE");
  if (!read.data) return fail(404, "ORDER_NOT_FOUND");
  const actions = await import("@/lib/shop-actions.server");
  const delivery = await import("@/lib/shop.server");
  let result: ActionResult;
  try {
    switch (data.action) {
      case "approve": {
        const r = await actions.shopApproveOrder({ id: data.order_id, ...(data.notes ? { notes: data.notes } : {}), ...(data.send ? { send: data.send } : {}) }, "crm");
        result = r.ok ? ok(r) : { status: 409, body: { ...r, ok: false, error: "DELIVERY_FAILED", code: "DELIVERY_FAILED" } };
        break;
      }
      case "reject": {
        const r = await actions.shopRejectOrder({ id: data.order_id, reason: data.reason }, "crm");
        result = ok({ status: "rejected", order_id: data.order_id, delivery: r.delivery, ...(r.already_rejected ? { already_rejected: true } : {}) });
        break;
      }
      case "request_info": result = ok(await actions.shopRequestInfo({ id: data.order_id, message: data.message }, "crm")); break;
      case "add_fulfillment": result = ok(await actions.shopAddFulfillment({ id: data.order_id, kind: data.kind, content: data.content }, "crm")); break;
      case "deliver_email":
      case "deliver_telegram": {
        // Either delivery action uses the order's own channel; the other side is never contacted.
        const r = orderChannel(read.data) === "website" ? await delivery.sendFulfillmentEmail(data.order_id, "crm") : await delivery.sendTelegramDelivery(data.order_id, "crm");
        result = r.ok ? ok({ delivery: "sent" }) : { status: 409, body: { ok: false, error: "DELIVERY_FAILED", code: "DELIVERY_FAILED", message: "No delivery channel reached the customer.", reason: r.reason ?? "failed" } };
        break;
      }
    }
  } catch (error) { result = actionErrorResult(error); }
  await resync(data.order_id, read.data.customer_external_id);
  return result;
}

export async function adjustWallet(input: { customer_id: string; amount_usd: number; reason: string }): Promise<ActionResult> {
  const profile = await db.from("profiles").select("id,telegram_user_id").eq("id", input.customer_id).maybeSingle();
  if (!profile.data) return fail(404, "CUSTOMER_NOT_FOUND", "Wallets belong to bot members.");
  const amount = Math.round(Math.abs(input.amount_usd) * 100) / 100;
  if (amount <= 0) return fail(400, "INVALID_AMOUNT");
  if (input.amount_usd > 0) {
    const r = await db.rpc("wallet_credit", { _profile_id: profile.data.id, _amount: amount, _kind: "adjustment", _note: `CRM: ${input.reason}`, _actor: "crm" });
    if (r.error) return fail(500, "WALLET_UPDATE_FAILED");
  } else {
    const r = await db.rpc("shop_admin_wallet_deduct", { _profile: profile.data.id, _amount: amount, _note: `CRM: ${input.reason}` });
    if (r.error) return fail(500, "WALLET_UPDATE_FAILED");
    if (r.data !== true) return fail(409, "INSUFFICIENT_BALANCE", "The wallet balance cannot go below 0.");
  }
  const w = await db.from("wallets").select("balance_usd").eq("profile_id", profile.data.id).maybeSingle();
  const balance = Number(w.data?.balance_usd ?? 0);
  let telegram = "no_telegram";
  if (profile.data.telegram_user_id) telegram = await sendTelegram(profile.data.telegram_user_id, `<b>Wallet ${input.amount_usd > 0 ? "credited" : "debited"}</b>\n${input.amount_usd > 0 ? "+" : "−"}$${amount.toFixed(2)}\nReason: ${esc(input.reason)}\nNew balance: $${balance.toFixed(2)}`);
  await db.from("activity_logs").insert({ module: "wallet", action: "CRM wallet adjustment", status: "success", user_id: profile.data.id, actor: "crm", details: `${input.amount_usd > 0 ? "+" : "-"}${amount.toFixed(2)} USD — ${input.reason}` });
  await resync(null, profile.data.id);
  return ok({ balance_usd: balance, telegram });
}
