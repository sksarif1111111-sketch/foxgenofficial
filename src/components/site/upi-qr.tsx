import { useMemo } from "react";
import { qrSvgDataUrl, upiPayLink } from "@/lib/upi-qr";

/** UPI scanner for one order: scanning it opens the buyer's UPI app with the store's UPI ID and the exact amount filled in. */
export function UpiQr({ upiId, name, amount, note }: { upiId: string; name?: string | null; amount: number; note?: string | null }) {
  const link = useMemo(() => upiPayLink({ upiId, name: name ?? null, amount, note: note ?? null }), [upiId, name, amount, note]);
  const src = useMemo(() => qrSvgDataUrl(link), [link]);
  return (
    <div className="mt-5 flex flex-col items-center gap-3 rounded-xl border border-border bg-card p-4 text-center">
      <img src={src} alt={`UPI scanner for ₹${amount.toFixed(2)}`} width={224} height={224} className="size-56 rounded-lg border border-border" />
      <p className="text-sm font-medium">Scan with any UPI app · ₹{amount.toFixed(2)}</p>
      <p className="text-xs text-muted-foreground">The amount is already filled in. Do not change it.</p>
      <a href={link} className="inline-flex h-10 items-center rounded-lg border border-border px-4 text-sm font-medium hover:bg-muted sm:hidden">
        Open UPI app
      </a>
    </div>
  );
}
