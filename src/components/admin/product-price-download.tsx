import { useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Download } from "lucide-react";
import { shopAdminProducts } from "@/lib/shopadmin.functions";
import { productPriceLines, type PriceExportScope } from "@/lib/product-price-export";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";

export function ProductPriceDownload({ disabled }: { disabled: boolean }) {
  const read = useServerFn(shopAdminProducts);
  const [open, setOpen] = useState(false);
  const [scope, setScope] = useState<PriceExportScope>("published");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [ready, setReady] = useState<{ blob: Blob; count: number; filename: string } | null>(null);
  const generation = useRef(0);
  const reset = () => { generation.current++; setReady(null); setError(""); setBusy(false); };
  return <Dialog open={open} onOpenChange={value => { reset(); setOpen(value); }}>
    <Button type="button" variant="outline" disabled={disabled} onClick={() => { reset(); setOpen(true); }}><Download className="size-4" />Download product prices</Button>
    <DialogContent className="max-w-md">
      <DialogTitle>Download product prices</DialogTitle>
      <DialogDescription>Product names and your selling prices only. Includes the full selected list, regardless of search or filters in Product management. No prices or stock are changed.</DialogDescription>
      <fieldset className="space-y-2" disabled={busy}>
        <legend className="mb-2 text-sm font-medium">Products to include</legend>
        {([
          ["published", "All published products", "Includes out-of-stock products."],
          ["available", "In-stock published products", "Only products currently marked in stock."],
        ] as const).map(([value, label, detail]) => <label key={value} className="flex gap-3 rounded-xl border border-border p-3">
          <input type="radio" name="price-export-scope" value={value} checked={scope === value} onChange={() => { reset(); setScope(value); }} />
          <span className="text-sm"><strong className="block">{label}</strong><span className="text-muted-foreground">{detail}</span></span>
        </label>)}
      </fieldset>
      <p className="text-xs text-muted-foreground">USDT and INR are separate columns. Automatically converted INR prices are marked “auto”.</p>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {ready && <p role="status" className="text-sm">PDF ready · {ready.count} products</p>}
      {ready ? <Button type="button" onClick={() => {
        const url = URL.createObjectURL(ready.blob);
        const a = document.createElement("a"); a.href = url; a.download = ready.filename;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 30_000);
      }}>Download PDF</Button> : <Button type="button" disabled={busy} onClick={async () => {
        const token = ++generation.current;
        setBusy(true); setError("");
        try {
          const rows = productPriceLines(await read({ data: undefined }), scope);
          if (!rows.length) throw new Error("No products match this selection.");
          const { productPricePdf } = await import("@/lib/product-price-pdf");
          const blob = await productPricePdf(rows, scope);
          if (token !== generation.current) return;
          const day = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
          setReady({ blob, count: rows.length, filename: `foxy-product-prices-${scope}-${day}.pdf` });
        } catch (e) {
          if (token === generation.current) setError(e instanceof Error && e.message === "No products match this selection." ? e.message : "Could not prepare PDF. Please retry; if your session ended, sign in again.");
        } finally { if (token === generation.current) setBusy(false); }
      }}>{busy ? "Preparing PDF…" : "Prepare PDF"}</Button>}
    </DialogContent>
  </Dialog>;
}