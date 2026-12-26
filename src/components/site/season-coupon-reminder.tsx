import { useEffect, useState } from "react";
import { Ticket } from "@phosphor-icons/react/dist/ssr";
import { useSeasonOffer } from "@/components/site/season";
import { rememberedSeasonCoupon, seasonCouponReminder } from "@/lib/season-coupon-memory";

/**
 * Quiet checkout reminder of the campaign coupon the visitor copied earlier in this session.
 * It only fills the existing coupon field; nothing is discounted until the coupon check confirms it.
 */
export function SeasonCouponReminder({ current, onUse, disabled = false }: { current: string; onUse: (code: string) => void; disabled?: boolean }) {
  const offer = useSeasonOffer();
  const [remembered, setRemembered] = useState<string | null>(null);
  useEffect(() => { setRemembered(rememberedSeasonCoupon()); }, []);
  const code = seasonCouponReminder(remembered, offer?.code ?? null, current);
  if (!code) return null;
  return (
    <p data-testid="season-coupon-reminder" className="caption-2 mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-muted-foreground">
      <Ticket size={14} aria-hidden="true" className="shrink-0" />
      <span>You copied coupon <span className="select-text font-mono font-semibold text-foreground">{code}</span>.</span>
      <button type="button" disabled={disabled} onClick={() => onUse(code)} className="min-h-8 rounded-md px-1 font-semibold text-primary underline underline-offset-4 disabled:opacity-50">
        Use this coupon
      </button>
    </p>
  );
}
