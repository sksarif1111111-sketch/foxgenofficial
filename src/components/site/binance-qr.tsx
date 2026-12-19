import receiveQr from "@/assets/binance-receive.png.asset.json";

/** Use the owner's original Binance Receive QR only for its confirmed recipient. */
export function BinanceQr({ recipient, amount, currency }: { recipient: string; amount: number; currency: string }) {
  if (recipient !== "1243916662") return null;
  return (
    <div className="mt-5 flex flex-col items-center gap-3 rounded-xl border border-border bg-card p-4 text-center">
      <img src={receiveQr.url} alt="Binance Pay QR for FOXY AI HUB" width={900} height={1500} className="h-auto w-full max-w-72 rounded-lg" />
      <p className="text-sm font-medium">FOXY AI HUB · Binance UID {recipient}</p>
      <p className="text-sm font-medium">Scan with Binance · Send {amount.toFixed(2)} {currency}</p>
      <p className="text-xs text-muted-foreground">Enter the exact order amount in Binance and check the recipient before sending. Submit your Order ID and screenshot for review.</p>
    </div>
  );
}