import { requireAdminPassword } from "@/lib/admin-access.middleware";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { walletReviewSchema, walletDeductSchema } from "./wallet-topup.contract";
import { parseProductInput, publishedStatus } from "./product-form";
import { quickProductInput, quickPublished, quickInrPrice } from "./quick-product";

const idInput = z.object({ id: z.string().uuid() });

/* --------------------------------- Buying --------------------------------- */

export type BuyingSummary = {
  deliverySlaMinutes: number;
  inrPerUsd: number;
  crmSync: { configured: boolean; lastSuccess: string | null; pending: number; stuck: number };
  ordersOverdue: number;
  deliveryDeadlines: string[];
  pendingReview: number;
  awaitingEmail: number;
  awaitingDelivery: number;
  completed: number;
  rejected: number;
  revenue: Array<{ currency: string; total: number }>;
  operations: ReturnType<typeof import('./admin-dashboard.metrics').operationalMetrics>;
};

/** System health (backend data only): outbox, delivery jobs, webhook errors, cron runs, email and storage readiness. */
export const shopSystemHealth = createServerFn({ method: "POST" }).middleware([requireAdminPassword]).handler(async () => {
  const { systemHealth } = await import("@/lib/system-health.server");
  return systemHealth();
});

export const shopSummary = createServerFn({ method: "POST" }).middleware([requireAdminPassword]).handler(async (): Promise<BuyingSummary> => {
  const { db, getSettings } = await import("@/lib/hub.server");
  const { deliverySlaMinutes: parseSla, deliveryClock } = await import("@/lib/shop-fulfillment");
  const { crmSyncStatus } = await import("@/lib/shop-crm.server");
  const { operationalMetrics, kolkataPeriods } = await import('./admin-dashboard.metrics');
  const [settings, crmSync] = await Promise.all([getSettings(), crmSyncStatus()]);
  const deliverySlaMinutes = parseSla(settings["shop_delivery_sla_minutes"]);
  const rows: Array<{ status: string; currency: string; total: number | null; stars_total: number | null; confirmed_at: string | null; delivered_at: string | null; created_at: string }> = [];
  for (let offset = 0; ; offset += 1000) {
    const result = await db.from("shop_orders").select("status,currency,total,stars_total,confirmed_at,delivered_at,created_at").order("id").range(offset, offset + 999);
    if (result.error) throw new Error("Could not load order summary.");
    rows.push(...(result.data ?? []));
    if ((result.data ?? []).length < 1000) break;
  }
  const walletRows: Array<{amount_usd:number;created_at:string}> = [];
  for(let offset=0;;offset+=1000){
    const result=await db.from('wallet_transactions').select('amount_usd,created_at').gte('created_at',kolkataPeriods().todayStart).order('id').range(offset,offset+999);
    if(result.error)throw new Error('Could not read wallet changes.');
    walletRows.push(...(result.data??[])); if((result.data?.length??0)<1000)break;
  }
  const revenueMap = new Map<string, number>();
  for (const row of rows) {
    if (!["payment_confirmed", "awaiting_fulfillment", "delivered"].includes(row.status)) continue;
    if (row.currency === "XTR") {
      revenueMap.set("XTR", (revenueMap.get("XTR") ?? 0) + Number(row.stars_total ?? 0));
    } else {
      revenueMap.set(row.currency, (revenueMap.get(row.currency) ?? 0) + Number(row.total ?? 0));
    }
  }
  return {
    operations: operationalMetrics(rows,walletRows),
    deliverySlaMinutes,
    inrPerUsd: Number(settings["inr_per_usd"] ?? 100) || 100,
    crmSync,
    deliveryDeadlines: rows.filter(r => ["payment_confirmed", "awaiting_fulfillment"].includes(r.status) && r.confirmed_at).map(r => String(r.confirmed_at)),
    ordersOverdue: rows.filter(r => deliveryClock(r, deliverySlaMinutes)?.overdue).length,
    pendingReview: rows.filter((r) => r.status === "under_review" || r.status === "payment_submitted").length,
    awaitingEmail: rows.filter((r) => r.status === "awaiting_email").length,
    awaitingDelivery: rows.filter((r) => r.status === "awaiting_fulfillment" || r.status === "payment_confirmed").length,
    completed: rows.filter((r) => r.status === "delivered").length,
    rejected: rows.filter((r) => r.status === "rejected").length,
    revenue: [...revenueMap.entries()].map(([currency, total]) => ({ currency, total })),
  };
});

