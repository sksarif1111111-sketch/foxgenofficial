export async function shopApproveOrder(data: { id: string; notes?: string; send?: boolean; quiet?: boolean }, actor: "admin" | "crm" = "admin") {
    const { db, logActivity } = await import("@/lib/hub.server");
    const { notifyBuyerTelegram, sendFulfillmentEmail, sendTelegramDelivery } = await import("@/lib/shop.server");
    const { data: found } = await db.from("shop_orders").select("*").eq("id", data.id).maybeSingle();
    if (!found) throw new Error("ORDER_NOT_FOUND");
    let order = found;
    const { orderChannel } = await import("@/lib/order-channel");
    const isTelegram = orderChannel(order) === "telegram";
    // Telegram never uses the email step: an older order still parked there returns to review before approval.
    if (isTelegram && order.status === "awaiting_email" && !order.confirmed_at && !order.stock_consumed) {
      const back = await db.rpc("shop_transition_order", { _id: order.id, _to: "under_review", _actor: actor, _reason: "Telegram orders are delivered in chat" });
      if (back.error) throw new Error(back.error.message);
      order = { ...order, status: "under_review" };
    }
    // When delivery follows in the same action, the buyer gets the delivery and thank-you only.
    const announce = !data.send && !data.quiet;

    if (!order.stock_consumed) {
      // Approval is only legal from review; the locked database transition also confirms payment and consumes stock.
      if (!["under_review", "payment_submitted"].includes(order.status)) {
        if (!data.send) throw new Error("ORDER_STATE_CONFLICT: This order is not waiting for payment approval.");
      } else {
        const moved = await db.rpc("shop_transition_order", { _id: data.id, _to: "awaiting_fulfillment", _actor: actor, _reason: data.notes ?? "", _patch: { event: "payment_confirmed", ...(data.notes ? { review_notes: data.notes } : {}) } });
        if (moved.error) throw new Error(moved.error.message);
        await logActivity("shop", "Payment approved", "success", order.order_number);
        if (announce) await notifyBuyerTelegram(data.id, "Payment successful. Please wait while we prepare your access. We will notify you when your access is ready.", "payment_approved");
      }
    }

    if (data.send) {
      const channels: Record<string, string> = {};
      // Channel isolation: a website order is emailed, a bot order goes to its own chat; never both.
      if (!isTelegram) {
        const result = await sendFulfillmentEmail(data.id, actor);
        channels['email'] = result.ok ? 'sent' : result.reason ?? 'email_send_failed';
      } else {
        const result = await sendTelegramDelivery(data.id, actor);
        channels['telegram'] = result.ok ? 'sent' : result.reason ?? 'telegram_send_failed';
      }
      const sent = Object.values(channels).includes('sent');
      if (!sent && !order.stock_consumed && isTelegram && channels['telegram'] !== 'blocked') await notifyBuyerTelegram(data.id, "Payment successful. Please wait while we prepare your access. We will notify you when your access is ready.", "payment_approved").catch(() => undefined);
      return { ok: sent, delivery: sent ? 'sent' : 'delivery_failed', channels };
    }
    return { ok: true, delivery: "pending" };
}

/** Only the keys of the order's own channel: `{ telegram }` for bot orders, `{ email, account }` for website orders. */
export type RejectDelivery = Record<string, boolean | string>;

