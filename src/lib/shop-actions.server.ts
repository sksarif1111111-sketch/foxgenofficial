export async function shopApproveOrder(data: { id: string; notes?: string; send?: boolean; quiet?: boolean }, actor: "admin" | "crm" = "admin") {
    const { db, logActivity } = await import("@/lib/hub.server");
    const { notifyBuyerTelegram, sendFulfillmentEmail, orderRequiresEmail, sendTelegramDelivery } = await import("@/lib/shop.server");
    const { data: found } = await db.from("shop_orders").select("*").eq("id", data.id).maybeSingle();
    if (!found) throw new Error("ORDER_NOT_FOUND");
    let order = found;
    const isTelegram = order.channel === "telegram";
    // Telegram never uses the email step: an older order still parked there returns to review before approval.
    if (isTelegram && order.status === "awaiting_email" && !order.confirmed_at && !order.stock_consumed) {
      const back = await db.rpc("shop_transition_order", { _id: order.id, _to: "under_review", _actor: actor, _reason: "Telegram orders are delivered in chat" });
      if (back.error) throw new Error(back.error.message);
      order = { ...order, status: "under_review" };
    }
    const requiresEmail = !isTelegram && await orderRequiresEmail(order);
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
      if (!isTelegram && (order.delivery_emails || requiresEmail)) {
        const result = await sendFulfillmentEmail(data.id, actor);
        channels['email'] = result.ok ? 'sent' : result.reason ?? 'email_send_failed';
      }
      if (order.telegram_user_id) {
        const result = await sendTelegramDelivery(data.id, actor);
        channels['telegram'] = result.ok ? 'sent' : result.reason ?? 'telegram_send_failed';
      }
      const sent = Object.values(channels).includes('sent');
      if (!sent && !order.stock_consumed && order.telegram_user_id && channels['telegram'] !== 'blocked') await notifyBuyerTelegram(data.id, "Payment successful. Please wait while we prepare your access. We will notify you when your access is ready.", "payment_approved").catch(() => undefined);
      return { ok: sent, delivery: sent ? 'sent' : 'delivery_failed', channels };
    }
    return { ok: true, delivery: "pending" };
}

export type RejectDelivery = { telegram: boolean; email: boolean };

/** Reject an order whose payment is still unconfirmed, then tell the buyer on their own channel. */
export async function shopRejectOrder(data: { id: string; reason: string }, actor: "admin" | "crm" = "admin"): Promise<{ ok: true; status: "rejected"; delivery: RejectDelivery; already_rejected?: true }> {
    const { db, logActivity } = await import("@/lib/hub.server");
    const { notifyBuyerTelegram, orderEvent } = await import("@/lib/shop.server");
    const { canRejectOrder } = await import("@/lib/crm-action-policy");
    const { data: order } = await db.from("shop_orders").select("id,order_number,status,channel,telegram_user_id,customer_user_id,delivery_emails,activation_email,confirmed_at,stock_consumed").eq("id", data.id).maybeSingle();
    if (!order) throw new Error("ORDER_NOT_FOUND");
    // A retry after the order was already rejected answers the same result without notifying the buyer twice.
    if (order.status === "rejected") return { ok: true, status: "rejected", delivery: { telegram: false, email: false }, already_rejected: true };
    if (!canRejectOrder(order)) throw new Error("ORDER_STATE_CONFLICT: only orders with unconfirmed payment can be rejected");
    // Locked transition: releases stock, refunds wallet payments, releases the coupon, stores the reason and writes the audit event.
    const result = await db.rpc("shop_transition_order", { _id: data.id, _to: "rejected", _actor: actor, _reason: data.reason });
    if (result.error) throw new Error(result.error.message);
    await logActivity("shop", "Payment rejected", "warning", `${order.order_number} — ${data.reason}`);

    const delivery: RejectDelivery = { telegram: false, email: false };
    const notes: string[] = [];
    if (order.channel === "telegram") {
      // Bot orders are told in the buyer's own chat only; no email is involved.
      const { telegramRejectionText } = await import("@/lib/shop-fulfillment");
      const sent = await notifyBuyerTelegram(order.id, telegramRejectionText(order.order_number, data.reason), "payment_rejected").catch(() => ({ ok: false, reason: "telegram_failed" }));
      delivery.telegram = sent.ok;
      notes.push(`telegram=${sent.ok ? "sent" : sent.reason ?? "failed"}`);
    } else {
      let email = order.activation_email?.trim() || order.delivery_emails?.split(",")[0]?.trim() || null;
      if (!email && order.customer_user_id) email = (await db.from("shop_customer_accounts").select("email").eq("user_id", order.customer_user_id).maybeSingle()).data?.email ?? null;
      if (email) {
        try {
          const { sendTemplateEmail } = await import("@/lib/email-templates/send-email");
          const r = await sendTemplateEmail("order-rejected", email, { templateData: { orderNumber: order.order_number, reason: data.reason }, idempotencyKey: `order-rejected-${order.id}` });
          delivery.email = r.sent;
          notes.push(`email=${r.sent ? "sent" : r.reason}`);
        } catch (e) {
          console.error("rejection email failed", e instanceof Error ? e.message : e);
          notes.push("email=failed");
        }
      } else notes.push("email=no_email");
      if (order.customer_user_id) {
        await db.from("customer_notices").insert({ user_id: order.customer_user_id, title: `Order ${order.order_number} was cancelled`, body: `Reason: ${data.reason}`, order_id: order.id });
      }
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