export const shopOrders = createServerFn({ method: "POST" }).middleware([requireAdminPassword])
  .inputValidator((input: unknown) =>
    z
      .object({
        status: z.string().max(40).optional(),
        method: z.string().max(80).optional(),
        search: z.string().max(120).optional(),
        from: z.string().max(30).optional(),
        to: z.string().max(30).optional(),
      })
      .parse(input ?? {}),
  )
  .handler(async ({ data }) => {
    const { db } = await import("@/lib/hub.server");
    let query = db.from("shop_orders").select("*").order("created_at", { ascending: ['payment_submitted','under_review','overdue'].includes(data.status??'') }).limit(300);
    if (data.status === 'overdue') query = query.in('status',['payment_confirmed','awaiting_fulfillment']).lte('confirmed_at',new Date(Date.now()-30*60000).toISOString());
    else if (data.status && data.status !== "all") query = query.eq("status", data.status);
    if (data.method && data.method !== "all") query = query.eq("payment_method_name", data.method);
    if (data.from) query = query.gte("created_at", data.from);
    if (data.to) query = query.lte("created_at", `${data.to}T23:59:59Z`);
    const { data: orders, error } = await query;
    if(error)throw new Error("Could not load orders. Please retry.");
    let rows = orders ?? [];
    const search = (data.search ?? "").trim().toLowerCase();
    if (search) {
      rows = rows.filter((row) =>
        [row.order_number, row.delivery_emails, row.payment_reference, row.customer_name]
          .filter(Boolean)
          .some((value) => String(value).toLowerCase().includes(search)),
      );
    }
    const ids = rows.map((r) => r.id);
    const { data: items } = ids.length
      ? await db.from("shop_order_items").select("*").in("order_id", ids)
      : { data: [] as Array<Record<string, unknown>> };
    return rows.map((row) => ({
      ...row,
      total: row.total === null ? null : Number(row.total),
      items: (items ?? [])
        .filter((item) => item["order_id"] === row.id)
        .map((item) => ({
          product_name: String(item["product_name"]),
          quantity: Number(item["quantity"]),
          delivery_email: (item["delivery_email"] as string) ?? null,
        })),
    }));
  });

export const shopOrderDetail = createServerFn({ method: "POST" }).middleware([requireAdminPassword])
  .inputValidator((input: unknown) => idInput.parse(input))
  .handler(async ({ data }) => {
    const { db } = await import("@/lib/hub.server");
    const [{ data: order }, { data: items }, { data: events }, { data: fulfillments }, { data: jobs }] =
      await Promise.all([
        db.from("shop_orders").select("*").eq("id", data.id).maybeSingle(),
        db.from("shop_order_items").select("*").eq("order_id", data.id),
        db.from("shop_order_events").select("*").eq("order_id", data.id).order("created_at"),
        db.from("shop_fulfillments").select("*").eq("order_id", data.id).order("created_at"),
        db.from("shop_delivery_jobs").select("*").eq("order_id", data.id).order("created_at"),
      ]);
    if (!order) throw new Error("Order not found.");
    let telegram: { username: string | null; telegram_user_id: number | null } | null = null;
    if (order.profile_id) {
      const { data: profile } = await db
        .from("profiles")
        .select("telegram_username, telegram_user_id")
        .eq("id", order.profile_id)
        .maybeSingle();
      if (profile)
        telegram = { username: profile.telegram_username, telegram_user_id: profile.telegram_user_id };
    }
    return {
      order: { ...order, payment_evidence_url: /^(telegram-file|storage):/.test(order.payment_evidence_url ?? "") ? `/api/admin/payment-proof/${order.id}` : order.payment_evidence_url, total: order.total === null ? null : Number(order.total) },
      items: items ?? [],
      events: events ?? [],
      fulfillments: fulfillments ?? [],
      jobs: jobs ?? [],
      telegram,
    };
  });

export const shopApproveOrder = createServerFn({ method: "POST" }).middleware([requireAdminPassword])
  .inputValidator((input: unknown) =>
    z.object({ id: z.string().uuid(), notes: z.string().max(600).optional(), send: z.boolean().optional() }).parse(input),
  )
  .handler(async ({ data }) => {
    const actions = await import("@/lib/shop-actions.server");
    return actions.shopApproveOrder(data);
  });

export const shopRejectOrder = createServerFn({ method: "POST" }).middleware([requireAdminPassword])
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid(), reason: z.string().trim().min(3).max(600) }).parse(input))
  .handler(async ({ data }) => {
    const actions = await import("@/lib/shop-actions.server");
    return actions.shopRejectOrder(data);
  });

export const shopRequestInfo = createServerFn({ method: "POST" }).middleware([requireAdminPassword])
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid(), message: z.string().trim().min(3).max(600) }).parse(input))
  .handler(async ({ data }) => {
    const actions = await import("@/lib/shop-actions.server");
    return actions.shopRequestInfo(data);
  });

