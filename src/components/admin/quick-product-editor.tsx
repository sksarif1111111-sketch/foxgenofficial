import { useEffect, useRef, useState } from "react";
import { useInfiniteQuery, useMutation, useQueryClient, type InfiniteData } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { shopQuickProducts, shopQuickSaveProduct, shopSetProductState } from "@/lib/shopadmin.functions";
import { quickProductInput, quickPublished, removeQuickProduct, compareQuickNames, quickStock } from "@/lib/quick-product";
import { resolveProductLogo } from "@/lib/brand-logos";
import { ImageUpload } from "./image-upload";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";

type Product = Awaited<ReturnType<typeof shopQuickProducts>>["rows"][number];
type Changes = Partial<Record<"price_usdt" | "price_inr" | "logo_url" | "image_url", string>>;
const field = "h-10 w-full min-w-0 rounded-lg border border-input bg-background px-2 text-base tabular-nums sm:text-sm";
const money = (value: number | null, symbol: string) => value === null ? "Unknown" : `${symbol}${value.toFixed(2)}`;

export function QuickProductEditor({ open, onOpenChange, onSaved }: { open: boolean; onOpenChange: (open: boolean) => void; onSaved: () => void }) {
  return open ? <QuickProductList onOpenChange={onOpenChange} onSaved={onSaved} /> : null;
}

