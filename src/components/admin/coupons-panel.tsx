import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { GraduationCap, Loader2, Megaphone, Pencil, Plus, Ticket } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { adminCoupons, adminSaveCoupon, adminSetStudentCoupon, adminToggleCoupon, type AdminCoupon } from "@/lib/coupons.functions";
import { shopAdminProducts } from "@/lib/shopadmin.functions";

type Notify = (message: string) => void;
const field = "h-10 w-full rounded-lg border border-input bg-background px-3 text-sm outline-hidden focus:border-primary";
type Draft = {
  id?: string; code: string; aliases: string; description: string; discount_type: "percent" | "fixed"; value: string;
  min_order_usd: string; max_discount_usd: string; starts_at: string; ends_at: string; max_total_uses: string;
  per_customer_limit: string; product_ids: string[]; website: boolean; telegram: boolean; active: boolean;
};
const blank: Draft = { code: "", aliases: "", description: "", discount_type: "percent", value: "10", min_order_usd: "0", max_discount_usd: "", starts_at: "", ends_at: "", max_total_uses: "", per_customer_limit: "", product_ids: [], website: true, telegram: true, active: true };
const local = (iso: string | null) => (iso ? new Date(new Date(iso).getTime() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16) : "");
const num = (v: string) => (v.trim() === "" ? null : Number(v));

function toDraft(c: AdminCoupon): Draft {
  return { id: c.id, code: c.code, aliases: c.aliases.join(", "), description: c.description ?? "", discount_type: c.discount_type, value: String(c.value), min_order_usd: String(c.min_order_usd), max_discount_usd: c.max_discount_usd?.toString() ?? "", starts_at: local(c.starts_at), ends_at: local(c.ends_at), max_total_uses: c.max_total_uses?.toString() ?? "", per_customer_limit: c.per_customer_limit?.toString() ?? "", product_ids: c.product_ids, website: c.channels.includes("website"), telegram: c.channels.includes("telegram"), active: c.active };
}
const label = (c: Pick<AdminCoupon, "discount_type" | "value">) => (c.discount_type === "percent" ? `${c.value}% off` : `$${c.value} off`);

export function couponAnnouncement(c: AdminCoupon) {
  const until = c.ends_at ? `\n⏳ Valid until ${new Date(c.ends_at).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}` : "";
  return `🎟 <b>Coupon: ${c.code}</b>\n${label(c)}${c.product_ids.length ? " on selected products" : " on every product"}${c.min_order_usd > 0 ? ` (min order $${c.min_order_usd})` : ""}.${until}\nApply it at checkout on the website or in the bot.`;
}

