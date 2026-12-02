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

export async function shopRejectOrder(data: { id: string; reason: string }, actor: "admin" | "crm" = "admin") {
    const { db, logActivity } = await import("@/lib/hub.server");
    const { notifyBuyerTelegram } = await import("@/lib/shop.server");
    const { data: order } = await db.from("shop_orders").select("*").eq("id", data.id).maybeSingle();
    if (!order) throw new Error("ORDER_NOT_FOUND");
    // Locked transition: releases stock, refunds wallet payments, releases the coupon and writes the audit event.
    const result=await db.rpc("shop_transition_order",{_id:data.id,_to:"rejected",_actor:actor,_reason:data.reason});
    if(result.error)throw new Error(result.error.message);
    await logActivity("shop", "Payment rejected", "warning", `${order.order_number} — ${data.reason}`);
    await notifyBuyerTelegram(
      data.id,
      `Your order ${order.order_number} could not be confirmed.\nReason: ${data.reason}\nIf you believe this is a mistake, contact support with your transaction reference.`,
      "payment_rejected",
    );
    return { ok: true };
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
