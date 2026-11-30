import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { CheckCircle, Ticket, X } from "@phosphor-icons/react/dist/ssr";
import { Button } from "@/components/ui/button";
import { customerQuoteCoupon } from "@/lib/coupons.functions";

export type AppliedCoupon = { code: string; type: string; value: number; discount: number; subtotal: number; total: number; currency: string };

/** "Apply coupon" box. Shows the server's quote; the order function re-checks and applies it. */
export function CouponBox({ productId, quantity, currency, applied, onChange, disabled }: {
  productId: string; quantity: number; currency: "USDT" | "INR"; applied: AppliedCoupon | null;
  onChange: (next: AppliedCoupon | null) => void; disabled?: boolean;
}) {
  const quote = useServerFn(customerQuoteCoupon);
  const [code, setCode] = useState(applied?.code ?? "");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const appliedCode = useRef<string | null>(applied?.code ?? null);
  appliedCode.current = applied?.code ?? null;

  const check = async (value: string) => {
    setBusy(true); setError("");
    try {
      const r = await quote({ data: { code: value, productId, quantity, currency } });
      if (r.ok) onChange({ code: r.code, type: r.type, value: r.value, discount: r.discount, subtotal: r.subtotal, total: r.total, currency: r.currency });
      else { onChange(null); setError(r.error); }
    } catch { onChange(null); setError("Could not check this coupon. Please try again."); }
    finally { setBusy(false); }
  };

  // Re-check an applied coupon when quantity or currency changes so the shown total stays right.
  useEffect(() => {
    if (appliedCode.current) void check(appliedCode.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [productId, quantity, currency]);

  const money = (v: number) => (currency === "INR" ? `₹${v.toFixed(2)}` : `$${v.toFixed(2)}`);

  if (applied) {
    return (
      <div className="mt-5 rounded-xl border border-success/30 bg-success/10 p-4">
        <div className="flex items-start justify-between gap-3">
          <p className="flex min-w-0 items-center gap-2 text-sm font-medium text-success">
            <CheckCircle size={18} weight="fill" className="shrink-0" />
            <span className="min-w-0">✓ {applied.code} applied — {applied.type === "percent" ? `${applied.value}% off` : `${money(applied.discount)} off`} (−{money(applied.discount)})</span>
          </p>
          <Button variant="ghost" size="sm" type="button" disabled={disabled} onClick={() => { onChange(null); setCode(""); setError(""); }} className="h-8 shrink-0 gap-1 px-2 text-xs">
            <X size={14} /> Remove
          </Button>
        </div>
        <div className="mt-3 flex items-center justify-between text-sm">
          <span className="text-muted-foreground line-through">{money(applied.subtotal)}</span>
          <span className="font-display text-lg font-bold tabular-nums">New total {money(applied.total)}</span>
        </div>
      </div>
    );
  }
  return (
    <form className="mt-5" onSubmit={(e) => { e.preventDefault(); if (code.trim()) void check(code.trim()); }}>
      <label htmlFor="coupon-code" className="flex items-center gap-2 text-sm font-medium"><Ticket size={18} /> Apply coupon</label>
      <div className="mt-2 flex gap-2">
        <input id="coupon-code" value={code} onChange={(e) => { setCode(e.target.value); setError(""); }} maxLength={40} placeholder="Enter coupon code" autoComplete="off"
          className="h-11 min-w-0 flex-1 rounded-xl border border-input bg-card px-3.5 text-sm uppercase outline-hidden focus:border-primary" />
        <Button type="submit" variant="outline" disabled={busy || disabled || !code.trim()} className="h-11 shrink-0 rounded-xl px-4">{busy ? "Checking…" : "Apply"}</Button>
      </div>
      {error && <p role="alert" className="mt-2 text-xs text-destructive">{error}</p>}
    </form>
  );
}
