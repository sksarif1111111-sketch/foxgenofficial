import { useCallback, useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import { AnnouncementCard } from "@/components/admin/bot-alerts";
import { broadcastCampaignAction, broadcastCampaigns, broadcastPreview, broadcastRunNow, broadcastSaveCampaign, broadcastSetMaster } from "@/lib/broadcasts.functions";
import { broadcastDateTimeToIso, toBroadcastDateTimeInput } from "@/lib/broadcast-schedule";

const card = "rounded-2xl border border-border bg-card p-5 shadow-soft";
const input = "w-full rounded-xl border border-border bg-background px-3 py-2 text-sm";
const KINDS = [
  ["manual", "Custom message"], ["hot_offer", "🔥 Hot offer"], ["available", "✓ Product available"],
  ["low_stock", "📦 Only X left"], ["hurry", "⏳ Hurry"], ["new_product", "🆕 New product"],
  ["coupon", "🎟 Coupon"], ["best_seller", "🏆 Best seller · 30 days"],
] as const;

type Dashboard = Awaited<ReturnType<typeof broadcastCampaigns>>;
type Campaign = Dashboard["campaigns"][number];
const emptyDraft = {
  name: "", kind: "manual" as typeof KINDS[number][0], target: "all" as "all" | "buyers" | "channel",
  channel_chat_id: "", product_id: "", coupon_id: "", message: "", schedule_at: "", repeat_interval: "none" as "none" | "daily" | "weekly",
};

export function BroadcastPanel({ notify, initialMessage = "" }: { notify: (message: string) => void; initialMessage?: string }) {
  const loadFn = useServerFn(broadcastCampaigns);
  const saveFn = useServerFn(broadcastSaveCampaign);
  const actionFn = useServerFn(broadcastCampaignAction);
  const previewFn = useServerFn(broadcastPreview);
  const masterFn = useServerFn(broadcastSetMaster);
  const runFn = useServerFn(broadcastRunNow);
  const [data, setData] = useState<Dashboard | null>(null);
  const [draft, setDraft] = useState(emptyDraft);
  const [editing, setEditing] = useState<string | null>(null);
  const [preview, setPreview] = useState("");
  const [busy, setBusy] = useState(false);
  const [adminChat, setAdminChat] = useState("");

  const load = useCallback(async () => {
    try {
      const result = await loadFn({ data: undefined });
      setData(result);
      setAdminChat(result.adminChatId);
    } catch (error) { notify(error instanceof Error ? error.message : "Could not load broadcasts."); }
  }, [loadFn, notify]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    setDraft((current) => ({ ...current, schedule_at: current.schedule_at || toBroadcastDateTimeInput(new Date(Date.now() + 5 * 60000)) }));
  }, []);
  useEffect(() => {
    if (initialMessage.trim()) setDraft((current) => ({ ...current, kind: "manual", message: initialMessage, name: current.name || "Coupon announcement" }));
  }, [initialMessage]);

  const inputFor = () => ({
    ...(editing ? { id: editing } : {}),
    name: draft.name,
    kind: draft.kind,
    target: draft.target,
    channel_chat_id: draft.channel_chat_id,
    product_id: draft.product_id || null,
    coupon_id: draft.coupon_id || null,
    message: draft.message,
    schedule_at: broadcastDateTimeToIso(draft.schedule_at),
    repeat_interval: draft.repeat_interval,
  });

  const previewCampaign = async () => {
    setBusy(true);
    try {
      const result = await previewFn({ data: { kind: draft.kind, target: draft.target, channel_chat_id: draft.channel_chat_id, product_id: draft.product_id || null, coupon_id: draft.coupon_id || null, message: draft.message } });
      setPreview(result.message);
      if (!result.ok) notify(result.message);
    } catch (error) { notify(error instanceof Error ? error.message : "Preview failed."); }
    finally { setBusy(false); }
  };

  const save = async () => {
    if (!draft.name.trim() || !draft.schedule_at || Number.isNaN(Date.parse(draft.schedule_at))) { notify("Add a campaign name and valid start time."); return; }
    setBusy(true);
    try {
      await saveFn({ data: inputFor() });
      notify("Campaign scheduled. It will send only inside 09:00–22:00 IST.");
      setDraft({ ...emptyDraft, schedule_at: toBroadcastDateTimeInput(new Date(Date.now() + 5 * 60000)) });
      setEditing(null); setPreview("");
      await load();
    } catch (error) { notify(error instanceof Error ? error.message : "Could not save campaign."); }
    finally { setBusy(false); }
  };

  const action = async (id: string, name: "pause" | "resume" | "run_now" | "delete") => {
    if (name === "delete" && !window.confirm("Delete this campaign and its delivery history?")) return;
    setBusy(true);
    try { await actionFn({ data: { id, action: name } }); notify(name === "run_now" ? "Campaign queued now." : "Campaign updated."); await load(); }
    catch (error) { notify(error instanceof Error ? error.message : "Campaign action failed."); }
    finally { setBusy(false); }
  };

  const edit = (campaign: Campaign) => {
    setEditing(campaign.id);
    setDraft({
      name: campaign.name, kind: campaign.kind as typeof draft.kind, target: campaign.target as typeof draft.target,
      channel_chat_id: campaign.channel_chat_id ?? "", product_id: campaign.product_id ?? "", coupon_id: campaign.coupon_id ?? "",
      message: campaign.message, schedule_at: toBroadcastDateTimeInput(new Date(campaign.schedule_at)), repeat_interval: campaign.repeat_interval as typeof draft.repeat_interval,
    });
    setPreview("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <div className="space-y-5">
      <AnnouncementCard notify={notify} />
      <section className={card}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><h2 className="text-lg font-bold">Broadcast autopilot</h2><p className="mt-1 text-sm text-muted-foreground">Real catalogue data · 09:00–22:00 IST · maximum 2 private promotions per user per day</p></div>
          <label className="flex items-center gap-2 text-sm font-medium"><input type="checkbox" checked={data?.masterEnabled ?? false} onChange={async (event) => { try { await masterFn({ data: { enabled: event.target.checked, adminChatId: adminChat } }); await load(); } catch { notify("Could not update autopilot."); } }} />Autopilot on</label>
        </div>
        <div className="mt-4 flex flex-wrap items-end gap-2">
          <label className="min-w-64 flex-1 text-xs text-muted-foreground">Admin alert chat ID (optional)<input className={`${input} mt-1`} value={adminChat} onChange={(event) => setAdminChat(event.target.value)} placeholder="Telegram chat ID" /></label>
          <Button variant="outline" disabled={busy} onClick={() => void masterFn({ data: { enabled: data?.masterEnabled ?? true, adminChatId: adminChat } }).then(load).catch(() => notify("Could not save alert chat."))}>Save alert chat</Button>
          <Button variant="outline" disabled={busy} onClick={() => { setBusy(true); void runFn({ data: undefined }).then((result) => { notify(`Queue: ${result.queued} · sent: ${result.sent} · failed: ${result.failed}${result.paused ? " · autopilot paused for high block rate" : ""}`); return load(); }).catch((error) => notify(error instanceof Error ? error.message : "Worker failed.")).finally(() => setBusy(false)); }}>Process due now</Button>
        </div>
      </section>

      <section className={card}>
        <h3 className="font-semibold">{editing ? "Edit campaign" : "Schedule a campaign"}</h3>
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          <label className="text-xs text-muted-foreground">Campaign name<input className={`${input} mt-1`} value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} maxLength={120} /></label>
          <label className="text-xs text-muted-foreground">Campaign type<select className={`${input} mt-1`} value={draft.kind} onChange={(event) => setDraft({ ...draft, kind: event.target.value as typeof draft.kind })}>{KINDS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>
          <label className="text-xs text-muted-foreground">Audience<select className={`${input} mt-1`} value={draft.target} onChange={(event) => setDraft({ ...draft, target: event.target.value as typeof draft.target })}><option value="all">All users</option><option value="buyers">Buyers only</option><option value="channel">Channel / group</option></select></label>
          {draft.target === "channel" && <label className="text-xs text-muted-foreground">Channel or group chat ID<input className={`${input} mt-1`} value={draft.channel_chat_id} onChange={(event) => setDraft({ ...draft, channel_chat_id: event.target.value })} placeholder="-100… or @channel" /></label>}
          {draft.kind !== "manual" && draft.kind !== "coupon" && <label className="text-xs text-muted-foreground">Product {["hot_offer", "new_product", "best_seller"].includes(draft.kind) ? "(optional automatic choice)" : ""}<select className={`${input} mt-1`} value={draft.product_id} onChange={(event) => setDraft({ ...draft, product_id: event.target.value })}><option value="">Choose automatically</option>{(data?.products ?? []).map((product) => <option key={product.id} value={product.id}>{product.name}{product.shop_published ? "" : " · hidden"}</option>)}</select></label>}
          {draft.kind === "coupon" && <label className="text-xs text-muted-foreground">Coupon<select className={`${input} mt-1`} value={draft.coupon_id} onChange={(event) => setDraft({ ...draft, coupon_id: event.target.value })}><option value="">Choose coupon</option>{(data?.coupons ?? []).map((coupon) => <option key={coupon.id} value={coupon.id}>{coupon.code} · {coupon.discount_type === "percent" ? `${coupon.value}%` : `$${coupon.value}`}{coupon.active ? "" : " · inactive"}</option>)}</select></label>}
          <label className="text-xs text-muted-foreground">Start at (your device time)<input type="datetime-local" className={`${input} mt-1`} value={draft.schedule_at} onChange={(event) => setDraft({ ...draft, schedule_at: event.target.value })} /></label>
          <label className="text-xs text-muted-foreground">Repeat<select className={`${input} mt-1`} value={draft.repeat_interval} onChange={(event) => setDraft({ ...draft, repeat_interval: event.target.value as typeof draft.repeat_interval })}><option value="none">One time</option><option value="daily">Daily</option><option value="weekly">Weekly</option></select></label>
        </div>
        {draft.kind === "manual" && <textarea aria-label="Broadcast message" className={`${input} mt-3`} rows={5} maxLength={3500} value={draft.message} onChange={(event) => setDraft({ ...draft, message: event.target.value })} placeholder="Message with basic Telegram HTML" />}
        <p className="mt-3 text-xs text-muted-foreground">Every private message includes 🔕 Stop offers. Opted-out and blocked users are excluded. Low stock sends only at 1–10 tracked units; new products must be under 7 days old; best seller requires real paid sales.</p>
        <div className="mt-3 flex flex-wrap gap-2"><Button variant="outline" disabled={busy} onClick={() => void previewCampaign()}>Preview real content</Button><Button disabled={busy} onClick={() => void save()}>{editing ? "Save campaign" : "Schedule campaign"}</Button>{editing && <Button variant="ghost" onClick={() => { setEditing(null); setDraft(emptyDraft); }}>Cancel edit</Button>}</div>
        {preview && <div className="mt-4 rounded-xl bg-muted p-4 text-sm whitespace-pre-line"><p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Preview</p>{preview.replace(/<[^>]*>/g, "")}</div>}
      </section>

      <section className="space-y-3">
        <h3 className="font-semibold">Campaigns</h3>
        {(data?.campaigns ?? []).length === 0 && <p className={card}>No campaigns yet.</p>}
        {(data?.campaigns ?? []).map((campaign) => <article key={campaign.id} className={card}>
          <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="font-semibold">{campaign.name}</p><p className="mt-1 text-xs text-muted-foreground">{campaign.kind} · {campaign.target} · {campaign.repeat_interval} · next {new Date(campaign.next_run_at).toLocaleString()}</p></div><span className="rounded-full bg-muted px-3 py-1 text-xs">{campaign.status}</span></div>
          <p className="mt-3 text-xs">Sent {campaign.stats.sent} · Pending {campaign.stats.pending} · Failed {campaign.stats.failed} · Skipped {campaign.stats.skipped}</p>
          <div className="mt-3 flex flex-wrap gap-2"><Button size="sm" variant="outline" onClick={() => edit(campaign)}>Edit</Button><Button size="sm" variant="outline" onClick={() => void action(campaign.id, campaign.status === "paused" ? "resume" : "pause")}>{campaign.status === "paused" ? "Resume" : "Pause"}</Button><Button size="sm" variant="outline" onClick={() => void action(campaign.id, "run_now")}>Run now</Button><Button size="sm" variant="ghost" className="text-destructive" onClick={() => void action(campaign.id, "delete")}>Delete</Button></div>
        </article>)}
      </section>
    </div>
  );
}