export const shopAddFulfillment = createServerFn({ method: "POST" }).middleware([requireAdminPassword])
  .inputValidator((input: unknown) =>
    z
      .object({
        id: z.string().uuid(),
        kind: z.enum(["link", "code", "instructions"]),
        content: z.string().trim().min(3).max(4000),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const actions = await import("@/lib/shop-actions.server");
    return actions.shopAddFulfillment(data);
  });

export const shopSendTelegramDelivery = createServerFn({ method: "POST" }).middleware([requireAdminPassword])
  .inputValidator((input: unknown) => idInput.parse(input))
  .handler(async ({ data }) => {
    const { sendTelegramDelivery } = await import("@/lib/shop.server");
    return sendTelegramDelivery(data.id);
  });

export const shopSendDelivery = createServerFn({ method: "POST" }).middleware([requireAdminPassword])
  .inputValidator((input: unknown) => idInput.parse(input))
  .handler(async ({ data }) => {
    const { sendFulfillmentEmail } = await import("@/lib/shop.server");
    const result = await sendFulfillmentEmail(data.id);
    return result;
  });

/* ----------------------------- Shop products ------------------------------ */

/** Says what stopped the save in the owner's words; the short name is automatic, so it is never their problem. */
const saveFailure = (code: string | undefined, verb: "save" | "create") => {
  if (code === "PGRST102" || code === "22P05" || code === "22021") return "One of the text boxes contains a broken symbol or emoji. Remove the unusual symbol and save again.";
  if (code === "23503") return "The chosen category no longer exists. Reload the page and save again.";
  if (code === "23514") return "One of the values is not allowed (for example the activation method). Check the Delivery section and save again.";
  return `Could not ${verb} this product right now. Nothing was changed; please try again.`;
};

const blank = (value: string | undefined | null) => {
  const trimmed = (value ?? "").trim();
  return trimmed ? trimmed : null;
};

export const shopAdminProducts = createServerFn({ method: "POST" }).middleware([requireAdminPassword]).handler(async () => {
  const { db, getSettings } = await import("@/lib/hub.server");
  const { shapeProduct } = await import("@/lib/shop.server");
  const { productSources } = await import("@/lib/admin-product-sources.server");
  const [settings, sources] = await Promise.all([getSettings(), productSources()]);
  const configuredRate = Number(settings["inr_per_usd"] ?? 100);
  const rate = Number.isFinite(configuredRate) && configuredRate >= 1 && configuredRate <= 10000 ? configuredRate : 100;
  const rows = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await db.from("products").select("*").order("shop_order").order("created_at").order("id").range(offset, offset + 999);
    if (error) throw new Error("Could not load products. Please retry.");
    rows.push(...(data ?? []).map(row => ({ ...row, ...sources.of(row), display_price_inr: shapeProduct(row, "website", rate).price_inr })));
    if ((data ?? []).length < 1000) return rows;
  }
});

/** Small published-only pages for the quick pricing/image editor. */
export const shopQuickProducts = createServerFn({ method: "POST" }).middleware([requireAdminPassword])
  .inputValidator((input: unknown) => z.object({ offset: z.number().int().min(0).max(100000).default(0) }).parse(input))
  .handler(async ({ data }) => {
    const { db, getSettings } = await import("@/lib/hub.server");
    const { productSources } = await import("@/lib/admin-product-sources.server");
    const { initialCustomPrices } = await import("./custom-reseller");
    const [settings, sources] = await Promise.all([getSettings(), productSources()]);
    const configuredRate = Number(settings["inr_per_usd"] ?? 100);
    const rate = Number.isFinite(configuredRate) && configuredRate >= 1 && configuredRate <= 10000 ? configuredRate : 100;
    const products = [];
    let offset = data.offset;
    while (products.length < 24) {
      const result = await db.from("products").select("id,name,logo_url,image_url,price_usdt,price_inr,markup_fixed,markup_fixed_inr,reseller_product_id,shop_published,status,supplier_removed,stock_mode,stock_quantity,availability")
        .eq("shop_published", true).neq("status", "archived").order("name").order("id").range(offset, offset + 23 - products.length);
      if (result.error) throw new Error("Could not load quick product prices. Retry.");
      if (!result.data?.length) break;
      products.push(...result.data.filter(quickPublished)); offset += result.data.length;
    }
    const ids = products.flatMap(row => row.reseller_product_id ? [row.reseller_product_id] : []);
    const costs = ids.length ? await db.from("crm_products").select("reseller_product_id,wholesale_price,reseller_currency").in("reseller_product_id", ids) : { data: [], error: null };
    if (costs.error) throw new Error("Could not load supplier costs. Retry.");
    const byId = new Map((costs.data ?? []).map(row => [row.reseller_product_id, row]));
    return {
      rows: products.map(row => {
        const source = byId.get(row.reseller_product_id);
        const cost = source?.wholesale_price;
        const converted = cost === null || cost === undefined ? null : initialCustomPrices(Number(cost), String(source?.reseller_currency ?? "USD"), rate);
        return { ...row, ...sources.of(row), cost_usd: converted?.usd ?? null, cost_inr: converted?.inr ?? null, inr_rate: rate };
      }),
      next: products.length === 24 ? offset : null,
    };
  });

