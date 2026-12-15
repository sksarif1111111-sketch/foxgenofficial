import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { addResellerFeed, applyResellerMargin, resellerProducts, setResellerProductMargin, resellerDuplicates, correctResellerMatch } from "@/lib/control.functions";

const field = "h-10 w-full min-w-0 rounded-lg border border-input bg-background px-3 text-sm";
const message = (e: unknown) => e instanceof Error ? e.message : "Please try again.";
export function AddReseller({ notify }: { notify: (text: string) => void }) {
  const call = useServerFn(addResellerFeed), cache = useQueryClient();
  const [name, setName] = useState(""), [url, setUrl] = useState(""), [key, setKey] = useState(""), [percent, setPercent] = useState(""), [error, setError] = useState("");
  const add = useMutation({ mutationFn: () => call({ data: { name, url, key, percent: Number(percent) } }), onSuccess: async (r) => { setKey(""); setName(""); setUrl(""); setError(r.error ?? ""); notify(r.error ?? `Reseller saved securely · ${r.total} products imported.`); await cache.invalidateQueries(); }, onError: e => setError(message(e)) });
  return <form className="rounded-xl border border-border bg-card p-5 space-y-4" onSubmit={e => { e.preventDefault(); setError(""); add.mutate(); }}>
    <h2 className="font-semibold">Add another reseller API</h2>
    <p className="text-sm text-muted-foreground">Each reseller has its own hidden key and margin. Prices and stock are checked every 15 minutes after publishing.</p>
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="text-sm space-y-1">Reseller name<input className={field} required value={name} onChange={e => setName(e.target.value)} maxLength={100} /></label>
      <label className="text-sm space-y-1">Product API URL<input className={field} type="url" required value={url} onChange={e => setUrl(e.target.value)} /></label>
      <label className="text-sm space-y-1">API key (optional)<input className={field} type="password" autoComplete="new-password" value={key} onChange={e => setKey(e.target.value)} /></label>
      <label className="text-sm space-y-1">Margin percentage<input className={field} type="number" min="0" max="1000" step="0.01" required value={percent} onChange={e => setPercent(e.target.value)} /></label>
    </div>
    <p className="text-xs text-muted-foreground">Selling price = supplier cost + your margin. The key is encrypted, cleared after saving and never shown again. Use a JSON product-list endpoint with Bearer authentication.</p>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    <Button disabled={add.isPending}>{add.isPending ? "Saving & importing…" : "Add & sync reseller"}</Button>
  </form>;
}
type ResellerProduct = { id: string; name: string; shown: boolean; cost: number | null; costCurrency: string; priceUsd: number | null; priceInr: number | null; margin: number | null; markup: number | null };
function ProductMarginRow({ product, general, notify }: { product: ResellerProduct; general: string; notify: (text: string) => void }) {
  const save = useServerFn(setResellerProductMargin), cache = useQueryClient();
  const [mode, setMode] = useState<"percent" | "price">(product.markup === null ? "percent" : "price");
  const [percent, setPercent] = useState(product.margin === null ? "" : String(product.margin));
  const [price, setPrice] = useState(product.markup !== null && product.priceUsd !== null ? String(product.priceUsd) : "");
  const update = useMutation({
    mutationFn: (rule: { percent: number | null } | { priceUsd: number }) => save({ data: { productId: product.id, ...rule } }),
    onSuccess: async (r, rule) => {
      notify("priceUsd" in rule ? `${product.name}: your price $${rule.priceUsd.toFixed(2)} saved (+$${(r.markup ?? 0).toFixed(2)} over cost).` : rule.percent === null ? `${product.name}: back to the reseller percentage.` : r.repriced ? `${product.name}: price updated at ${rule.percent}%.` : `${product.name}: percentage saved.`);
      await cache.invalidateQueries();
    },
    onError: e => notify(message(e)),
  });
  const submit = () => {
    if (mode === "percent") return update.mutate({ percent: percent.trim() === "" ? null : Number(percent) });
    const value = Number(price);
    if (!(value > 0)) return notify("Enter your selling price in dollars.");
    update.mutate({ priceUsd: value });
  };
  return <form className="space-y-2 border-b border-border py-3" onSubmit={e => { e.preventDefault(); submit(); }}>
    <div className="min-w-0">
      <p className="text-sm break-words">{product.name}{product.shown ? "" : " · hidden"}</p>
      <p className="text-xs text-muted-foreground">Cost {product.cost === null ? "unknown" : `${product.cost.toFixed(2)} ${product.costCurrency}`} → Price {product.priceUsd === null ? "—" : `$${product.priceUsd.toFixed(2)}`}{product.priceInr === null ? "" : ` · ₹${Math.round(product.priceInr)}`}{product.markup !== null ? ` · own price (+$${product.markup.toFixed(2)} over cost)` : product.margin === null ? "" : " · own %"}</p>
    </div>
    <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2">
      <select aria-label={`Pricing type for ${product.name}`} className={`${field} w-auto`} value={mode} onChange={e => setMode(e.target.value === "price" ? "price" : "percent")}>
        <option value="percent">Percent %</option>
        <option value="price">My price $</option>
      </select>
      {mode === "percent"
        ? <input aria-label={`Percentage for ${product.name}`} className={field} value={percent} onChange={e => setPercent(e.target.value)} placeholder={general ? `${general}%` : "%"} type="number" min="0" max="1000" step="0.01" />
        : <input aria-label={`Your price for ${product.name}`} className={field} value={price} onChange={e => setPrice(e.target.value)} placeholder="Price $" type="number" min="0" step="0.0001" inputMode="decimal" />}
      <Button type="submit" size="sm" variant="outline" disabled={update.isPending}>{update.isPending ? "…" : "Save"}</Button>
    </div>
  </form>;
}
export function ResellerControls({ id, margin, notify }: { id: string; margin?: number | null; notify: (text: string) => void }) {
  const apply = useServerFn(applyResellerMargin), products = useServerFn(resellerProducts), cache = useQueryClient();
  const [percent, setPercent] = useState(margin === null || margin === undefined ? "" : String(margin));
  const [open, setOpen] = useState(false);
  const q = useQuery({ queryKey: ["reseller-products", id], queryFn: () => products({ data: { id } }), enabled: open });
  const update = useMutation({ mutationFn: () => apply({ data: { id, percent: Number(percent) } }), onSuccess: async r => { notify(`${r.repriced} product prices updated${r.skipped ? ` · ${r.skipped} without a known cost kept their price` : ""}${r.kept ? ` · ${r.kept} with your own price kept it` : ""}.`); await cache.invalidateQueries(); }, onError: e => notify(message(e)) });
  return <div className="space-y-3 mt-4 border-t border-border pt-4">
    <div className="flex flex-wrap items-center gap-2">
      <Button type="button" variant="outline" size="sm" onClick={() => setOpen(true)}>Products &amp; prices</Button>
      <p className="text-xs text-muted-foreground">{margin === null || margin === undefined ? "No percentage set yet." : `All products: ${margin}%`}</p>
    </div>
    <Dialog open={open} onOpenChange={setOpen}><DialogContent className="sm:max-w-2xl"><DialogTitle>Products &amp; prices · {id}</DialogTitle><DialogDescription>Set one percentage for every product, or on any single product choose a percentage or type your own price.</DialogDescription>
      <form className="flex flex-wrap items-end gap-2 rounded-lg border border-border p-3" onSubmit={e => { e.preventDefault(); update.mutate(); }}>
        <label className="text-xs min-w-0 flex-1">All products %<input aria-label={`Margin percentage for ${id}`} className={field} value={percent} onChange={e => setPercent(e.target.value)} type="number" min="0" max="1000" step="0.01" required /></label>
        <Button type="submit" disabled={update.isPending} size="sm">{update.isPending ? "Applying…" : "Apply to all"}</Button>
        <p className="basis-full text-xs text-muted-foreground">Applies to every product of this reseller and replaces percentages set on single products. Products with your own price keep it.</p>
      </form>
      <div className="max-h-[50vh] overflow-y-auto">{q.isPending ? <p className="text-sm">Loading…</p> : q.isError ? <p className="text-sm">Could not load the products.</p> : !q.data?.length ? <p className="text-sm">No products yet.</p> : q.data.map(product => <ProductMarginRow key={`${product.id}-${product.margin}-${product.markup}-${product.priceUsd}`} product={product} general={percent} notify={notify} />)}</div>
      <p className="text-xs text-muted-foreground">"My price": type what you want to sell at. The difference above the reseller cost is remembered, so if the reseller raises or lowers its cost, your price moves by the same amount. To go back to the "All products" percentage, choose Percent, leave the box empty and press Save.</p>
    </DialogContent></Dialog>
  </div>;
}
export function SameProducts({ notify }: { notify: (text: string) => void }) {
  const [open, setOpen] = useState(false), [a, setA] = useState(""), [b, setB] = useState("");
  const read = useServerFn(resellerDuplicates), correct = useServerFn(correctResellerMatch), cache = useQueryClient();
  const q = useQuery({ queryKey: ["reseller-duplicates"], queryFn: () => read(), enabled: open });
  const change = useMutation({ mutationFn: (data: { action: "separate"; id: string } | { action: "join"; id: string; withId: string }) => correct({ data }), onSuccess: async () => { notify("Product matching updated."); await cache.invalidateQueries(); }, onError: e => notify(message(e)) });
  return <><Button variant="outline" onClick={() => setOpen(true)}>Same products</Button>
    <Dialog open={open} onOpenChange={setOpen}><DialogContent className="sm:max-w-2xl"><DialogTitle>Same products across resellers</DialogTitle><DialogDescription>One listing, from the lowest-cost available reseller. Separate a wrong match or join two listings manually.</DialogDescription>
      <div className="max-h-[65vh] overflow-y-auto space-y-4">
        {q.isPending ? <p>Loading…</p> : q.isError ? <p>Could not compare products.</p> : <>
          {!q.data.groups.length && <p className="text-sm text-muted-foreground">No matching products across resellers.</p>}
          {q.data.groups.map(g => <div key={g.key} className="rounded-lg border border-border p-3 space-y-2">{g.members.map(m => <div key={m.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 text-sm"><div><p>{m.name}</p><p className="text-xs text-muted-foreground">{m.supplier} · ${m.costUsd.toFixed(4)} supplier cost · {m.shown ? "Shown" : "Duplicate hidden"}</p></div><Button variant="ghost" size="sm" disabled={change.isPending} onClick={() => change.mutate({ action: "separate", id: m.id })}>Separate</Button></div>)}</div>)}
          <form className="space-y-2 border-t border-border pt-3" onSubmit={e => { e.preventDefault(); change.mutate({ action: "join", id: a, withId: b }); }}><p className="font-medium text-sm">Join two products</p>
            <label className="text-sm">First product<select className={field} required value={a} onChange={e => setA(e.target.value)}><option value="">Choose product</option>{q.data.products.map(p => <option key={p.id} value={p.id}>{p.supplier} · {p.name}</option>)}</select></label>
            <label className="text-sm">Second product<select className={field} required value={b} onChange={e => setB(e.target.value)}><option value="">Choose product</option>{q.data.products.filter(p => p.id !== a).map(p => <option key={p.id} value={p.id}>{p.supplier} · {p.name}</option>)}</select></label>
            <Button disabled={change.isPending}>Join products</Button>
          </form>
        </>}
      </div>
    </DialogContent></Dialog>
  </>;
}
