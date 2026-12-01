export const DEFAULT_STUDENT_COUPON_CODE = "FOXGEN STUDENT";
type StudentCoupon = { id: string; code: string; active: boolean; starts_at: string | null; ends_at: string | null };
const plainCode = (code: string) => code.replace(/\s+/g, "").toUpperCase();
/** The coupon the owner marked as the student voucher in Admin Coupons ("none" = switched off); before any choice, the original student code. */
export function studentCouponOf<T extends StudentCoupon>(coupons: T[], chosenId: string | null | undefined): T | null {
  if (chosenId === "none") return null;
  return (chosenId ? coupons.find(c => c.id === chosenId) : coupons.find(c => plainCode(c.code) === plainCode(DEFAULT_STUDENT_COUPON_CODE))) ?? null;
}
/** Students only ever see a voucher that works right now: enabled and inside its dates. */
export function liveStudentCoupon<T extends StudentCoupon>(coupons: T[], chosenId: string | null | undefined, now = new Date()): T | null {
  const c = studentCouponOf(coupons, chosenId);
  if (!c || !c.active) return null;
  if (c.starts_at && new Date(c.starts_at) > now) return null;
  if (c.ends_at && new Date(c.ends_at) < now) return null;
  return c;
}
type AccountOrder = { channel: string; customer_user_id: string | null; status: string; currency: string; total: number | null };
export function accountOrderSummary(orders: AccountOrder[], userId: string) {
  const own = orders.filter(o => o.channel === "website" && o.customer_user_id === userId);
  const paid = own.filter(o => ["payment_confirmed", "awaiting_fulfillment", "delivered"].includes(o.status));
  const totals: Record<string, number> = {};
  for (const order of paid) totals[order.currency] = (totals[order.currency] ?? 0) + Number(order.total);
  return { orderCount: own.length, paidCount: paid.length, deliveredCount: own.filter(o => o.status === "delivered").length,
    spending: Object.entries(totals).sort(([a], [b]) => a.localeCompare(b)).map(([currency, amount]) => ({ currency, amount: Math.round(amount * 100) / 100 })) };
}