/** Partial update: never sends a stale full product or changes publication/stock. */
export const shopQuickSaveProduct = createServerFn({ method: "POST" }).middleware([requireAdminPassword])
  .inputValidator((input: unknown) => quickProductInput.parse(input))
  .handler(async ({ data }) => {
    const { db, acquireLock, releaseLock, logActivity } = await import("@/lib/hub.server");
    if (!await acquireLock("reseller-catalogue:sync", 180000)) throw new Error("Supplier prices are updating. Please try Save again in a moment.");
    try {
      const current = await db.from("products").select("id,name,reseller_product_id,supplier_removed,price_usdt,price_inr,markup_fixed_inr").eq("id", data.id).maybeSingle();
      if (current.error || !current.data) throw new Error("Product not found. Reload the list.");
      const { id, ...fields } = data;
      const patch = { ...fields, updated_at: new Date().toISOString() };
      const pricesChanged = data.price_usdt !== undefined || data.price_inr !== undefined;
      if (pricesChanged && current.data.reseller_product_id && !current.data.supplier_removed) {
        const { ownerTypedPrice } = await import("./reseller-feeds.server");
        const usd = data.price_usdt ?? current.data.price_usdt;
        if (usd === null) throw new Error("Enter a USD selling price first.");
        const ownPrice = await ownerTypedPrice(current.data.reseller_product_id, Number(usd), quickInrPrice(current.data, data.price_inr));
        if (!ownPrice) throw new Error("Supplier cost is not known yet. Sync suppliers before setting a fixed profit.");
        Object.assign(patch, ownPrice);
      }
      const saved = await db.from("products").update(patch).eq("id", id).select("id,price_usdt,price_inr,logo_url,image_url,markup_fixed,markup_fixed_inr").single();
      if (saved.error || !saved.data) throw new Error("Could not save. Your changes are still here; try again.");
      await logActivity("shop", "Quick product pricing/images updated", "success", current.data.name);
      return { ok: true, product: saved.data };
    } finally { await releaseLock("reseller-catalogue:sync"); }
  });

