import { db } from "@/lib/hub.server";
import { couponErrorMessage } from "@/lib/coupons";

export type CouponQuote = { ok: true; code: string; type: string; value: number; discount: number; subtotal: number; total: number; currency: string } | { ok: false; error: string };

/** Preview of a coupon for one product line. Ordering re-validates under lock inside shop_create_order_atomic. */
export async function quoteCoupon(input: { code: string; productId: string; quantity: number; channel: "website" | "telegram"; currency: "USDT" | "INR" | string; customerKey: string | null }): Promise<CouponQuote> {
  const product = await db.from("products").select("price_usdt,price_inr").eq("id", input.productId).maybeSingle();
  if (product.error || !product.data) return { ok: false, error: "Product unavailable." };
  let unit = input.currency === "INR" ? product.data.price_inr : product.data.price_usdt;
  if (input.currency === "INR" && unit == null && product.data.price_usdt != null) {
    const rate = await db.rpc("shop_inr_rate");
    unit = Math.round(product.data.price_usdt * Number(rate.data ?? 100) * 100) / 100;
  }
  if (unit == null || unit <= 0) return { ok: false, error: "Price unavailable." };
  const subtotal = Math.round(unit * input.quantity * 100) / 100;
  const r = await db.rpc("shop_coupon_evaluate", { _code: input.code, _product_id: input.productId, _channel: input.channel, _currency: input.currency, _subtotal: subtotal, _customer_key: input.customerKey ?? "" });
  if (r.error) return { ok: false, error: couponErrorMessage(r.error.message) ?? "Could not check this coupon." };
  const d = r.data as Record<string, unknown>;
  return { ok: true, code: String(d["code"]), type: String(d["type"]), value: Number(d["value"]), discount: Number(d["discount"]), subtotal, total: Number(d["total"]), currency: input.currency };
}

export async function botCouponChoice(profileId: string) {
  const r = await db.from("shop_bot_coupon_choices").select("code").eq("profile_id", profileId).maybeSingle();
  return r.data?.code ?? null;
}
export async function setBotCouponChoice(profileId: string, code: string | null) {
  if (!code) { await db.from("shop_bot_coupon_choices").delete().eq("profile_id", profileId); return; }
  await db.from("shop_bot_coupon_choices").upsert({ profile_id: profileId, code, updated_at: new Date().toISOString() });
}