/** Reject an order whose payment is still unconfirmed, then tell the buyer on their own channel. */
export async function shopRejectOrder(data: { id: string; reason: string }, actor: "admin" | "crm" = "admin"): Promise<{ ok: true; status: "rejected"; delivery: RejectDelivery; already_rejected?: true }> {
    const { db, logActivity } = await import("@/lib/hub.server");
    const { notifyBuyerTelegram, orderEvent } = await import("@/lib/shop.server");
    const { canRejectOrder } = await import("@/lib/crm-action-policy");
    const { data: order } = await db.from("shop_orders").select("id,order_number,status,channel,telegram_user_id,customer_user_id,delivery_emails,activation_email,confirmed_at,stock_consumed").eq("id", data.id).maybeSingle();
    if (!order) throw new Error("ORDER_NOT_FOUND");
    // A retry after the order was already rejected answers the same result without notifying the buyer twice.
    const { orderChannel, deliveryReceipt, emailOutcome } = await import("@/lib/order-channel");
    const channel = orderChannel(order);
    if (order.status === "rejected") return { ok: true, status: "rejected", delivery: deliveryReceipt(channel, { telegram: false, email: emailOutcome(false, "already_notified"), account: false }), already_rejected: true };
    if (!canRejectOrder(order)) throw new Error("ORDER_STATE_CONFLICT: only orders with unconfirmed payment can be rejected");
    // Locked transition: releases stock, refunds wallet payments, releases the coupon, stores the reason and writes the audit event.
    const result = await db.rpc("shop_transition_order", { _id: data.id, _to: "rejected", _actor: actor, _reason: data.reason });
    if (result.error) throw new Error(result.error.message);
    await logActivity("shop", "Payment rejected", "warning", `${order.order_number} — ${data.reason}`);

    let delivery: RejectDelivery;
    const notes: string[] = [];
    if (channel === "telegram") {
      // Bot orders are told in the buyer's own chat only; no email is involved.
      const { telegramRejectionText } = await import("@/lib/shop-fulfillment");
      const sent = await notifyBuyerTelegram(order.id, telegramRejectionText(order.order_number, data.reason), "payment_rejected").catch(() => ({ ok: false, reason: "telegram_failed" }));
      delivery = deliveryReceipt(channel, { telegram: sent.ok });
      notes.push(`telegram=${sent.ok ? "sent" : sent.reason ?? "failed"}`);
    } else {
      // Website orders are told by email and in the account only; Telegram is never contacted.
      let email = order.activation_email?.trim() || order.delivery_emails?.split(",")[0]?.trim() || null;
      if (!email && order.customer_user_id) email = (await db.from("shop_customer_accounts").select("email").eq("user_id", order.customer_user_id).maybeSingle()).data?.email ?? null;
      const { sendStoreEmail } = await import("@/lib/store-email.server");
      const outcome = email ? await sendStoreEmail("order-rejected", email, { orderNumber: order.order_number, reason: data.reason }, `order-rejected-${order.id}`) : "no_email";
      notes.push(`email=${outcome}`);
      let account = false;
      if (order.customer_user_id) {
        const notice = await db.from("customer_notices").insert({ user_id: order.customer_user_id, title: `Order ${order.order_number} was cancelled`, body: `Reason: ${data.reason}`, order_id: order.id });
        account = !notice.error;
      }
      notes.push(`account=${account ? "sent" : "none"}`);
      delivery = deliveryReceipt(channel, { email: emailOutcome(outcome === "sent", outcome), account });
    }
    await orderEvent(order.id, "rejection_notified", actor, notes.join(", "));
    return { ok: true, status: "rejected", delivery };
}

export async function shopRequestInfo(data: { id: string; message: string }, actor: "admin" | "crm" = "admin") {
    const { db } = await import("@/lib/hub.server");
    const { orderEvent, notifyBuyerTelegram } = await import("@/lib/shop.server");
    const { data: order } = await db.from("shop_orders").select("order_number").eq("id", data.id).maybeSingle();
    if (!order) throw new Error("ORDER_NOT_FOUND");
    await db
      .from("shop_orders")
      .update({ info_request: data.message, updated_at: new Date().toISOString() })
      .eq("id", data.id);
    await orderEvent(data.id, "info_requested", actor, data.message);
    await notifyBuyerTelegram(
      data.id,
      `We need a little more information for order ${order.order_number}:\n${data.message}`,
      "info_requested",
    );
    return { ok: true };
}

export async function shopAddFulfillment(data: { id: string; kind: "link" | "code" | "instructions"; content: string }, actor: "admin" | "crm" = "admin") {
    const { db } = await import("@/lib/hub.server");
    const { orderEvent } = await import("@/lib/shop.server");
    const { data: order } = await db.from("shop_orders").select("id").eq("id", data.id).maybeSingle();
    if (!order) throw new Error("ORDER_NOT_FOUND");
    const { error } = await db.from("shop_fulfillments").insert({ order_id: data.id, kind: data.kind, content: data.content });
    if (error) throw new Error("Could not save delivery material.");
    await orderEvent(data.id, "fulfillment_added", actor, data.kind);
    return { ok: true };
}