function QuickProductList({ onOpenChange, onSaved }: { onOpenChange: (open: boolean) => void; onSaved: () => void }) {
  const read = useServerFn(shopQuickProducts);
  const save = useServerFn(shopQuickSaveProduct);
  const setState = useServerFn(shopSetProductState);
  const queryClient = useQueryClient();
  const [drafts, setDrafts] = useState<Record<string, Changes>>({});
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const [uploads, setUploads] = useState<Record<string, boolean>>({});
  const lock = useRef(false);
  const scroll = useRef<HTMLDivElement>(null);
  const sentinel = useRef<HTMLDivElement>(null);
  const list = useInfiniteQuery({
    queryKey: ["quick-product-prices"],
    initialPageParam: 0,
    queryFn: ({ pageParam }) => read({ data: { offset: pageParam } }),
    getNextPageParam: page => page.next ?? undefined,
    refetchOnWindowFocus: true,
    refetchInterval: 30_000,
  });
  const rows = list.data?.pages.flatMap(page => page.rows).filter(quickPublished).sort(compareQuickNames) ?? [];
  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: ["quick-product-prices"] });
    onSaved();
  };
  const saveMutation = useMutation({ mutationFn: save });
  const unpublish = useMutation({ mutationFn: (input: { data: { id: string; shop_published: false } }) => setState(input), onSuccess: async (_, variables) => {
    await queryClient.cancelQueries({ queryKey: ["quick-product-prices"] });
    queryClient.setQueryData<InfiniteData<Awaited<ReturnType<typeof shopQuickProducts>>>>(["quick-product-prices"], previous => previous ? {
      ...previous, pages: removeQuickProduct(previous.pages, variables.data.id),
    } : previous);
    await invalidate();
  } });

  useEffect(() => {
    const target = sentinel.current;
    if (!target || !list.hasNextPage || list.isFetchingNextPage || list.isFetchNextPageError) return;
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) void list.fetchNextPage();
    }, { root: scroll.current, rootMargin: "200px" });
    observer.observe(target);
    return () => observer.disconnect();
  }, [list.hasNextPage, list.isFetchingNextPage, list.isFetchNextPageError, list.fetchNextPage, rows.length]);

  const change = (id: string, key: keyof Changes, value: string) => {
    setMessage(""); setError("");
    setDrafts(previous => ({ ...previous, [id]: { ...previous[id], [key]: value } }));
  };
  const saveRows = async (ids: string[]) => {
    if (lock.current) return;
    lock.current = true; setSaving(true); setError(""); setMessage("");
    let saved = 0;
    try {
      for (const id of ids) {
        const changes = drafts[id];
        if (!changes) continue;
        const payload: Record<string, unknown> = { id, ...changes };
        if (changes.price_usdt !== undefined) {
          if (!changes.price_usdt.trim()) throw new Error("Enter a USD selling price. Nothing in this row was saved.");
          payload["price_usdt"] = Number(changes.price_usdt);
        }
        if (changes.price_inr !== undefined) payload["price_inr"] = changes.price_inr.trim() ? Number(changes.price_inr) : null;
        const parsed = quickProductInput.safeParse(payload);
        if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? "Check your prices and image URLs.");
        const result = await saveMutation.mutateAsync({ data: parsed.data });
        queryClient.setQueryData<InfiniteData<Awaited<ReturnType<typeof shopQuickProducts>>>>(["quick-product-prices"], previous => previous ? {
          ...previous, pages: previous.pages.map(page => ({ ...page, rows: page.rows.map(row => row.id === result.product.id ? { ...row, ...result.product } : row) })),
        } : previous);
        saved++;
        setDrafts(previous => { const next = { ...previous }; delete next[id]; return next; });
      }
      setMessage(`${saved} product${saved === 1 ? "" : "s"} saved.`);
    } catch (err) {
      setError(`${saved ? `${saved} saved. ` : ""}${err instanceof Error ? err.message : "Could not save. Try again."}`);
    } finally {
      try { if (saved) onSaved(); }
      finally { setSaving(false); lock.current = false; }
    }
  };
  const uploading = Object.values(uploads).some(Boolean);
  const busy = saving || unpublish.isPending || uploading;
  const changedCount = Object.keys(drafts).length;
  const close = () => {
    if (busy) return false;
    return !changedCount || window.confirm("Discard unsaved price/image changes?");
  };

  return <Sheet open onOpenChange={next => { if (next || close()) onOpenChange(next); }}><SheetContent side="right" className="flex h-dvh w-full flex-col gap-0 p-0 sm:max-w-3xl">
    <SheetHeader className="shrink-0 border-b border-border p-4 pr-12 text-left">
      <SheetTitle>Quick prices & images</SheetTitle>
      <SheetDescription>Published products only. Set your selling prices; supplier changes keep your fixed profit. Unpublish removes it here, not from Product management.</SheetDescription>
      <p className="text-xs text-muted-foreground">Names A–Z · numbered names last · Stock refreshes every 30 seconds</p>
    </SheetHeader>
    <div ref={scroll} className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3 sm:p-4" data-testid="quick-product-scroll">
      {list.isPending && <p role="status" className="p-4 text-sm text-muted-foreground">Loading published products…</p>}
      {list.isError && !list.data && <div role="alert"><p>Could not load published products.</p><Button variant="outline" onClick={() => void list.refetch()}>Retry</Button></div>}
      {!list.isPending && !list.isError && !rows.length && <p className="p-4 text-sm text-muted-foreground">No published products. Publish products in Product management first.</p>}
      <div className="space-y-3">{rows.map(row => <QuickProductRow key={row.id} row={row} changes={drafts[row.id] ?? {}} busy={busy}
        onUploading={(key, value) => setUploads(previous => ({ ...previous, [`${row.id}:${key}`]: value }))}
        onChange={(key, value) => change(row.id, key, value)}
        onSave={() => void saveRows([row.id])} dirty={Boolean(drafts[row.id])}
        onUnpublish={async () => {
          if (lock.current || !window.confirm(`Unpublish “${row.name}”? It remains in Product management.`)) return;
          lock.current = true; setError("");
          try {
            await unpublish.mutateAsync({ data: { id: row.id, shop_published: false } });
            setDrafts(previous => { const next = { ...previous }; delete next[row.id]; return next; });
            setMessage(`Unpublished: ${row.name}`);
          } catch (err) { setError(err instanceof Error ? err.message : "Could not unpublish."); }
          finally { lock.current = false; }
        }} />)}</div>
      <div ref={sentinel} className="py-3 text-center text-xs text-muted-foreground">
        {list.isFetchingNextPage ? <span role="status">Loading more products…</span> : list.hasNextPage ? <Button variant="ghost" onClick={() => void list.fetchNextPage()}>Load more products</Button> : rows.length > 0 ? "All published products loaded" : null}
      </div>
    </div>
    <footer className="shrink-0 space-y-2 border-t border-border bg-background p-3 sm:p-4">
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {message && <p role="status" className="text-sm text-primary">{message}</p>}
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs text-muted-foreground">{changedCount} unsaved product{changedCount === 1 ? "" : "s"}</span>
        <Button disabled={busy || !changedCount} onClick={() => void saveRows(Object.keys(drafts))}>{uploading ? "Uploading…" : saving ? "Saving…" : "Save all changes"}</Button>
      </div>
      <Button variant="ghost" className="w-full" disabled={busy} onClick={() => { if (close()) onOpenChange(false); }}>Close editor</Button>
    </footer>
  </SheetContent></Sheet>;
}

