import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const cartInput = z.object({
  items: z.array(z.object({ id: z.string().uuid(), quantity: z.number().int().min(1).max(100) })).min(1).max(50)
    .refine(items => new Set(items.map(i => i.id)).size === items.length, "Duplicate cart product"),
  paymentMethodId: z.string().uuid(),
  couponCode: z.string().trim().max(40).optional(),
  checkoutKey: z.string().uuid(),
  create: z.boolean(),
});

export type CartQuote = { subtotal: number; discount: number; total: number; currency: string; coupon_code: string | null };
export type CartOrder = CartQuote & { id: string; order_number: string; payment_recipient: string | null; status: string };

export const customerCartCheckout = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => cartInput.parse(input))
  .handler(async ({ data, context }): Promise<{ quote: CartQuote; order: CartOrder | null }> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const identity = await supabaseAdmin.auth.admin.getUserById(context.userId);
    if (identity.error || !identity.data.user?.email_confirmed_at) throw new Error("Verify your email before ordering.");
    const { db } = await import("./hub.server");
    const result = await db.rpc("shop_checkout_cart", {
      _input: { items: data.items, paymentMethodId: data.paymentMethodId, couponCode: data.couponCode ?? null,
        customerUserId: context.userId, customerName: identity.data.user.email ?? null,
        checkoutKey: `cart:${context.userId}:${data.checkoutKey}` },
      _create: data.create,
    });
    if (result.error || !result.data) throw new Error(result.error?.message ?? "Could not check out your cart.");
    const quote = result.data as unknown as CartQuote;
    return { quote, order: data.create ? result.data as unknown as CartOrder : null };
  });