export const shopSaveProduct = createServerFn({ method: "POST" }).middleware([requireAdminPassword])
  .inputValidator((input: unknown) => parseProductInput(input))
  .handler(async ({ data }) => {
    const { db, logActivity } = await import("@/lib/hub.server");
    const { id, announce, ...rest } = data;
    // Supplier-imported products have no slug; derive one so editing them can save.
    const base = rest.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 100) || "product";
    // The short name is automatic: keep the saved one, else build one, and replace it if another product has it.
    const freshSlug = () => `${base}-${crypto.randomUUID().slice(0, 8)}`;
    const slug = rest.slug || (id ? `${base}-${id.slice(0, 8)}` : freshSlug());
    const row = {
      ...rest,
      status: publishedStatus(rest.status, rest.shop_published),
      slug,
      emoji: blank(rest.emoji),
      short_description: blank(rest.short_description),
      description: blank(rest.description),
      terms: blank(rest.terms),
      image_url: blank(rest.image_url),
      logo_url: blank(rest.logo_url),
      featured: rest.featured ?? false,
      duration_label: blank(rest.duration_label),
      activation_method: rest.activation_method ?? null,
      delivery_time: blank(rest.delivery_time),
      requirements: rest.requirements ?? [],
      activation_steps: rest.activation_steps ?? [],
      important_notes: rest.important_notes ?? [],
      replacement_policy: blank(rest.replacement_policy),
      extra_sections: rest.extra_sections ?? [],
      renewal_interval: blank(rest.renewal_interval),
      installation_instructions: blank(rest.installation_instructions),
      private_delivery_notes: blank(rest.private_delivery_notes),
      download_url: blank(rest.download_url),
      credits_per_interval: rest.credits_per_interval ?? null,
      price_usdt: rest.price_usdt ?? null,
      price_inr: rest.price_inr ?? null,
      price_stars: rest.price_stars ?? null,
      stock_quantity: rest.stock_mode === "tracked" ? (rest.stock_quantity ?? 0) : null,
      // Only reseller products can be own stock; the database clears it on store products.
      own_stock: rest.own_stock ?? false,
      updated_at: new Date().toISOString(),
    };
    let savedId: string | null = id ?? null;
    let ownPrice: Awaited<ReturnType<typeof import("@/lib/reseller-feeds.server").ownerTypedPrice>> = null;
    if (id) {
      const { data: current } = await db.from("products").select("reseller_product_id, supplier_removed, price_usdt, price_inr").eq("id", id).maybeSingle();
      // Publishing a product whose reseller was removed means the owner sells it himself; otherwise it is hidden again at once.
      if (!row.own_stock && (row.shop_published || row.status === "active") && current?.reseller_product_id && current.supplier_removed && row.status !== "archived") row.own_stock = true;
      // A price typed here on a live reseller product is the owner's own price: remember it, or the next supplier check puts the old one back.
      const usdChanged = row.price_usdt !== null && Number(current?.price_usdt) !== row.price_usdt;
      const inrChanged = row.price_inr !== null && Number(current?.price_inr) !== row.price_inr;
      if (current?.reseller_product_id && !current.supplier_removed && row.price_usdt !== null && (usdChanged || inrChanged)) {
        const { ownerTypedPrice } = await import("@/lib/reseller-feeds.server");
        ownPrice = await ownerTypedPrice(current.reseller_product_id, row.price_usdt, inrChanged ? row.price_inr : null);
      }
    }
    if (id) {
      const saving = { ...row, ...(ownPrice ?? {}) };
      let { error } = await db.from("products").update(saving).eq("id", id);
      if (error?.code === "23505") ({ error } = await db.from("products").update({ ...saving, slug: freshSlug() }).eq("id", id));
      if (error) { console.error("Product update failed", error.code, error.message); throw new Error(saveFailure(error.code, "save")); }
    } else {
      const extra = { product_type: "digital", price: rest.price_usdt ?? 0, currency: "USDT", is_free: false };
      let { data: created, error } = await db.from("products").insert({ ...row, ...extra }).select("id").single();
      if (error?.code === "23505") ({ data: created, error } = await db.from("products").insert({ ...row, ...extra, slug: freshSlug() }).select("id").single());
      if (error || !created) { console.error("Product create failed", error?.code, error?.message); throw new Error(saveFailure(error?.code, "create")); }
      savedId = created.id;
    }
    await logActivity("shop", id ? "Shop product updated" : "Shop product added", "success", row.name);
    // A newly added product is announced to bot users once, after it is safely saved.
    let notice: { ok: true; audience: number; heldUntil: string | null } | { ok: false; reason: string } | null = null;
    if (announce && savedId) {
      const { queueProductAlert } = await import("@/lib/bot-alerts.server");
      notice = await queueProductAlert("product_new", savedId, "admin").catch(() => ({ ok: false as const, reason: "The product was saved, but the bot notification could not be queued." }));
    }
    if (notice?.ok) {
      const { startBotAlertSending } = await import("@/lib/bot-alerts.server");
      await startBotAlertSending();
    }
    return { ok: true, notice };
  });

export const shopDuplicateProduct = createServerFn({ method: "POST" }).middleware([requireAdminPassword])
  .inputValidator((input: unknown) => idInput.parse(input))
  .handler(async ({ data }) => {
    const { db } = await import("@/lib/hub.server");
    const { data: source } = await db.from("products").select("*").eq("id", data.id).maybeSingle();
    if (!source) throw new Error("Product not found.");
    const copy: Record<string, unknown> = { ...source };
    delete copy["id"];
    delete copy["created_at"];
    copy["name"] = `${source.name} (copy)`;
    copy["slug"] = `${source.slug ?? "product"}-copy-${Date.now().toString(36)}`;
    copy["shop_published"] = false;
    copy["status"] = "draft";
    const { error } = await db.from("products").insert(copy as never);
    if (error) throw new Error("Could not duplicate this product.");
    return { ok: true };
  });

