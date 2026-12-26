import { useEffect, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { customerCartCheckout, type CartOrder, type CartQuote } from "@/lib/cart-checkout.functions";
import { customerCancelOrder, customerConfirmEmails, customerSubmitPayment } from "@/lib/customer-shop.functions";
import { consumeCartLine, type CartLine } from "@/lib/store-cart";
import type { ShopCatalog } from "@/lib/shop.functions";
import { paymentDisplayName, paymentReferenceLabel } from "@/lib/payment-display";
import { validDeliveryEmails } from "@/lib/store-order.policy";
import { canReviewCheckout } from "@/lib/store-order.policy";
import { cartTotal } from "@/lib/cart-total";
import { readPendingCart, savePendingCart, type PendingCart } from "@/lib/cart-checkout-retry";
import { useCustomerSession } from "./customer-session";
import { useCustomerSignIn } from "./customer-auth-dialog";
import { useCurrency } from "./currency-provider";
import { UpiQr } from "./upi-qr";
import { BinanceQr } from "./binance-qr";
import { ProofUpload, type ProofFile } from "./proof-upload";
import { SeasonCouponReminder } from "./season-coupon-reminder";

export type CartDraft = { order: CartOrder; lines: CartLine[]; method: ShopCatalog["methods"][number]; phase: "pay" | "email" | "done" };

export function CartCheckout({ catalog, lines, checking, draft, setDraft, close }: {
  catalog: ShopCatalog; lines: CartLine[]; checking: boolean; draft: CartDraft | null;
  setDraft: (value: CartDraft | null) => void; close: () => void;
}) {
  const { currency, inrRate } = useCurrency();
  const { user, ready } = useCustomerSession();
  const signIn = useCustomerSignIn();
  const [review, setReview] = useState(false);
  const [methodId, setMethodId] = useState("");
  const [coupon, setCoupon] = useState("");
  const [quote, setQuote] = useState<CartQuote | null>(null);
  const [reference, setReference] = useState("");
  const [proof, setProof] = useState<ProofFile | null>(null);
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState<PendingCart | null>(null);
  useEffect(() => { if (user) { try { setPending(readPendingCart(user.id)); } catch { setError("Allow tab storage to safely resume checkout."); } } }, [user]);
  const key = useRef("");
  const checkout = useServerFn(customerCartCheckout);
  const submit = useServerFn(customerSubmitPayment);
  const confirm = useServerFn(customerConfirmEmails);
  const cancel = useServerFn(customerCancelOrder);
  const queries = useQueryClient();
  const signature = JSON.stringify([lines, methodId, coupon]);
  const quotedSignature = useRef("");
  const methods = catalog.methods.filter(m => m.provider !== "wallet" && ["upi", "binance_id", "usdt_bep20"].includes(m.provider)
    && cartTotal(lines, catalog.products, m.currency, inrRate) !== null);
  const method = methods.find(m => m.id === methodId);
  const total = cartTotal(lines, catalog.products, currency, inrRate);
  const format = (amount: number, cur: string) => `${cur === "INR" ? "₹" : "$"}${amount.toFixed(2)}`;
  const action = useMutation({
    mutationFn: async (work: () => Promise<void>) => { setError(""); await work(); },
    onError: (e: Error) => setError(e.message),
    onSuccess: () => { void queries.invalidateQueries({ queryKey: ["cart-catalog"] }); void queries.invalidateQueries({ queryKey: ["my-orders"] }); },
  });
  const busy = action.isPending;
  const run = (work: () => Promise<void>) => { if (!busy) action.mutate(work); };
  const resetQuote = () => { setQuote(null); key.current = ""; };
  const clearPending = () => { if (user) savePendingCart(user.id, null); setPending(null); };
  const complete = () => { for (const line of draft?.lines ?? []) consumeCartLine(line.id, line.quantity); clearPending(); };

  if (draft) {
    const { order, method: paidMethod, phase } = draft;
    const label = paymentReferenceLabel(paidMethod);
    return <div className="space-y-4 border-t border-border pt-4">
      <p className="title-3">Order {order.order_number}</p>
      <ul className="space-y-2 body-6">{draft.lines.map(line => <li key={line.id}>{catalog.products.find(p => p.id === line.id)?.name ?? "Product"} × {line.quantity}</li>)}</ul>
      <div className="flex justify-between title-2"><span>Total</span><span>{format(order.total, order.currency)}</span></div>
      {phase === "pay" && <>
        <p className="body-6">One payment for all products · {paymentDisplayName(paidMethod)}</p>
        <p className="body-6 break-all">{order.payment_recipient}</p>
        {paidMethod.instructions && <p className="body-6 text-muted-foreground">{paidMethod.instructions}</p>}
        {paidMethod.provider === "upi" && order.payment_recipient && order.total > 0 && <UpiQr upiId={order.payment_recipient} name={paidMethod.account_name} amount={order.total} note={order.order_number} />}
        {paidMethod.provider === "binance_id" && order.payment_recipient && order.total > 0 && <BinanceQr recipient={order.payment_recipient} amount={order.total} currency={order.currency} />}
        <label className="block body-6">{label}<input className="mt-2 h-11 w-full rounded-lg border border-input bg-background px-3" value={reference} maxLength={200} onChange={e => setReference(e.target.value)} /></label>
        <ProofUpload value={proof} onChange={setProof} disabled={busy} />
        <p className="caption-3 text-muted-foreground">Payment is confirmed only after the owner reviews your proof.</p>
        <Button className="h-12 w-full" disabled={busy || reference.trim().length < 6 || !proof} onClick={() => run(async () => {
          if (!proof) return;
          await submit({ data: { orderId: order.id, reference, proofBase64: proof.base64 } });
          setDraft({ ...draft, phase: "email" }); setProof(null);
        })}>{busy ? "Submitting…" : "Submit payment"}</Button>
        <Button variant="outline" className="h-11 w-full" disabled={busy} onClick={() => run(async () => { await cancel({ data: { orderId: order.id } }); clearPending(); setDraft(null); resetQuote(); setReview(false); })}>Cancel order</Button>
      </>}
      {phase === "email" && <>
        <label className="block body-6">Delivery email<input type="email" className="mt-2 h-11 w-full rounded-lg border border-input bg-background px-3" value={email} onChange={e => setEmail(e.target.value)} /></label>
        <p className="caption-3 text-muted-foreground">All products will be delivered to this email and My orders after payment confirmation.</p>
        <Button className="h-12 w-full" disabled={busy || !validDeliveryEmails(email, 1)} onClick={() => run(async () => {
          await confirm({ data: { orderId: order.id, emails: email } }); complete(); setDraft({ ...draft, phase: "done" });
        })}>{busy ? "Saving…" : "Confirm delivery email"}</Button>
      </>}
      {phase === "done" && <><p role="status" className="body-6">Your order is under review. All products are included in this order.</p>
        <Button asChild className="w-full h-12"><Link to="/shop" search={{ view: "orders" }} onClick={() => { setDraft(null); close(); }}>My orders</Link></Button></>}
      {error && <p role="alert" className="body-6 text-destructive">{error}</p>}
    </div>;
  }
  if (pending) return <div className="space-y-3 border-t border-border pt-4">
    <p className="body-6">A checkout is already in progress. Resume it before placing another order.</p>
    <Button className="h-12 w-full" disabled={busy || !user} onClick={() => run(async () => {
      const result = await checkout({ data: { ...pending, create: true } });
      const previousMethod = catalog.methods.find(m => m.id === pending.paymentMethodId);
      if (!result.order || !previousMethod) throw new Error("Open My orders to continue this checkout.");
      if (["cancelled", "expired", "rejected"].includes(result.order.status)) { clearPending(); return; }
      if (!["awaiting_payment", "awaiting_email"].includes(result.order.status)) {
        for (const line of pending.items) consumeCartLine(line.id, line.quantity);
        clearPending();
      }
      setDraft({ order: result.order, lines: pending.items, method: previousMethod,
        phase: result.order.status === "awaiting_payment" ? "pay" : result.order.status === "awaiting_email" ? "email" : "done" });
    })}>{busy ? "Resuming…" : "Resume checkout"}</Button>
    <Button asChild variant="outline" className="h-11 w-full"><Link to="/shop" search={{ view: "orders" }} onClick={close}>My orders</Link></Button>
    {error && <p role="alert" className="body-6 text-destructive">{error}</p>}
  </div>;
  return <div className="space-y-3">
    <div className="flex items-center justify-between title-2"><span>Total</span><output data-testid="cart-total" aria-live="polite">{total === null ? "—" : format(total, currency)}</output></div>
    {!review ? <Button className="h-12 w-full" disabled={!ready || checking || total === null || lines.length > 50} onClick={() => {
      if (!canReviewCheckout(user)) { close(); signIn("/shop"); return; }
      setReview(true);
    }}>{checking ? "Checking stock…" : "Checkout"}</Button> : <>
      <h3 className="title-3">Choose a payment method</h3>
      <div className="grid gap-2">{methods.map(m => <Button key={m.id} variant={methodId === m.id ? "default" : "outline"} className="h-11 w-full" disabled={busy} onClick={() => { setMethodId(m.id); resetQuote(); }}>{paymentDisplayName(m)}</Button>)}</div>
      {!methods.length && <p role="alert" className="body-6">No payment method is available for the whole cart.</p>}
      <label className="block body-6">Coupon code (optional)<input className="mt-2 h-11 w-full rounded-lg border border-input bg-background px-3" value={coupon} maxLength={40} disabled={busy} onChange={e => { setCoupon(e.target.value); resetQuote(); }} /></label>
      <SeasonCouponReminder current={coupon} disabled={busy} onUse={(saved) => { setCoupon(saved); resetQuote(); }} />
      {quote && quotedSignature.current === signature && <dl data-testid="cart-summary" className="body-6 grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1.5">
        <dt className="text-muted-foreground">Original subtotal</dt><dd className="text-right tabular-nums">{format(quote.subtotal, quote.currency)}</dd>
        {quote.discount > 0 && quote.coupon_code && <><dt className="text-muted-foreground">Coupon code</dt><dd className="text-right font-mono">{quote.coupon_code}</dd></>}
        {quote.discount > 0 && <><dt className="text-muted-foreground">Discount amount</dt><dd className="text-right tabular-nums">−{format(quote.discount, quote.currency)}</dd></>}
        <dt className="title-2 border-t border-border pt-2">Final payable amount</dt><dd className="title-2 border-t border-border pt-2 text-right tabular-nums">{format(quote.total, quote.currency)}</dd>
      </dl>}
      <Button className="h-12 w-full" disabled={busy || checking || total === null || !method} onClick={() => run(async () => {
        if (!method) return;
        key.current ||= crypto.randomUUID();
        const create = quote !== null && quotedSignature.current === signature;
        const input = { items: lines.map(line => ({ ...line })), paymentMethodId: method.id, checkoutKey: key.current, ...(coupon.trim() ? { couponCode: coupon.trim() } : {}) };
        if (create && user) { savePendingCart(user.id, input); setPending(input); }
        const result = await checkout({ data: { ...input, create } });
        if (result.order) setDraft({ order: result.order, lines: lines.map(line => ({ ...line })), method, phase: "pay" });
        else { setQuote(result.quote); quotedSignature.current = signature; }
      })}>{busy ? "Checking checkout…" : quote && quotedSignature.current === signature ? "Continue to payment" : "Review total"}</Button>
      <Button variant="outline" className="h-11 w-full" disabled={busy} onClick={() => setReview(false)}>Back to cart</Button>
    </>}
    {error && <p role="alert" className="body-6 text-destructive">{error}</p>}
  </div>;
}