export function CouponsPanel({ notify, onAnnounce }: { notify: Notify; onAnnounce: (text: string) => void }) {
  const fList = useServerFn(adminCoupons);
  const fSave = useServerFn(adminSaveCoupon);
  const fToggle = useServerFn(adminToggleCoupon);
  const fStudent = useServerFn(adminSetStudentCoupon);
  const fProducts = useServerFn(shopAdminProducts);
  const cache = useQueryClient();
  const list = useQuery({ queryKey: ["admin-coupons"], queryFn: () => fList() });
  const products = useQuery({ queryKey: ["admin-products-lite"], queryFn: async () => (await fProducts()) as unknown as { id: string; name: string }[] });
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState("");

  const save = useMutation({
    mutationFn: async (d: Draft) => {
      const aliases = d.aliases.split(",").map((a) => a.trim()).filter(Boolean);
      const channels = [d.website && "website", d.telegram && "telegram"].filter(Boolean) as ("website" | "telegram")[];
      if (!channels.length) throw new Error("Choose at least one place where the coupon works.");
      return fSave({ data: { ...(d.id ? { id: d.id } : {}), code: d.code.trim(), aliases, description: d.description.trim() || null, discount_type: d.discount_type, value: Number(d.value), min_order_usd: Number(d.min_order_usd || 0), max_discount_usd: num(d.max_discount_usd), starts_at: d.starts_at ? new Date(d.starts_at).toISOString() : null, ends_at: d.ends_at ? new Date(d.ends_at).toISOString() : null, max_total_uses: num(d.max_total_uses), per_customer_limit: num(d.per_customer_limit), product_ids: d.product_ids, channels, active: d.active } });
    },
    onSuccess: () => { setDraft(null); setError(""); notify("Coupon saved"); void cache.invalidateQueries({ queryKey: ["admin-coupons"] }); },
    onError: (e) => setError(e instanceof Error ? e.message.replace(/^\[.*?\]\s*/, "") : "Could not save the coupon."),
  });
  const toggle = useMutation({
    mutationFn: (v: { id: string; active: boolean }) => fToggle({ data: v }),
    onSuccess: (_r, v) => { notify(v.active ? "Coupon enabled" : "Coupon disabled"); void cache.invalidateQueries({ queryKey: ["admin-coupons"] }); },
    onError: () => notify("Could not update the coupon."),
  });

  const student = useMutation({
    mutationFn: (id: string | null) => fStudent({ data: { id } }),
    onSuccess: (_r, id) => { notify(id ? "Student voucher updated" : "Student voucher removed"); void cache.invalidateQueries({ queryKey: ["admin-coupons"] }); },
    onError: () => notify("Could not update the student voucher."),
  });

  const rows = list.data ?? [];
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setDraft((d) => (d ? { ...d, [k]: v } : d));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0"><h2 className="flex items-center gap-2 text-lg font-semibold"><Ticket className="size-5 text-primary" /> Coupons</h2><p className="text-sm text-muted-foreground">Discounts are checked and calculated on the server at checkout. The coupon marked as student voucher is the one students see on My account.</p></div>
        <Button onClick={() => { setError(""); setDraft({ ...blank }); }}><Plus className="size-4" /> New coupon</Button>
      </div>
      {list.isLoading ? <div className="flex items-center gap-2 py-10 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Loading…</div>
        : list.isError ? <p className="text-sm text-destructive">Could not load coupons.</p>
        : rows.length === 0 ? <p className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">No coupons yet.</p>
        : (
          <div className="grid gap-3 lg:grid-cols-2">
            {rows.map((c) => {
              const expired = c.ends_at != null && new Date(c.ends_at) < new Date();
              return (
                <div key={c.id} className="rounded-xl border border-border bg-card p-4 shadow-soft">
                  <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
                    <div className="min-w-0">
                      <p className="truncate font-mono text-base font-semibold">{c.code}</p>
                      <p className="text-sm text-muted-foreground">{label(c)} · {c.product_ids.length ? `${c.product_ids.length} products` : "All products"} · {c.channels.join(" + ")}</p>
                      {c.aliases.length > 0 && <p className="truncate text-xs text-muted-foreground">Also accepts: {c.aliases.join(", ")}</p>}
                    </div>
                    <Switch aria-label={`${c.code} active`} checked={c.active} onCheckedChange={(v) => toggle.mutate({ id: c.id, active: v })} />
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2 text-xs">
                    <span className="rounded-md bg-muted px-2 py-1 tabular-nums">Used {c.uses}{c.max_total_uses ? ` / ${c.max_total_uses}` : ""}</span>
                    {c.discount_given.map((g) => <span key={g.currency} className="rounded-md bg-muted px-2 py-1 tabular-nums">Given {g.currency === "INR" ? "₹" : "$"}{g.amount.toFixed(2)}</span>)}
                    {c.per_customer_limit && <span className="rounded-md bg-muted px-2 py-1">{c.per_customer_limit}× per customer</span>}
                    {c.is_student && <span className="inline-flex items-center gap-1 rounded-md bg-primary/10 px-2 py-1 text-primary"><GraduationCap className="size-3.5" /> Student voucher</span>}
                    {!c.active ? <span className="rounded-md bg-muted px-2 py-1 text-muted-foreground">Disabled</span> : expired ? <span className="rounded-md bg-destructive/10 px-2 py-1 text-destructive">Expired</span> : <span className="rounded-md bg-success/10 px-2 py-1 text-success">Live</span>}
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button size="sm" variant="outline" onClick={() => { setError(""); setDraft(toDraft(c)); }}><Pencil className="size-3.5" /> Edit</Button>
                    <Button size="sm" variant="outline" disabled={!c.active || expired} onClick={() => onAnnounce(couponAnnouncement(c))}><Megaphone className="size-3.5" /> Announce to all users</Button>
                    <Button size="sm" variant="outline" disabled={student.isPending} onClick={() => student.mutate(c.is_student ? null : c.id)}><GraduationCap className="size-3.5" /> {c.is_student ? "Remove student voucher" : "Use as student voucher"}</Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

      <Dialog open={draft !== null} onOpenChange={(o) => { if (!o) setDraft(null); }}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogTitle>{draft?.id ? "Edit coupon" : "New coupon"}</DialogTitle>
          {draft && (
            <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); save.mutate(draft); }}>
              <label className="grid gap-1 text-sm">Code<input required className={field} value={draft.code} onChange={(e) => set("code", e.target.value.toUpperCase())} maxLength={40} /></label>
              <label className="grid gap-1 text-sm">Also accept (comma separated)<input className={field} value={draft.aliases} onChange={(e) => set("aliases", e.target.value.toUpperCase())} /></label>
              <div className="grid grid-cols-2 gap-3">
                <label className="grid gap-1 text-sm">Type<select className={field} value={draft.discount_type} onChange={(e) => set("discount_type", e.target.value as Draft["discount_type"])}><option value="percent">Percent %</option><option value="fixed">Fixed $</option></select></label>
                <label className="grid gap-1 text-sm">Value<input required type="number" min="0.01" step="0.01" className={field} value={draft.value} onChange={(e) => set("value", e.target.value)} /></label>
                <label className="grid gap-1 text-sm">Min order ($)<input type="number" min="0" step="0.01" className={field} value={draft.min_order_usd} onChange={(e) => set("min_order_usd", e.target.value)} /></label>
                <label className="grid gap-1 text-sm">Max discount ($)<input type="number" min="0.01" step="0.01" className={field} value={draft.max_discount_usd} onChange={(e) => set("max_discount_usd", e.target.value)} placeholder="No limit" /></label>
                <label className="grid gap-1 text-sm">Starts<input type="datetime-local" className={field} value={draft.starts_at} onChange={(e) => set("starts_at", e.target.value)} /></label>
                <label className="grid gap-1 text-sm">Ends<input type="datetime-local" className={field} value={draft.ends_at} onChange={(e) => set("ends_at", e.target.value)} /></label>
                <label className="grid gap-1 text-sm">Max total uses<input type="number" min="1" className={field} value={draft.max_total_uses} onChange={(e) => set("max_total_uses", e.target.value)} placeholder="Unlimited" /></label>
                <label className="grid gap-1 text-sm">Per customer<input type="number" min="1" className={field} value={draft.per_customer_limit} onChange={(e) => set("per_customer_limit", e.target.value)} placeholder="Unlimited" /></label>
              </div>
              <label className="grid gap-1 text-sm">Note<input className={field} value={draft.description} onChange={(e) => set("description", e.target.value)} maxLength={200} /></label>
              <fieldset className="grid gap-1 text-sm"><legend className="mb-1">Products (none selected = all products)</legend>
                <div className="max-h-40 overflow-y-auto rounded-lg border border-border p-2">
                  {(products.data ?? []).map((p) => (
                    <label key={p.id} className="flex items-center gap-2 py-1"><input type="checkbox" checked={draft.product_ids.includes(p.id)} onChange={(e) => set("product_ids", e.target.checked ? [...draft.product_ids, p.id] : draft.product_ids.filter((x) => x !== p.id))} /><span className="truncate">{p.name}</span></label>
                  ))}
                </div>
              </fieldset>
              <div className="flex flex-wrap gap-4 text-sm">
                <label className="flex items-center gap-2"><input type="checkbox" checked={draft.website} onChange={(e) => set("website", e.target.checked)} /> Website</label>
                <label className="flex items-center gap-2"><input type="checkbox" checked={draft.telegram} onChange={(e) => set("telegram", e.target.checked)} /> Telegram bot</label>
                <label className="flex items-center gap-2"><input type="checkbox" checked={draft.active} onChange={(e) => set("active", e.target.checked)} /> Active</label>
              </div>
              {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
              <div className="flex justify-end gap-2"><Button type="button" variant="ghost" onClick={() => setDraft(null)}>Cancel</Button><Button type="submit" disabled={save.isPending}>{save.isPending ? "Saving…" : "Save coupon"}</Button></div>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