export const shopSetProductState = createServerFn({ method: "POST" }).middleware([requireAdminPassword])
  .inputValidator((input: unknown) =>
    z
      .object({
        id: z.string().uuid(),
        shop_published: z.boolean().optional(),
        featured: z.boolean().optional(),
        status: z.enum(["active", "draft", "archived"]).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const { db, logActivity } = await import("@/lib/hub.server");
    const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (data.shop_published !== undefined) { patch["shop_published"] = data.shop_published; patch["review_pending"] = false; }
    if (data.featured !== undefined) patch["featured"] = data.featured;
    if (data.status) patch["status"] = data.status;
    // Bringing back a product whose reseller was removed makes it the owner's own stock, or it would be hidden again at once.
    if (data.shop_published === true || data.status === "active") {
      const { data: current } = await db.from("products").select("reseller_product_id, supplier_removed, status").eq("id", data.id).maybeSingle();
      if (current?.reseller_product_id && current.supplier_removed) patch["own_stock"] = true;
      // Publishing an archived product restores it; otherwise it would stay hidden from the store and bot.
      if (data.shop_published === true && !data.status && current?.status === "archived") patch["status"] = "active";
    }
    const { error } = await db.from("products").update(patch as never).eq("id", data.id);
    if (error) throw new Error("Could not update this product.");
    await logActivity("shop", "Product state changed", "success", `${data.id} ${JSON.stringify(patch)}`);
    return { ok: true };
  });

/** Clears new reseller products from the waiting box: publish them straight away, or keep them hidden. */
export const shopReviewNewProducts = createServerFn({ method: "POST" }).middleware([requireAdminPassword])
  .inputValidator((input: unknown) => z.object({ ids: z.array(z.string().uuid()).min(1).max(500), publish: z.boolean() }).parse(input))
  .handler(async ({ data }) => {
    const { db, logActivity } = await import("@/lib/hub.server");
    const { data: waiting, error: readError } = await db.from("products").select("id, price_usdt, price_inr").in("id", data.ids).eq("review_pending", true).eq("shop_published", false).neq("status", "archived").eq("supplier_removed", false);
    if (readError) throw new Error("Could not read the new products. Please retry.");
    const rows = waiting ?? [];
    if (!rows.length) return { ok: true, updated: 0 };
    const ids = rows.map((row) => row.id);
    const patch = { review_pending: false, updated_at: new Date().toISOString(), ...(data.publish ? { shop_published: true } : {}) };
    const { error } = await db.from("products").update(patch).in("id", ids).eq("review_pending", true);
    if (error) throw new Error("Could not update the new products. Please retry.");
    // The "New product" bot notice was skipped while the product was hidden; queue it now that it is live.
    if (data.publish) await db.from("reseller_notice_events").insert(rows.map((row) => ({ product_id: row.id, kind: "product_new", new_usd: row.price_usdt, new_inr: row.price_inr })));
    await logActivity("shop", data.publish ? "New products published" : "New products kept hidden", "success", `${ids.length} product(s)`);
    return { ok: true, updated: ids.length };
  });

/** Permanently deletes a product that has never been ordered; ordered products must be archived instead. */
export const shopDeleteProduct = createServerFn({ method: "POST" }).middleware([requireAdminPassword])
  .inputValidator((input: unknown) => idInput.parse(input))
  .handler(async ({ data }) => {
    const { db, logActivity } = await import("@/lib/hub.server");
    const { count, error: countError } = await db.from("shop_order_items").select("id", { count: "exact", head: true }).eq("product_id", data.id);
    if (countError) throw new Error("Could not check this product's orders.");
    const { data: row } = await db.from("products").select("name,reseller_product_id").eq("id", data.id).maybeSingle();
    if (row?.reseller_product_id || (count ?? 0) > 0) {
      const removed = await db.from("products").update({ supplier_removed: Boolean(row?.reseller_product_id), shop_published: false, status: "archived", availability: "out_of_stock", updated_at: new Date().toISOString() }).eq("id", data.id);
      if (removed.error) throw new Error("Could not remove this product.");
      await logActivity("shop", "Product removed", "warning", `${row?.name ?? data.id}; order history retained`);
      return { ok: true };
    }
    await db.from("store_offers").update({ product_id: null, status: "archived" }).eq("product_id", data.id);
    await db.from("product_prices").delete().eq("product_id", data.id);
    await db.from("product_files").delete().eq("product_id", data.id);
    const { error } = await db.from("products").delete().eq("id", data.id);
    if (error) throw new Error("Could not delete this product. Archive it instead.");
    await logActivity("shop", "Product deleted", "warning", row?.name ?? data.id);
    return { ok: true };
  });

/* --------------------------- Payment methods ------------------------------ */

export const shopPaymentMethods = createServerFn({ method: "POST" }).middleware([requireAdminPassword]).handler(async () => {
  const { db } = await import("@/lib/hub.server");
  const { data } = await db.from("payment_methods").select("*").order("display_order");
  return data ?? [];
});

export const shopSavePaymentMethod = createServerFn({ method: "POST" }).middleware([requireAdminPassword])
  .inputValidator((input: unknown) =>
    z
      .object({
        id: z.string().uuid().optional(),
        name: z.string().trim().min(1).max(80),
        provider: z.string().trim().min(1).max(40),
        currency: z.string().trim().min(1).max(10),
        channel: z.enum(["website", "telegram"]),
        network: z.string().trim().max(40).optional(),
        recipient: z.string().trim().max(200).optional(),
        recipient_label: z.string().trim().max(60).optional(),
        settlement_asset: z.string().trim().max(20).optional(),
        reference_label: z.string().trim().max(80).optional(),
        instructions: z.string().trim().max(1500).optional(),
        config: z.object({ account_name: z.string().max(120).optional(), recipient_name: z.string().max(120).optional(), qr_url: z.string().max(1000).optional() }).optional(),
        enabled: z.boolean(),
        display_order: z.number().int().min(0).max(999),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const { db, logActivity } = await import("@/lib/hub.server");
    const { id, ...rest } = data;
    const row = {
      ...rest,
      network: blank(rest.network),
      recipient: blank(rest.recipient),
      recipient_label: blank(rest.recipient_label),
      settlement_asset: blank(rest.settlement_asset),
      reference_label: blank(rest.reference_label),
      instructions: blank(rest.instructions),
      updated_at: new Date().toISOString(),
    };
    const { error } = id
      ? await db.from("payment_methods").update(row).eq("id", id)
      : await db.from("payment_methods").insert(row);
    if (error) throw new Error("Could not save this payment method.");
    await logActivity("payments", id ? "Payment method updated" : "Payment method added", "success", row.name);
    return { ok: true };
  });

/* --------------------- AI fulfillment email draft (admin) ------------------ */

export const shopDraftEmail = createServerFn({ method: "POST" }).middleware([requireAdminPassword])
  .inputValidator((input: unknown) => idInput.parse(input))
  .handler(async ({ data }) => {
    const { draftFulfillmentEmail } = await import("@/lib/shop.server");
    return await draftFulfillmentEmail(data.id);
  });

export const shopSaveEmailDraft = createServerFn({ method: "POST" }).middleware([requireAdminPassword])
  .inputValidator((input: unknown) =>
    z
      .object({
        id: z.string().uuid(),
        subject: z.string().trim().min(3).max(200),
        body: z.string().trim().min(10).max(8000),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const { saveFulfillmentEmailDraft } = await import("@/lib/shop.server");
    return await saveFulfillmentEmailDraft(data.id, data.subject, data.body);
  });

export const shopWalletAccounts = createServerFn({ method: "POST" }).middleware([requireAdminPassword])
  .inputValidator((input: unknown) => z.object({ search: z.string().trim().max(120).optional(), page:z.number().int().min(1).max(10000).optional() }).parse(input??{}))
  .handler(async ({ data }) => {
    const { db } = await import("@/lib/hub.server");
    const {matchesMemberSearch}=await import('./store-order.policy');
    const all=[];
    for(let start=0;;start+=500){
      const r=await db.from('profiles').select('id,first_name,last_name,telegram_username,telegram_user_id,member_number').order('created_at',{ascending:false}).order('id').range(start,start+499);
      if(r.error)throw new Error('Could not load wallet accounts.');
      all.push(...(r.data??[]));if((r.data?.length??0)<500)break;
    }
    const page=data.page??1;
    const profiles=all.filter(p=>matchesMemberSearch(p,data.search??'')).slice((page-1)*50,page*50);
    const ids = (profiles ?? []).map((p) => p.id);
    const { data: wallets } = ids.length
      ? await db.from("wallets").select("profile_id, balance_usd").in("profile_id", ids)
      : { data: [] as Array<Record<string, unknown>> };
    return (profiles ?? []).map((p) => ({
      id: p.id as string,
      member_number: p.member_number,
      name: [p.first_name, p.last_name].filter(Boolean).join(" ") || (p.telegram_username as string) || "Customer",
      username: (p.telegram_username as string) ?? null,
      telegram_user_id: p.telegram_user_id as number | null,
      balance: Number(
        (wallets ?? []).find((w) => w["profile_id"] === p.id)?.["balance_usd"] ?? 0,
      ),
    }));
  });

export const shopWalletTopUp = createServerFn({ method: "POST" }).middleware([requireAdminPassword])
  .inputValidator((input: unknown) =>
    z
      .object({
        profileId: z.string().uuid(),
        amount: z.number().positive().max(100000),
        note: z.string().trim().max(200).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const { db, logActivity } = await import("@/lib/hub.server");
    const { data: balance, error } = await db.rpc("wallet_credit", {
      _profile_id: data.profileId,
      _amount: data.amount,
      _kind: "topup",
      _note: data.note ?? "Added by admin",
      _order_id: undefined,
      _actor: "admin",
    });
    if (error) throw new Error("Could not add funds to this wallet.");
    await logActivity("shop", "Wallet funded", "success", `${data.amount.toFixed(2)} USD added`);
    return { balance: Number(balance) };
  });

export const shopWalletPendingTopUps = createServerFn({ method: "POST" }).middleware([requireAdminPassword]).handler(async () => {
  const { db } = await import("@/lib/hub.server");
  const { data, error } = await db.from("wallet_topup_requests").select("*").eq("status", "pending").order("created_at").limit(100);
  if (error) throw new Error("Could not load top ups.");
  const ids=[...new Set((data??[]).map(r=>r.profile_id))];
  const profiles=ids.length?await db.from('profiles').select('id,first_name,last_name,member_number,telegram_username').in('id',ids):{data:[],error:null};
  if(profiles.error)throw new Error('Could not read top-up members.');
  return (data??[]).map(r=>({...r,member:(profiles.data??[]).find(p=>p.id===r.profile_id)??null}));
});
export const shopWalletReviewTopUp = createServerFn({ method: "POST" }).middleware([requireAdminPassword])
  .inputValidator((input: unknown) => walletReviewSchema.parse(input)).handler(async ({ data }) => {
    const { db, logActivity } = await import("@/lib/hub.server");
    const result = await db.rpc("shop_review_wallet_topup", { _id: data.id, _approve: data.approve, _note: data.note, _credit_usd: data.creditUsd });
    if (!result.error) await (await import("@/lib/shop-crm.server")).kickCrmSync();
    if (result.error) throw new Error("Request is no longer pending, or a verified USD credit is required.");
    const record = result.data as { profile_id: string; amount: number; currency: string; credit_usd: number | null; balance: number | null };
    const { notifyWalletReview } = await import("@/lib/wallet-topup.server");
    let notified = false;
    try { notified = await notifyWalletReview(record.profile_id, data.approve ? `Payment of ${record.amount} ${record.currency} verified. Added $${record.credit_usd} USD / USDT to your wallet. Balance: $${record.balance}. Referral credits are separate.` : `Your wallet top up was rejected: ${data.note}`); } catch { /* Funding decision is already committed; never repeat credit. */ }
    await logActivity("wallet", data.approve ? "Top up approved" : "Top up rejected", notified ? "success" : "warning", `Request ${data.id}${notified ? "" : "; Telegram notification failed"}`);
    return { ok: true, notified };
  });
export const shopWalletDeduct = createServerFn({ method: "POST" }).middleware([requireAdminPassword])
  .inputValidator((input: unknown) => walletDeductSchema.parse(input)).handler(async ({ data }) => {
    const { db, logActivity } = await import("@/lib/hub.server");
    const result = await db.rpc("shop_admin_wallet_deduct", { _profile: data.profileId, _amount: data.amount, _note: data.note });
    if (result.error || !result.data) throw new Error("Insufficient balance or deduction could not be applied.");
    await logActivity("wallet", "Wallet deducted", "warning", `${data.amount} USD: ${data.note}`);
    return { ok: true };
  });

/* ---------------------------- Batch Paste & Setup --------------------------- */

export type SetupAllItem = { id: string; name: string; fields: string[] };
/** Runs the free parser over every product description and fills ONLY empty detail fields; never price or stock. */
export const shopSetupAllProducts = createServerFn({ method: "POST" })
  .middleware([requireAdminPassword])
  .inputValidator((d: unknown) => z.object({ apply: z.boolean() }).parse(d))
  .handler(async ({ data }): Promise<{ items: SetupAllItem[]; updated: number }> => {
    const { db } = await import("@/lib/hub.server");
    const { planSetupFill } = await import("@/lib/product-setup");
    const { data: rows, error } = await db.from("products").select("id,name,description,features,requirements,activation_steps,important_notes,extra_sections,duration_label,warranty_label,replacement_policy,delivery_time,activation_method,terms").neq("status", "archived").not("description", "is", null).limit(1000);
    if (error) throw new Error("Could not read products");
    const items: SetupAllItem[] = [];
    let updated = 0;
    for (const row of rows ?? []) {
      const patch = planSetupFill(row as Record<string, unknown>);
      const fields = Object.keys(patch);
      if (!fields.length) continue;
      items.push({ id: row.id, name: row.name, fields });
      if (data.apply) {
        const r = await db.from("products").update({ ...patch, updated_at: new Date().toISOString() } as never).eq("id", row.id);
        if (!r.error) updated++;
      }
    }
    return { items: items.slice(0, 200), updated };
  });
