import { z } from "zod";

const schema = z.object({
  items: z.array(z.object({ id: z.string().uuid(), quantity: z.number().int().min(1).max(100) })).min(1).max(50),
  paymentMethodId: z.string().uuid(), checkoutKey: z.string().uuid(), couponCode: z.string().max(40).optional(),
});
export type PendingCart = z.infer<typeof schema>;
const key = (userId: string) => `foxy:pending-cart:${userId}`;
export function parsePendingCart(text: string | null): PendingCart | null {
  try { return schema.parse(JSON.parse(text ?? "null")); } catch { return null; }
}
export function readPendingCart(userId: string) {
  return parsePendingCart(window.sessionStorage.getItem(key(userId)));
}
export function savePendingCart(userId: string, pending: PendingCart | null) {
  if (pending) window.sessionStorage.setItem(key(userId), JSON.stringify(pending));
  else window.sessionStorage.removeItem(key(userId));
}