function QuickProductRow({ row, changes, busy, dirty, onChange, onSave, onUnpublish, onUploading }: {
  row: Product; changes: Changes; busy: boolean; dirty: boolean;
  onChange: (key: keyof Changes, value: string) => void; onSave: () => void; onUnpublish: () => void;
  onUploading: (key: "logo" | "image", value: boolean) => void;
}) {
  const [images, setImages] = useState(false);
  const usd = changes.price_usdt ?? (row.price_usdt === null ? "" : String(row.price_usdt));
  const autoInr = changes.price_usdt !== undefined && row.markup_fixed_inr === null && usd.trim() && Number.isFinite(Number(usd));
  const inr = changes.price_inr ?? (autoInr ? (Number(usd) * row.inr_rate).toFixed(2) : row.price_inr === null ? "" : String(row.price_inr));
  const logo = changes.logo_url ?? row.logo_url ?? "";
  const image = changes.image_url ?? row.image_url ?? "";
  const preview = resolveProductLogo(row.name, logo);
  const profit = usd.trim() && Number.isFinite(Number(usd)) && row.cost_usd !== null ? Number(usd) - row.cost_usd : null;
  return <article aria-label={row.name} className="rounded-xl border border-border bg-card p-3">
    <div className="grid grid-cols-[40px_minmax(0,1fr)] gap-3">
      <button type="button" aria-label={`Edit images for ${row.name}`} disabled={busy} onClick={() => setImages(value => !value)} className="flex size-10 items-center justify-center overflow-hidden rounded-lg border border-border bg-muted">
        {preview ? <img src={preview} width={40} height={40} loading="lazy" alt="" className="size-8 object-contain" /> : <span className="text-xs">Image</span>}
      </button>
      <div className="min-w-0">
        <h3 className="break-words text-sm font-semibold">{row.name}</h3>
        <p className="mt-1 text-xs text-muted-foreground">Supplier cost: {money(row.cost_usd, "$ ")} · {money(row.cost_inr, "₹ ")}</p>
        <p className="mt-1 break-words text-xs text-muted-foreground">Source: {row.supplier_name ?? "Store managed"}</p>
        <p className="mt-1 text-xs font-medium" data-testid="quick-product-stock">Stock: {quickStock(row)}</p>
      </div>
    </div>
    <fieldset disabled={busy} className="mt-3 grid grid-cols-2 gap-2">
      <label className="min-w-0 space-y-1 text-xs text-muted-foreground">Selling price USD<input aria-label={`USD price for ${row.name}`} type="number" min="0" step="0.0001" inputMode="decimal" className={field} value={usd} onChange={event => onChange("price_usdt", event.target.value)} /></label>
      <label className="min-w-0 space-y-1 text-xs text-muted-foreground">Selling price INR<input aria-label={`INR price for ${row.name}`} type="number" min="0" step="0.01" inputMode="decimal" placeholder="Auto from USD" className={field} value={inr} onChange={event => onChange("price_inr", event.target.value)} /></label>
    </fieldset>
    <p className="mt-2 text-xs text-muted-foreground">Fixed profit: {money(profit, "$ ")} · Leave INR blank to follow USD.</p>
    <div className="mt-3 flex flex-wrap items-center gap-2">
      <span className="mr-auto text-xs font-medium text-primary">Published</span>
      <Button size="sm" variant="outline" disabled={busy} onClick={() => setImages(value => !value)}>{images ? "Hide images" : "Logo / image"}</Button>
      <Button size="sm" variant="ghost" disabled={busy} onClick={onUnpublish}>Unpublish</Button>
      <Button size="sm" disabled={busy || !dirty} onClick={onSave}>Save</Button>
    </div>
    {images && <fieldset disabled={busy} className="mt-3 grid min-w-0 gap-3 border-t border-border pt-3 sm:grid-cols-2">
      <ImageUpload value={logo} folder="products" label="Product logo" onChange={value => onChange("logo_url", value)} onUploadingChange={value => onUploading("logo", value)} />
      <ImageUpload value={image} folder="products" label="Product image" onChange={value => onChange("image_url", value)} onUploadingChange={value => onUploading("image", value)} />
    </fieldset>}
  </article>;
}