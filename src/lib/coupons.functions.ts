import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireAdminPassword } from "@/lib/admin-access.middleware";

export const customerQuoteCoupon = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((v: unknown) => z.object({ code: z.string().trim().min(1).max(40), productId: z.string().uuid(), quantity: z.number().int().min(1).max(50), currency: z.enum(["USDT", "INR"]) }).parse(v))
  .handler(async ({ data, context }) => {
    const { quoteCoupon } = await import("./coupons.server");
    return quoteCoupon({ ...data, channel: "website", customerKey: `user:${context.userId}` });
  });

export type AdminCoupon = {
  id: string; code: string; aliases: string[]; description: string | null; discount_type: "percent" | "fixed"; value: number;
  min_order_usd: number; max_discount_usd: number | null; starts_at: string | null; ends_at: string | null;
  max_total_uses: number | null; per_customer_limit: number | null; product_ids: string[]; channels: string[]; active: boolean;
  uses: number; discount_given: { currency: string; amount: number }[];
};

export const adminCoupons = createServerFn({ method: "POST" }).middleware([requireAdminPassword]).handler(async (): Promise<AdminCoupon[]> => {
  const { db } = await import("./hub.server");
  const [c, r] = await Promise.all([
    db.from("shop_coupons").select("*").order("created_at", { ascending: false }).limit(500),
    db.from("shop_coupon_redemptions").select("coupon_id,currency,amount").limit(10000),
  ]);
  if (c.error) throw new Error("Could not load coupons.");
  return (c.data ?? []).map((row) => {
    const mine = (r.data ?? []).filter((x) => x.coupon_id === row.id);
    const totals = new Map<string, number>();
    for (const x of mine) totals.set(x.currency, (totals.get(x.currency) ?? 0) + Number(x.amount));
    return { ...row, discount_type: row.discount_type as "percent" | "fixed", value: Number(row.value), min_order_usd: Number(row.min_order_usd), max_discount_usd: row.max_discount_usd == null ? null : Number(row.max_discount_usd), uses: mine.length, discount_given: [...totals].map(([currency, amount]) => ({ currency, amount: Math.round(amount * 100) / 100 })) };
  });
});

const couponInput = z.object({
  id: z.string().uuid().optional(),
  code: z.string().trim().min(2).max(40),
  aliases: z.array(z.string().trim().min(2).max(40)).max(10).default([]),
  description: z.string().trim().max(200).nullable().default(null),
  discount_type: z.enum(["percent", "fixed"]),
  value: z.number().positive().max(100000),
  min_order_usd: z.number().min(0).default(0),
  max_discount_usd: z.number().positive().nullable().default(null),
  starts_at: z.string().datetime().nullable().default(null),
  ends_at: z.string().datetime().nullable().default(null),
  max_total_uses: z.number().int().positive().nullable().default(null),
  per_customer_limit: z.number().int().positive().nullable().default(null),
  product_ids: z.array(z.string().uuid()).max(500).default([]),
  channels: z.array(z.enum(["website", "telegram"])).min(1),
  active: z.boolean(),
}).refine((v) => v.discount_type !== "percent" || v.value <= 100, { message: "A percent discount cannot be more than 100." });

export const adminSaveCoupon = createServerFn({ method: "POST" }).middleware([requireAdminPassword])
  .inputValidator((v: unknown) => couponInput.parse(v))
  .handler(async ({ data }) => {
    const { db } = await import("./hub.server");
    const { id, ...row } = data;
    const payload = { ...row, updated_at: new Date().toISOString() };
    const r = id ? await db.from("shop_coupons").update(payload).eq("id", id) : await db.from("shop_coupons").insert(payload);
    if (r.error) throw new Error(r.error.code === "23505" ? "A coupon with this code already exists." : "Could not save the coupon.");
    return { ok: true };
  });

export const adminToggleCoupon = createServerFn({ method: "POST" }).middleware([requireAdminPassword])
  .inputValidator((v: unknown) => z.object({ id: z.string().uuid(), active: z.boolean() }).parse(v))
  .handler(async ({ data }) => {
    const { db } = await import("./hub.server");
    const r = await db.from("shop_coupons").update({ active: data.active, updated_at: new Date().toISOString() }).eq("id", data.id);
    if (r.error) throw new Error("Could not update the coupon.");
    return { ok: true };
  });
