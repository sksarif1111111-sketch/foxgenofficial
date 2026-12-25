import { walletUsd } from "@/lib/wallet-rate";
import { adminProductGroup, orderAdminProducts, resellerStockWaiting } from "@/lib/admin-product-order";
import { ProductPasteSetup } from "@/components/admin/product-setup";
import { buildProductPayload, publishedStatus, type ProductIssue } from "@/lib/product-form";
import { orderSourceLabel, supplierLabel } from "@/lib/product-source";
import type { ProductSetupResult } from "@/lib/product-setup";
import { InventoryManager } from "@/components/admin/inventory-manager";
import { marketplaceAssignInventory } from "@/lib/marketplace-admin.functions";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { BotSendProgress, useBotAlertPump } from "@/components/admin/bot-alerts";
import { botNotifyProduct } from "@/lib/bot-alerts.functions";
import { DeliveryCountdown } from "@/components/admin/delivery-countdown";
import { memberLabel } from "@/lib/member-number";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ImageUpload } from "@/components/admin/image-upload";
import { QuickProductEditor } from "@/components/admin/quick-product-editor";
import { ProductPriceDownload } from "@/components/admin/product-price-download";
import { useServerFn } from "@tanstack/react-start";
import { adminSaveSettings } from "@/lib/hubadmin.functions";
import {
  shopAddFulfillment,
  shopAdminProducts,
  shopApproveOrder,
  shopDraftEmail,
  shopDuplicateProduct,
  shopOrderDetail,
  shopSaveEmailDraft,
  shopOrders,
  shopPaymentMethods,
  shopRejectOrder,
  shopRequestInfo,
  shopSavePaymentMethod,
  shopSaveProduct,
  shopSendDelivery,
  shopSendTelegramDelivery,
  shopSetProductState,
  shopReviewNewProducts,
  shopSetupAllProducts,
  shopDeleteProduct,
  shopSummary,
  shopWalletAccounts,
  shopWalletTopUp,
  shopWalletPendingTopUps,
  shopWalletReviewTopUp,
  shopWalletDeduct,
  type BuyingSummary,
} from "@/lib/shopadmin.functions";

type Notify = (message: string) => void;
type Row = Record<string, unknown>;

const card = "rounded-2xl border border-border bg-card/60 p-5 backdrop-blur";
const input = "w-full rounded-xl border border-border bg-background px-3 py-2 text-base sm:text-sm";
const primaryBtn = "rounded-xl bg-primary px-4 py-2 text-xs font-bold text-primary-foreground";
const ghostBtn = "rounded-xl border border-border px-4 py-2 text-xs font-bold text-muted-foreground";

const STATUSES = [
  "all",
  "overdue",
  "awaiting_payment",
  "payment_submitted",
  "awaiting_email",
  "under_review",
  "payment_confirmed",
  "awaiting_fulfillment",
  "delivered",
  "rejected",
  "expired",
  "cancelled",
];

const DELIVERY_REASONS: Record<string, string> = {
  domain_not_verified: "The store's email domain is not verified yet, so the email could not be sent. The buyer can still see the details under My orders.",
  emails_disabled: "App emails are turned off for this project.",
  rate_limited: "The hourly email limit was reached. Try again in a few minutes.",
  recipient_suppressed: "This email address has unsubscribed or bounced, so no email was sent.",
  telegram_order: "This is a Telegram order; it is delivered in the buyer's bot chat, not by email.",
  no_delivery_material: "Add a delivery link, activation code or workspace instructions first.",
  payment_not_confirmed: "Approve the payment before sending delivery.",
  no_email: "This order has no confirmed delivery email yet.",
  telegram_material_too_long: "Delivery material is too long for one Telegram message. Shorten it or use email.",
  telegram_send_failed: "Telegram could not deliver. Check the delivery job and retry.",
  blocked: "The customer has blocked the bot. The order stays waiting; retry after they unblock it.",
  no_telegram: "This order has no Telegram chat to deliver to.",
  delivery_in_progress: "Delivery is already in progress.",
  delivery_uncertain: "Telegram delivery could not be confirmed. Check with the customer before another send; automatic retries are blocked.",
  delivery_failed: "Nothing was delivered. The order is still waiting for fulfillment. Check the channel results and retry.",
  email_send_failed: "The email provider rejected the send. See the delivery jobs list for the error.",
  sent: "Delivery email sent.",
  pending: "Payment approved. Add delivery material, then send.",
};

/** Which supplier API a product comes from and which channel its orders came from. */
function ProductSource({ row }: { row: Row }) {
  const name = row["supplier_name"] ? String(row["supplier_name"]) : null;
  return (
    <span className="mt-0.5 block space-y-0.5 text-xs text-muted-foreground" data-testid="product-source">
      <span className="block truncate"><span className="font-medium text-foreground">Source:</span> {supplierLabel(name, String(row["supplier_host"] ?? ""))}</span>
      <span className="block truncate"><span className="font-medium text-foreground">Orders:</span> {orderSourceLabel({ website: Number(row["orders_website"] ?? 0), telegram: Number(row["orders_telegram"] ?? 0) })}</span>
    </span>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-1">
      <span className="text-[11px] uppercase tracking-widest text-muted-foreground">{label}</span>
      {children}
    </label>
  );
}

/* --------------------------------- Buying --------------------------------- */

export function BuyingPanel({ notify }: { notify: Notify }) {
  const fSummary = useServerFn(shopSummary);
  const fAssignInventory = useServerFn(marketplaceAssignInventory);
  const fOrders = useServerFn(shopOrders);
  const fDetail = useServerFn(shopOrderDetail);
  const fApprove = useServerFn(shopApproveOrder);
  const fReject = useServerFn(shopRejectOrder);
  const fInfo = useServerFn(shopRequestInfo);
  const fFulfill = useServerFn(shopAddFulfillment);
  const fSend = useServerFn(shopSendDelivery);
  const fSendTelegram = useServerFn(shopSendTelegramDelivery);
  const [now, setNow] = useState(0);
  useEffect(() => { setNow(Date.now()); const timer = setInterval(() => setNow(Date.now()), 5000); return () => clearInterval(timer); }, []);
  const fDraftEmail = useServerFn(shopDraftEmail);
  const fSaveEmail = useServerFn(shopSaveEmailDraft);
  const fSaveSettings = useServerFn(adminSaveSettings);
  const [slaDraft, setSlaDraft] = useState("30");
  const [inrDraft, setInrDraft] = useState("100");

  const [summary, setSummary] = useState<BuyingSummary | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [status, setStatus] = useState("all");
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState<Awaited<ReturnType<typeof shopOrderDetail>> | null>(null);
  const [notes, setNotes] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [loading,setLoading] = useState(true);
  const [loadError,setLoadError] = useState('');
  const [deliveryResult,setDeliveryResult] = useState<{sent:boolean;channels:Record<string,string>} | null>(null);
  const loadVersion=useRef(0);
  const [reason, setReason] = useState("");
  const [material, setMaterial] = useState("");
  const [kind, setKind] = useState<"link" | "code" | "instructions">("link");
  const [emailSubject, setEmailSubject] = useState("");
  const [emailBody, setEmailBody] = useState("");
  const [drafting, setDrafting] = useState(false);
  const [busy, setBusy] = useState(false);
  const actionLock = useRef(false);

  const load = useCallback(async () => {
    const version=++loadVersion.current;setLoading(true);setLoadError('');
    try {
      const [s, o] = await Promise.all([fSummary({ data: undefined }), fOrders({ data: { status, search } })]);
      if(version!==loadVersion.current)return;
      setSummary(s);setSlaDraft(String(s.deliverySlaMinutes));setInrDraft(String(s.inrPerUsd));setRows(o as Row[]);
    } catch {if(version===loadVersion.current)setLoadError('Could not load orders. Try Refresh.');}
    finally {if(version===loadVersion.current)setLoading(false);}
  }, [fOrders, fSummary, search, status]);

  useEffect(() => {
    void load();
  }, [load]);

  const openOrder = async (id: string) => {
    const detail = await fDetail({ data: { id } });
    setOpen(detail);
    setNotes("");
    setReason("");
    setMaterial("");
    setEmailSubject(String((detail.order as Row)["email_subject"] ?? ""));
    setEmailBody(String((detail.order as Row)["email_body"] ?? ""));
  };

  const act = async (fn: () => Promise<void>) => {
    if(actionLock.current)return;actionLock.current=true;
    setBusy(true);
    try {
      await fn();
      await load();
    } catch (error) {
      notify(error instanceof Error ? error.message : "Action failed.");
    } finally {
      actionLock.current=false;setBusy(false);
    }
  };

  return (
    <section className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        {[
          ["Pending review", summary?.pendingReview],
          ["Awaiting email", summary?.awaitingEmail],
          ["Awaiting delivery", summary?.awaitingDelivery],
          ["Completed", summary?.completed],
          ["Rejected", summary?.rejected],
          ["Orders overdue", now ? (summary?.deliveryDeadlines ?? []).filter(t => Date.parse(t) + (summary?.deliverySlaMinutes ?? 30) * 60000 <= now).length : summary?.ordersOverdue],
        ].map(([label, value]) => (
          <div key={String(label)} className={card}>
            <p className="text-[11px] uppercase tracking-widest text-muted-foreground">{label}</p>
            <p className="text-2xl font-black">{value ?? 0}</p>
          </div>
        ))}
      </div>

      {summary && <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{[["Orders today",summary.operations.today.orders],["Delivered today",summary.operations.today.delivered],["Overdue",summary.operations.overdue],["Wallet change today",`$${summary.operations.walletChange.toFixed(2)}`]].map(([label,value])=><div key={label} className={card}><p className="text-xs text-muted-foreground">{label}</p><p className="text-xl font-bold font-mono">{value}</p></div>)}</div>}
      <p className="text-xs text-muted-foreground">CRM sync · {summary?.crmSync.configured ? "Connected" : "Key missing"} · Last success: {summary?.crmSync.lastSuccess ? new Date(summary.crmSync.lastSuccess).toLocaleString() : "Not yet"} · {summary?.crmSync.pending ?? 0} queued · <span className={summary?.crmSync.stuck ? "text-destructive" : ""}>{summary?.crmSync.stuck ?? 0} stuck (5+ attempts)</span></p>
      <div className="flex flex-wrap items-end gap-3">
        <Field label="Delivery SLA (minutes)"><input type="number" min="1" max="1440" value={slaDraft} onChange={e => setSlaDraft(e.target.value)} className={input} /></Field>
        <Button variant="outline" disabled={busy} onClick={() => void act(async () => {
          const minutes = Number(slaDraft);
          if (!Number.isInteger(minutes) || minutes < 1 || minutes > 1440) throw new Error("Enter 1–1440 minutes.");
          await fSaveSettings({ data: { values: { shop_delivery_sla_minutes: String(minutes) } } });
          notify("Delivery SLA saved.");
        })}>Save SLA</Button>
        <Field label="INR per USD"><input type="number" min="1" max="10000" step="0.01" value={inrDraft} onChange={e => setInrDraft(e.target.value)} className={input} /></Field>
        <Button variant="outline" disabled={busy} onClick={() => void act(async () => {
          const rate = Number(inrDraft);
          if (!Number.isFinite(rate) || rate < 1 || rate > 10000) throw new Error("Enter an INR rate between 1 and 10,000.");
          await fSaveSettings({ data: { values: { inr_per_usd: String(rate) } } });
          notify("INR display rate saved. Existing configured INR prices stay unchanged.");
        })}>Save INR rate</Button>
      </div>
      <div className={card}>
        <p className="text-[11px] uppercase tracking-widest text-muted-foreground">Confirmed revenue by currency</p>
        <div className="mt-2 flex flex-wrap gap-4">
          {(summary?.revenue ?? []).length === 0 && <span className="text-sm text-muted-foreground">No confirmed orders yet.</span>}
          {(summary?.revenue ?? []).map((entry) => (
            <span key={entry.currency} className="text-lg font-black">
              {entry.currency === "XTR" ? `${entry.total} ⭐ XTR` : `${entry.total.toFixed(2)} ${entry.currency}`}
            </span>
          ))}
        </div>
      </div>

      <div className={`${card} flex flex-wrap items-end gap-3`}>
        <Field label="Status">
          <select value={status} onChange={(e) => setStatus(e.target.value)} className={input}>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Search order / email / reference">
          <input value={search} onChange={(e) => setSearch(e.target.value)} className={input} />
        </Field>
        <Button variant="ghost" type="button" className={ghostBtn} onClick={() => void load()}>
          Refresh
        </Button>
      </div>

      {loadError && <p role="alert" className="text-destructive">{loadError}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm text-muted-foreground">{selected.length} selected</span>
        <Button variant="outline" disabled={busy||!selected.length} onClick={()=>{
          if(!window.confirm(`Approve payment for ${selected.length} selected orders? Verified payments only. This does not send delivery material.`))return;
          void act(async()=>{let done=0;const failures:string[]=[];for(const id of selected){try{await fApprove({data:{id,notes:'Bulk approval from Admin'}});done++;}catch{failures.push(id);}}setSelected(failures);notify(`${done} approved; ${failures.length} could not be approved. Failed orders remain selected.`);});
        }}>Approve selected</Button>
        <Button variant="outline" disabled={busy||!selected.length||reason.trim().length<3} onClick={()=>{
          if(!window.confirm(`Reject ${selected.length} selected orders with reason: ${reason}? Customers will be notified and reserved stock released.`))return;
          void act(async()=>{let done=0;const failures:string[]=[];for(const id of selected){try{await fReject({data:{id,reason}});done++;}catch{failures.push(id);}}setSelected(failures);notify(`${done} rejected; ${failures.length} could not be rejected.`);});
        }}>Reject selected</Button>
        <input aria-label="Bulk rejection reason" className={input+' max-w-xs'} value={reason} onChange={e=>setReason(e.target.value)} placeholder="Rejection reason" />
      </div>
      <div className="space-y-3">
        {loading && Array.from({length:3},(_,i)=><div key={i} className="h-32 animate-pulse rounded-lg bg-muted" />)}
        {!loading && rows.length === 0 && <p className="text-sm text-muted-foreground">No orders match these filters.</p>}
        {rows.map((row) => (
          <article key={String(row["id"])} className={`${card} space-y-2`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="flex items-center gap-2"><input type="checkbox" aria-label={`Select ${String(row['order_number'])}`} disabled={busy||!['payment_submitted','under_review','awaiting_email'].includes(String(row['status']))} checked={selected.includes(String(row['id']))} onChange={e=>setSelected(p=>e.target.checked?[...p,String(row['id'])]:p.filter(id=>id!==row['id']))} /><span className="font-bold">{String(row["order_number"])}</span></label>
              <div className="flex flex-wrap items-center gap-2"><DeliveryCountdown order={row as { status: string; confirmed_at: string | null; delivered_at: string | null }} minutes={summary?.deliverySlaMinutes ?? 30} now={now} /><span className="rounded-full border border-border px-3 py-1 text-xs">{String(row["status"])}</span></div>
            </div>
            <p className="text-sm text-muted-foreground">
              {(row["items"] as Array<{ product_name: string; quantity: number }>)
                .map((i) => `${i.product_name} x${i.quantity}`)
                .join(", ")}
            </p>
            <p className="text-sm">
              {row["currency"] === "XTR"
                ? `${row["stars_total"] ?? 0} ⭐`
                : `${Number(row["total"] ?? 0).toFixed(2)} ${String(row["currency"])}`}{" "}
              · {String(row["payment_method_name"] ?? "—")} · {String(row["customer_name"] ?? "—")}
            </p>
            {row["delivery_emails"] ? (
              <p className="flex items-center gap-2 text-xs text-muted-foreground">
                {String(row["delivery_emails"])}
                <Button variant="ghost"
                  type="button"
                  className={ghostBtn}
                  onClick={() => void navigator.clipboard.writeText(String(row["delivery_emails"]))}
                >
                  Copy Email
                </Button>
              </p>
            ) : null}
            {row["payment_reference"] ? (
              <p className="text-xs text-muted-foreground">Reference: {String(row["payment_reference"])}</p>
            ) : null}
            <Button variant="ghost" type="button" className={primaryBtn} onClick={() => void openOrder(String(row["id"]))}>
              View Order
            </Button>
          </article>
        ))}
      </div>

      {open && (
        <div className={`${card} space-y-4 border-primary/40`}>
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-black">Order {String(open.order["order_number"])}</h3>
            <Button variant="ghost" type="button" className={ghostBtn} onClick={() => setOpen(null)}>
              Close
            </Button>
          </div>
          <div className="grid gap-2 text-sm sm:grid-cols-2">
            <p className="flex flex-wrap items-center gap-2">Status: {String(open.order["status"])} <DeliveryCountdown order={open.order} minutes={summary?.deliverySlaMinutes ?? 30} now={now} /></p>
            <p>
              Amount:{" "}
              {open.order["currency"] === "XTR"
                ? `${open.order["stars_total"] ?? 0} ⭐`
                : `${Number(open.order["total"] ?? 0).toFixed(2)} ${String(open.order["currency"])}`}
            </p>
            <p>Method: {String(open.order["payment_method_name"] ?? "—")}</p>
            <p>Recipient used: {String(open.order["payment_recipient"] ?? "—")}</p>
            <p>Reference: {String(open.order["payment_reference"] ?? "—")}</p>
            <p>Evidence: {open.order.payment_evidence_url ? <a href={`/api/admin/payment-proof/${open.order.id}`} target="_blank" rel="noreferrer" className="text-primary">View private screenshot</a> : "—"}</p>
            <p>Emails: {String(open.order["delivery_emails"] ?? "—")}</p>
            <p>
              Telegram: {open.telegram?.username ? `@${open.telegram.username}` : "—"}{" "}
              {open.telegram?.telegram_user_id ?? ""}
            </p>
            <p>Stock reserved: {open.order["stock_reserved"] ? "yes" : "no"}</p>
            <p>Stock consumed: {open.order["stock_consumed"] ? "yes" : "no"}</p>
          </div>

          {deliveryResult && <div role="status" className={`rounded-lg border p-3 text-sm ${deliveryResult.sent?'border-success/30 text-success':'border-destructive/30 bg-destructive/10 text-destructive'}`}><p className="font-semibold">{deliveryResult.sent?'Delivery result':'Nothing sent — waiting for fulfillment'}</p>{Object.entries(deliveryResult.channels).map(([channel,result])=><p key={channel}>{channel}: {DELIVERY_REASONS[result]??result.replaceAll('_',' ')}</p>)}</div>}
          <div className="space-y-2">
            <Field label="Review notes (optional)">
              <input value={notes} onChange={(e) => setNotes(e.target.value)} className={input} />
            </Field>
            <div className="flex flex-wrap gap-2">
              <Button variant="ghost"
                type="button"
                disabled={busy}
                className={primaryBtn}
                onClick={() =>
                  void act(async () => {
                    const result = await fApprove({ data: { id: String(open.order["id"]), notes } });
                    notify(DELIVERY_REASONS[result.delivery ?? "pending"] ?? "Payment approved.");
                    await openOrder(String(open.order["id"]));
                  })
                }
              >
                {busy?"Processing…":"Approve Payment"}
              </Button>
              <Button variant="ghost"
                type="button"
                disabled={busy}
                className={primaryBtn}
                onClick={() =>
                  void act(async () => {
                    if(!window.confirm(`Approve ${open.order.order_number} and send its saved delivery material to ${[open.order.delivery_emails,open.order.telegram_user_id?`Telegram ${open.order.telegram_user_id}`:null].filter(Boolean).join(' and ') || 'its configured delivery channel'}?`))return;
                    const result = await fApprove({ data: { id: String(open.order["id"]), notes, send: true } });
                    setDeliveryResult({sent:result.ok,channels:result.channels??{}});
                    notify(DELIVERY_REASONS[result.delivery ?? "pending"] ?? "Done.");
                    await openOrder(String(open.order["id"]));
                  })
                }
              >
                {busy?"Processing…":"Approve and Send"}
              </Button>
              {open.order.delivery_emails && (              <Button variant="ghost"
                type="button"
                disabled={busy}
                className={ghostBtn}
                onClick={() =>
                  void act(async () => {
                    const result = await fSend({ data: { id: String(open.order["id"]) } });
                    notify(result.ok ? "Delivery email sent." : (DELIVERY_REASONS[result.reason ?? ""] ?? "Delivery failed."));
                    await openOrder(String(open.order["id"]));
                  })
                }
              >
                {busy?"Processing…":"Send Email"}
              </Button>)}
              {open.order.telegram_user_id != null && <Button type="button" variant="outline" disabled={busy} className={ghostBtn} onClick={() => void act(async () => {
                const result = await fSendTelegram({ data: { id: open.order.id } });
                notify(result.ok ? "Telegram delivery sent." : (DELIVERY_REASONS[result.reason ?? ""] ?? "Telegram delivery failed. Check delivery jobs."));
                await openOrder(open.order.id);
              })}>Send Telegram</Button>}
            </div>
            <Field label="Rejection reason or information request">
              <input value={reason} onChange={(e) => setReason(e.target.value)} className={input} />
            </Field>
            <div className="flex flex-wrap gap-2">
              <Button variant="ghost"
                type="button"
                disabled={busy || reason.trim().length < 3}
                className={ghostBtn}
                onClick={() =>
                  void act(async () => {
                    if(!window.confirm(`Reject ${open.order.order_number}? Reason: ${reason}. The customer will be notified.`))return;
                    await fReject({ data: { id: String(open.order["id"]), reason } });
                    notify("Order rejected and the customer was notified.");
                    setOpen(null);
                  })
                }
              >
                {busy?"Processing…":"Reject Payment"}
              </Button>
              <Button variant="ghost"
                type="button"
                disabled={busy || reason.trim().length < 3}
                className={ghostBtn}
                onClick={() =>
                  void act(async () => {
                    await fInfo({ data: { id: String(open.order["id"]), message: reason } });
                    notify("Information request sent.");
                  })
                }
              >
                Request More Information
              </Button>
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-sm font-bold">Delivery material</p>
            <Button variant="outline" disabled={busy} onClick={()=>void act(async()=>{const r=await fAssignInventory({data:{id:open.order.id}});notify(`${r.assigned} private items assigned.`);await openOrder(open.order.id);})}>Assign private inventory</Button>
            {open.fulfillments.map((f: Row) => (
              <p key={String(f["id"])} className="whitespace-pre-line rounded-xl border border-border p-3 text-xs">
                [{String(f["kind"])}] {String(f["content"])}
              </p>
            ))}
            <div className="flex flex-wrap items-end gap-2">
              <Field label="Type">
                <select value={kind} onChange={(e) => setKind(e.target.value as typeof kind)} className={input}>
                  <option value="link">Delivery link</option>
                  <option value="code">Activation code</option>
                  <option value="instructions">Workspace invitation instructions</option>
                </select>
              </Field>
              <Field label="Content">
                <input value={material} onChange={(e) => setMaterial(e.target.value)} className={input} />
              </Field>
              <Button variant="ghost"
                type="button"
                disabled={busy || material.trim().length < 3}
                className={primaryBtn}
                onClick={() =>
                  void act(async () => {
                    await fFulfill({ data: { id: String(open.order["id"]), kind, content: material } });
                    setMaterial("");
                    notify("Delivery material saved.");
                    await openOrder(String(open.order["id"]));
                  })
                }
              >
                Add
              </Button>
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-sm font-bold">Fulfillment email</p>
            <p className="text-xs text-muted-foreground">
              Draft the email automatically from this order (order ID, email, duration, credits, delivery material and
              payment details), review it, then save. A saved draft is what gets sent.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button variant="ghost"
                type="button"
                disabled={busy || drafting}
                className={primaryBtn}
                onClick={() => {
                  setDrafting(true);
                  void (async () => {
                    try {
                      const draftEmail = await fDraftEmail({ data: { id: String(open.order["id"]) } });
                      setEmailSubject(draftEmail.subject);
                      setEmailBody(draftEmail.body);
                      notify("Draft ready. Review it and save before sending.");
                    } catch (error) {
                      notify(error instanceof Error ? error.message : "Could not write the draft.");
                    } finally {
                      setDrafting(false);
                    }
                  })();
                }}
              >
                {drafting ? "Writing draft…" : "Draft with AI"}
              </Button>
              <Button variant="ghost"
                type="button"
                disabled={busy || emailSubject.trim().length < 3 || emailBody.trim().length < 10}
                className={ghostBtn}
                onClick={() =>
                  void act(async () => {
                    await fSaveEmail({
                      data: { id: String(open.order["id"]), subject: emailSubject, body: emailBody },
                    });
                    notify("Email draft saved.");
                    await openOrder(String(open.order["id"]));
                  })
                }
              >
                Save draft
              </Button>
            </div>
            <Field label="Subject">
              <input value={emailSubject} onChange={(e) => setEmailSubject(e.target.value)} className={input} />
            </Field>
            <Field label="Body">
              <textarea
                value={emailBody}
                onChange={(e) => setEmailBody(e.target.value)}
                rows={12}
                className={`${input} font-mono text-xs`}
              />
            </Field>
          </div>


          <div className="space-y-1">
            <p className="text-sm font-bold">Audit timeline</p>
            {open.events.map((e: Row) => (
              <p key={String(e["id"])} className="text-xs text-muted-foreground">
                {new Date(String(e["created_at"])).toLocaleString()} · {String(e["event"])} · {String(e["actor"] ?? "")}{" "}
                {String(e["details"] ?? "")}
              </p>
            ))}
          </div>

          <div className="space-y-1">
            <p className="text-sm font-bold">Delivery jobs</p>
            {open.jobs.length === 0 && <p className="text-xs text-muted-foreground">No delivery attempts yet.</p>}
            {open.jobs.map((j: Row) => (
              <p key={String(j["id"])} className="text-xs text-muted-foreground">
                {String(j["channel"])} → {String(j["target"] ?? "")} · {String(j["status"])}{" "}
                {j["last_error"] ? `· ${String(j["last_error"])}` : ""}
              </p>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

/* ------------------------------- Shop products ----------------------------- */

const emptyProduct = {
  name: "",
  slug: "",
  emoji: "",
  short_description: "",
  description: "",
  features: "",
  terms: "",
  image_url: "",
  logo_url: "",
  featured: false,
  own_stock: false,
  reseller_product_id: "",
  duration_label: "",
  warranty_label: "",
  activation_method: "",
  delivery_time: "",
  requirements: "",
  activation_steps: "",
  important_notes: "",
  replacement_policy: "",
  extra_sections: [] as Array<{ title: string; text: string }>,
  category_id: "",
  min_per_order: "1",
  credits_per_interval: "",
  renewal_interval: "",
  price_usdt: "",
  price_inr: "",
  price_stars: "",
  stock_mode: "manual",
  stock_quantity: "",
  max_per_order: "1",
  availability: "in_stock",
  shop_published: false,
  shop_order: "0",
  delivery_method: "email_manual",
  requires_buyer_email: true,
  installation_instructions: "",
  private_delivery_notes: "",
  download_url: "",
  status: "active",
};

type Draft = typeof emptyProduct & { id?: string };

function EditorSection({ title, open: initial = false, error = false, children }: { title: string; open?: boolean; error?: boolean; children: React.ReactNode }) {
  const [open, setOpen] = useState(initial);
  // A section holding something to fix opens itself, so the owner never hunts for the problem.
  useEffect(() => { if (error) setOpen(true); }, [error]);
  return (
    <details open={open} onToggle={(event) => setOpen(event.currentTarget.open)} className={`group rounded-xl border bg-card ${error ? "border-destructive/60" : "border-border"}`}>
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 text-sm font-bold [&::-webkit-details-marker]:hidden">
        <span className="flex items-center gap-2">{title}{error && <span className="rounded-full bg-destructive/10 px-2 py-0.5 text-[11px] font-semibold text-destructive">Needs fixing</span>}</span>
        <span className="text-xs font-medium text-muted-foreground group-open:hidden">Open</span>
        <span className="hidden text-xs font-medium text-muted-foreground group-open:inline">Close</span>
      </summary>
      <div className="space-y-3 border-t border-border p-4">{children}</div>
    </details>
  );
}

type NotifyKind = "product_new" | "product_hot";
function NotifyMenu({ disabled, large = false, onPick }: { disabled: boolean; large?: boolean; onPick: (kind: NotifyKind) => void }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="outline" disabled={disabled} className={large ? "h-11 px-3" : "rounded-xl px-4 py-2 text-xs font-bold"}>🔔 Notify</Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-52">
        <DropdownMenuItem onSelect={() => onPick("product_hot")}>🔥 Hot product</DropdownMenuItem>
        <DropdownMenuItem onSelect={() => onPick("product_new")}>🆕 New product</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function ShopProductsPanel({ notify }: { notify: Notify }) {
  const [quickOpen, setQuickOpen] = useState(false);
  const fNotify = useServerFn(botNotifyProduct);
  const pump = useBotAlertPump();
  const [announce, setAnnounce] = useState(true);
  const fProducts = useServerFn(shopAdminProducts);
  const [busy,setBusy]=useState(false);
  const actionLock=useRef(false);
  const [loading,setLoading]=useState(true);
  const fSetupAll = useServerFn(shopSetupAllProducts);
  const fSave = useServerFn(shopSaveProduct);
  const fDuplicate = useServerFn(shopDuplicateProduct);
  const fState = useServerFn(shopSetProductState);
  const fReview = useServerFn(shopReviewNewProducts);
  const [view, setView] = useState<"all" | "published" | "unpublished" | "stock" | "new">("all");
  const fDeleteProduct = useServerFn(shopDeleteProduct);
  const fMethods = useServerFn(shopPaymentMethods);
  const [query, setQuery] = useState("");
  const [sourceFilter, setSourceFilter] = useState<"all" | "manual" | "api" | "featured">("all");
  const fSaveMethod = useServerFn(shopSavePaymentMethod);

  const [rows, setRows] = useState<Row[]>([]);
  const [methods, setMethods] = useState<Row[]>([]);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [issues, setIssues] = useState<ProductIssue[]>([]);
  const [saveError, setSaveError] = useState("");
  const [wide, setWide] = useState(false);
  const firstLoad = useRef(true);
  const openEditor = (next: Draft) => {
    setIssues([]); setSaveError("");
    setWide(window.matchMedia("(min-width: 1024px)").matches);
    setDraft(next);
  };
  const flagged = (section: ProductIssue["section"]) => issues.some((issue) => issue.section === section);

  const load = useCallback(async () => {
    // Only the first load shows a placeholder; later refreshes keep the list still so the page never jumps.
    setLoading(firstLoad.current);
    try {
    const [p, m] = await Promise.all([fProducts({ data: undefined }), fMethods({ data: undefined })]);
    setRows(p as Row[]);
    setMethods(m as Row[]);
    } catch { notify("Could not load products. Refresh this page to retry."); } finally {firstLoad.current=false;setLoading(false);}
  }, [fMethods, fProducts]);

  useEffect(() => {
    void load();
  }, [load]);

  const visibleRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return orderAdminProducts(rows.filter((row) => {
      if (q && !String(row["name"] ?? "").toLowerCase().includes(q)) return false;
      // New reseller arrivals wait in their own box and stay out of every other list.
      const group = adminProductGroup(row);
      if ((group === "new") !== (view === "new")) return false;
      if (view === "published" && group !== "published") return false;
      if (view === "unpublished" && group !== "unpublished") return false;
      if (view === "stock" && !resellerStockWaiting(row)) return false;
      if (sourceFilter === "manual") return !row["reseller_product_id"];
      if (sourceFilter === "api") return Boolean(row["reseller_product_id"]);
      if (sourceFilter === "featured") return row["featured"] === true;
      return true;
    }));
  }, [rows, query, sourceFilter, view]);

  const act = async (fn: () => Promise<unknown>, ok: string) => {
    if(actionLock.current)return;actionLock.current=true;setBusy(true);
    try {
      await fn();
      notify(ok);
      await load();
    } catch (error) {
      notify(error instanceof Error ? error.message : "Action failed.");
    } finally {actionLock.current=false;setBusy(false);}
  };

  const notifyBot = async (row: Row, kind: NotifyKind) => {
    if (actionLock.current) return;
    const label = kind === "product_hot" ? "Hot product" : "New product";
    if (!window.confirm(`Send “${label}” for ${String(row["name"])} to all bot users now?`)) return;
    actionLock.current = true; setBusy(true);
    try {
      const result = await fNotify({ data: { id: String(row["id"]), kind } });
      if (!result.ok) { notify(result.reason); return; }
      notify(result.heldUntil ? `${label} notification queued for ${result.audience} bot users. It goes out at 9:00 AM IST.` : `${label} notification is going out to ${result.audience} bot users.`);
      void pump.start();
    } catch (error) {
      notify(error instanceof Error ? error.message : "Could not send the notification.");
    } finally { actionLock.current = false; setBusy(false); }
  };

  const edit = (row: Row) =>
    openEditor({
      id: String(row["id"]),
      name: String(row["name"] ?? ""),
      slug: String(row["slug"] ?? ""),
      emoji: String(row["emoji"] ?? ""),
      short_description: String(row["short_description"] ?? ""),
      description: String(row["description"] ?? ""),
      features: Array.isArray(row["features"]) ? (row["features"] as string[]).join("\n") : "",
      terms: String(row["terms"] ?? ""),
      image_url: String(row["image_url"] ?? ""),
      logo_url: String(row["logo_url"] ?? ""),
      featured: row["featured"] === true,
      own_stock: row["own_stock"] === true,
      reseller_product_id: row["reseller_product_id"] ? String(row["reseller_product_id"]) : "",
      duration_label: String(row["duration_label"] ?? ""),
      warranty_label: String(row["warranty_label"] ?? ""),
      activation_method: String(row["activation_method"] ?? ""),
      delivery_time: String(row["delivery_time"] ?? ""),
      requirements: Array.isArray(row["requirements"]) ? (row["requirements"] as string[]).join("\n") : "",
      activation_steps: Array.isArray(row["activation_steps"]) ? (row["activation_steps"] as string[]).join("\n") : "",
      important_notes: Array.isArray(row["important_notes"]) ? (row["important_notes"] as string[]).join("\n") : "",
      replacement_policy: String(row["replacement_policy"] ?? ""),
      extra_sections: Array.isArray(row["extra_sections"]) ? row["extra_sections"] as Array<{ title: string; text: string }> : [],
      category_id: String(row["category_id"] ?? ""),
      min_per_order: String(row["min_per_order"] ?? 1),
      credits_per_interval: row["credits_per_interval"] === null ? "" : String(row["credits_per_interval"]),
      renewal_interval: String(row["renewal_interval"] ?? ""),
      price_usdt: row["price_usdt"] === null ? "" : String(row["price_usdt"]),
      price_inr: row["price_inr"] === null ? "" : String(row["price_inr"]),
      price_stars: row["price_stars"] === null ? "" : String(row["price_stars"]),
      stock_mode: String(row["stock_mode"] ?? "manual"),
      stock_quantity: row["stock_quantity"] === null ? "" : String(row["stock_quantity"]),
      max_per_order: String(row["max_per_order"] ?? 1),
      availability: String(row["availability"] ?? "in_stock"),
      shop_published: row["shop_published"] === true,
      shop_order: String(row["shop_order"] ?? 0),
      delivery_method: String(row["delivery_method"] ?? "email_manual"),
      requires_buyer_email: row["requires_buyer_email"] !== false,
      installation_instructions: String(row["installation_instructions"] ?? ""),
      private_delivery_notes: String(row["private_delivery_notes"] ?? ""),
      download_url: String(row["download_url"] ?? ""),
      status: String(row["status"] ?? "active"),
    });


  const applySetup = (result: ProductSetupResult) => {
    if (!draft) return;
    setDraft({
      ...draft,
      name: result.name || draft.name,
      short_description: result.short_description || draft.short_description,
      description: result.description || draft.description,
      features: result.features.length ? result.features.join("\n") : draft.features,
      terms: result.terms || draft.terms,
      duration_label: result.duration_label || draft.duration_label,
      warranty_label: result.warranty_label || draft.warranty_label,
      activation_method: result.activation_method || draft.activation_method,
      delivery_method: result.delivery_method || draft.delivery_method,
      delivery_time: result.delivery_time || draft.delivery_time,
      requirements: result.requirements.length ? result.requirements.join("\n") : draft.requirements,
      activation_steps: result.activation_steps.length ? result.activation_steps.join("\n") : draft.activation_steps,
      important_notes: result.important_notes.length ? result.important_notes.join("\n") : draft.important_notes,
      replacement_policy: result.replacement_policy || draft.replacement_policy,
      extra_sections: result.extra_sections.length ? result.extra_sections : draft.extra_sections,
    });
    notify("Setup applied to the editor. Review it, then press Save product.");
  };

  const save = async () => {
    if (!draft || actionLock.current) return;
    // Check everything before sending, and say exactly what to fix inside the editor.
    const built = buildProductPayload(draft, announce);
    setSaveError("");
    if (!built.ok) { setIssues(built.issues); return; }
    setIssues([]);
    actionLock.current=true;setBusy(true);
    try {
      const saved = await fSave({ data: built.data });
      const notice = saved.notice;
      if (notice?.ok) { notify(`Product saved. New product notification is going out to ${notice.audience} bot users.`); void pump.start(); }
      else if (notice) notify(`Product saved. Not announced: ${notice.reason}`);
      else notify(!draft.id && announce && !draft.shop_published ? "Product saved as hidden, so it was not announced. Publish it, then use Notify." : `Saved: ${draft.name.trim()}`);
      setDraft(null);
      await load();
    } catch (error) {
      setSaveError(error instanceof Error && error.message && error.message.length < 240 ? error.message : "Could not save this product right now. Your changes are still here; please try again.");
    } finally {actionLock.current=false;setBusy(false);}
  };

  const tabs = useMemo(() => {
    const count = (test: (row: Row) => boolean) => rows.filter(test).length;
    return [
      ["all", "All products", count((row) => adminProductGroup(row) !== "new"), "bg-card"],
      ["published", "Published", count((row) => adminProductGroup(row) === "published"), "admin-row-published"],
      ["unpublished", "Not published", count((row) => adminProductGroup(row) === "unpublished"), "admin-row-unpublished"],
      ["stock", "Not published, reseller has stock", count(resellerStockWaiting), "admin-row-unpublished"],
      ["new", "New reseller products", count((row) => adminProductGroup(row) === "new"), "admin-row-new"],
    ] as const;
  }, [rows]);
  const waitingIds = useMemo(() => rows.filter((row) => adminProductGroup(row) === "new").map((row) => String(row["id"])), [rows]);

  /** Publish / Keep hidden for a product waiting in the New box; the usual Published/Hidden switch for the rest. */
  const storeControl = (row: Row) => {
    const id = String(row["id"]);
    const published = row["shop_published"] === true;
    if (adminProductGroup(row) === "new") return (
      <div className="flex shrink-0 flex-col gap-1.5">
        <Button type="button" disabled={busy} className="h-9 px-3 text-xs font-bold" onClick={() => void act(() => fReview({ data: { ids: [id], publish: true } }), "Product published to the store and bot.")}>Publish</Button>
        <Button type="button" variant="outline" disabled={busy} className="h-9 px-3 text-xs font-medium" onClick={() => void act(() => fReview({ data: { ids: [id], publish: false } }), "Kept hidden. You can find it under Not published.")}>Keep hidden</Button>
      </div>
    );
    return (
      <Button variant="ghost" type="button" disabled={busy}
        className={`h-8 shrink-0 rounded-full px-3 text-xs font-semibold ${published ? "bg-success/15 text-success" : "bg-destructive/10 text-destructive"}`}
        onClick={() => void act(() => fState({ data: { id, shop_published: !published } }), published ? "Product hidden from the store and bot." : "Product published to the store and bot.")}>
        {published ? "Published" : "Not published"}
      </Button>
    );
  };

  const rowMenu = (row: Row, large: boolean) => {
    const id = String(row["id"]);
    const archived = row["status"] === "archived";
    return (
      <DropdownMenu>
        <DropdownMenuTrigger asChild><Button type="button" variant="outline" className={large ? "h-11 px-3" : "h-9 px-3 text-xs font-bold"} disabled={busy} aria-label={`More actions for ${String(row["name"])}`}>More</Button></DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-48">
          <DropdownMenuItem onSelect={() => void act(() => fState({ data: { id, featured: !(row["featured"] === true) } }), row["featured"] ? "Removed from featured." : "Marked as featured on the Home page.")}>{row["featured"] ? "Remove from featured" : "Feature on Home"}</DropdownMenuItem>
          <DropdownMenuItem onSelect={() => void act(() => fDuplicate({ data: { id } }), "Product duplicated as a hidden draft.")}>Duplicate</DropdownMenuItem>
          <DropdownMenuItem onSelect={() => void act(() => fState({ data: { id, status: archived ? "active" : "archived" } }), archived ? "Product restored." : "Product archived.")}>{archived ? "Restore" : "Archive"}</DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem className="text-destructive" onSelect={() => { if (!window.confirm(`Remove “${String(row["name"])}” from website and Telegram? Supplier products stay removed on future syncs. Order history is retained.`)) return; void act(() => fDeleteProduct({ data: { id } }), "Product deleted."); }}>Delete</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    );
  };

  return (
    <section className="space-y-4">
      <QuickProductEditor open={quickOpen} onOpenChange={setQuickOpen} onSaved={() => void load()} />
      <div className="flex flex-wrap items-center justify-end gap-2">
        <ProductPriceDownload disabled={busy} />
        <Button variant="outline" type="button" disabled={busy} onClick={() => setQuickOpen(true)}>Quick prices & images</Button>
        <Button variant="ghost" type="button" className={ghostBtn} disabled={busy} onClick={() => void act(async () => {
          const preview = await fSetupAll({ data: { apply: false } });
          if (!preview.items.length) { notify("Every product with a description is already set up."); return; }
          const list = preview.items.slice(0, 12).map(i => `• ${i.name}: ${i.fields.join(", ")}`).join("\n");
          if (!window.confirm(`Setup all will fill empty detail fields for ${preview.items.length} product(s) from their saved description. Price and stock are never changed.\n\n${list}${preview.items.length > 12 ? "\n…" : ""}\n\nApply now?`)) return;
          const r = await fSetupAll({ data: { apply: true } });
          notify(`${r.updated} product(s) set up.`);
        }, "Setup all finished.")}>⚡ Setup all</Button>
        <Button variant="ghost" type="button" disabled={busy} className={primaryBtn} onClick={() => { setAnnounce(true); openEditor({ ...emptyProduct }); }}>
          + Add Product
        </Button>
      </div>

      <div role="group" aria-label="Product lists" className="grid grid-cols-2 gap-2 lg:grid-cols-5">
        {tabs.map(([id, label, value, tone]) => (
          <button key={id} type="button" aria-pressed={view === id} onClick={() => setView(id)}
            className={`rounded-xl border px-3 py-3 text-left shadow-soft transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${tone} ${view === id ? "ring-2 ring-primary" : "border-border"} ${id === "new" ? "col-span-2 lg:col-span-1" : ""}`}>
            <span className="block text-xs font-medium leading-snug text-muted-foreground">{label}</span>
            <span className="mt-0.5 block text-2xl font-bold tabular-nums text-foreground">{loading ? "–" : value}</span>
          </button>
        ))}
      </div>
      {view === "new" && (
        <div className="admin-row-new flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3">
          <p className="min-w-0 flex-1 basis-56 text-sm text-foreground">New reseller products wait here and are not shown in the store or bot yet. <strong>Publish</strong> puts a product live straight away.</p>
          <Button type="button" disabled={busy || !waitingIds.length} className="h-11 font-bold" onClick={() => {
            if (!window.confirm(`Publish all ${waitingIds.length} new product(s) to the website and Telegram bot now?`)) return;
            void act(async () => { for (let i = 0; i < waitingIds.length; i += 500) await fReview({ data: { ids: waitingIds.slice(i, i + 500), publish: true } }); }, "All new products published.");
          }}>Publish all ({waitingIds.length})</Button>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search products" aria-label="Search products" className="h-11 min-w-0 basis-full rounded-lg border border-input bg-background px-3 text-base sm:flex-1 sm:basis-auto sm:text-sm" />
        <div className="flex flex-wrap gap-1 rounded-lg bg-muted p-1">
          {([["all", "All"], ["manual", "Store managed"], ["api", "Supplier API"], ["featured", "Featured"]] as const).map(([id, label]) => (
            <Button variant="ghost" key={id} type="button" onClick={() => setSourceFilter(id)} className={`h-8 rounded-md px-3 text-xs font-medium ${sourceFilter === id ? "bg-card shadow-soft" : "text-muted-foreground hover:text-foreground"}`}>
              {label}
            </Button>
          ))}
        </div>
      </div>
      <p className="text-xs text-muted-foreground">{visibleRows.length} of {rows.length} products. Supplier API products refresh name and stock on sync; selling prices stay unchanged; store-only edits (images, Stars price, descriptions) are kept.</p>

      {loading && <div className="h-40 animate-pulse rounded-lg bg-muted" />}
      <BotSendProgress pump={pump} />
      <ul className="space-y-3 md:hidden">
        {visibleRows.map((row) => {
          const id = String(row["id"]);
          const api = Boolean(row["reseller_product_id"]);
          const archived = row["status"] === "archived";
          const published = row["shop_published"] === true;
          const tracked = row["stock_mode"] === "tracked";
          const inStock = row["availability"] === "in_stock" && (!tracked || Number(row["stock_quantity"] ?? 0) > 0);
          return (
            <li key={id} data-group={adminProductGroup(row)} className={`admin-row-${adminProductGroup(row)} rounded-xl border p-3 shadow-soft ${archived ? "border-border opacity-60" : ""}`}>
              <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-3">
                <span className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border bg-muted text-lg">
                  {row["image_url"] || row["logo_url"] ? <img src={String(row["image_url"] || row["logo_url"])} alt="" loading="lazy" className="size-9 object-contain" /> : String(row["emoji"] ?? "") || String(row["name"]).charAt(0)}
                </span>
                <div className="min-w-0">
                  <p className="line-clamp-2 text-sm font-semibold leading-snug">{row["featured"] === true && <span className="text-warning" aria-label="Featured">★ </span>}{String(row["name"])}</p>
                  <p className="mt-0.5 truncate text-xs text-muted-foreground">{api ? (row["own_stock"] === true ? "Supplier API · my stock" : "Supplier API") : "Store managed"} · {String(row["status"])}{row["duration_label"] ? ` · ${String(row["duration_label"])}` : ""}</p>
                  <ProductSource row={row} />
                </div>
                {storeControl(row)}
              </div>
              <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
                {([["USDT", row["price_usdt"] == null ? "—" : Number(row["price_usdt"]).toFixed(2)], ["INR", row["display_price_inr"] == null ? "—" : `₹${Number(row["display_price_inr"]).toFixed(2)}`], ["Stars", row["price_stars"] == null ? "—" : String(row["price_stars"])]] as const).map(([label, value]) => (
                  <div key={label} className="rounded-lg bg-background/70 px-2 py-1.5">
                    <dt className="text-[10px] uppercase tracking-widest text-muted-foreground">{label}</dt>
                    <dd className="text-sm font-bold tabular-nums">{value}</dd>
                  </div>
                ))}
              </dl>
              <p className={`mt-2 text-xs font-medium ${inStock ? "text-success" : "text-destructive"}`}>
                {inStock ? "● In stock" : `● ${String(row["availability"]) === "coming_soon" ? "Coming soon" : "Out of stock"}`}{tracked ? ` · ${String(row["stock_quantity"] ?? 0)} left` : ""}
              </p>
              <div className="mt-3 grid grid-cols-[minmax(0,1fr)_auto_auto] gap-2">
                <Button type="button" disabled={busy} className="h-11 font-bold" onClick={() => edit(row)}>Edit</Button>
                <NotifyMenu disabled={busy} large onPick={(kind) => void notifyBot(row, kind)} />
                {rowMenu(row, true)}
              </div>
            </li>
          );
        })}
        {!loading && !visibleRows.length && <li className="rounded-xl border border-border bg-card px-4 py-10 text-center text-sm text-muted-foreground">No products match.</li>}
      </ul>
      <div className="hidden overflow-hidden rounded-xl border border-border bg-card shadow-soft md:block">
        <table className="w-full table-fixed text-left text-sm">
          <colgroup><col /><col className="w-32" /><col className="w-32" /><col className="w-28" /><col className="w-60" /></colgroup>
          <thead className="border-b border-border bg-muted/50 text-xs uppercase tracking-wide text-muted-foreground">
            <tr>{["Product", "Price", "Stock", "Store", ""].map((h) => <th key={h} className="px-4 py-3 font-semibold">{h}</th>)}</tr>
          </thead>
          <tbody className="divide-y divide-border">
            {visibleRows.map((row) => {
              const id = String(row["id"]);
              const api = Boolean(row["reseller_product_id"]);
              const archived = row["status"] === "archived";
              const published = row["shop_published"] === true;
              const tracked = row["stock_mode"] === "tracked";
              const inStock = row["availability"] === "in_stock" && (!tracked || Number(row["stock_quantity"] ?? 0) > 0);
              return (
                <tr key={id} data-group={adminProductGroup(row)} className={`admin-row-${adminProductGroup(row)} align-middle ${archived ? "opacity-60" : ""}`}>
                  <td className="px-4 py-3">
                    <button type="button" disabled={busy} onClick={() => edit(row)} className="flex w-full min-w-0 items-center gap-3 text-left">
                      <span className="flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border bg-muted text-base">
                        {row["image_url"] || row["logo_url"] ? <img src={String(row["image_url"] || row["logo_url"])} alt="" loading="lazy" className="size-8 object-contain" /> : String(row["emoji"] ?? "") || String(row["name"]).charAt(0)}
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate font-semibold">{row["featured"] === true && <span className="text-warning" aria-label="Featured">★ </span>}{String(row["name"])}</span>
                        <span className="block truncate text-xs text-muted-foreground">{api ? "Supplier API" : "Store managed"}{row["own_stock"] === true ? " · my stock" : ""} · {String(row["status"])}{row["duration_label"] ? ` · ${String(row["duration_label"])}` : ""}</span>
                        <ProductSource row={row} />
                      </span>
                    </button>
                  </td>
                  <td className="px-4 py-3 tabular-nums">
                    <p className="font-bold">{row["price_usdt"] == null ? <span className="font-medium text-muted-foreground">Not set</span> : `$${Number(row["price_usdt"]).toFixed(2)}`}</p>
                    <p className="text-xs text-muted-foreground">{row["display_price_inr"] == null ? "No INR" : `₹${Number(row["display_price_inr"]).toFixed(2)}${row["price_inr"] == null ? " · auto" : ""}`}</p>
                    {row["price_stars"] != null && <p className="text-xs text-muted-foreground">{String(row["price_stars"])} Stars</p>}
                  </td>
                  <td className="px-4 py-3">
                    <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${inStock ? "bg-success/10 text-success" : "bg-destructive/10 text-destructive"}`}>
                      {inStock ? "In stock" : String(row["availability"]) === "coming_soon" ? "Coming soon" : "Out of stock"}
                    </span>
                    {tracked && <p className="mt-1 text-xs text-muted-foreground">{String(row["stock_quantity"] ?? 0)} left</p>}
                  </td>
                  <td className="px-4 py-3">
                    {storeControl(row)}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-1.5">
                      <Button type="button" disabled={busy} className="h-9 px-4 text-xs font-bold" onClick={() => edit(row)}>Edit</Button>
                      <NotifyMenu disabled={busy} onPick={(kind) => void notifyBot(row, kind)} />
                      {rowMenu(row, false)}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {!loading && !visibleRows.length && <p className="px-4 py-10 text-center text-sm text-muted-foreground">No products match.</p>}
      </div>

      <Sheet open={draft !== null} onOpenChange={(open) => { if (!open && !busy) setDraft(null); }}>
        <SheetContent side="right" onInteractOutside={(event) => event.preventDefault()} className="flex h-dvh w-full max-w-none flex-col gap-0 p-0 sm:max-w-2xl lg:max-w-5xl">
          {draft && (<>
          <SheetHeader className="border-b border-border px-4 py-3 pr-12 text-left">
            <SheetTitle>{draft.id ? "Edit product" : "New product"}</SheetTitle>
            <SheetDescription className="truncate">{draft.name || "Fill in the name, price and stock, then save."}</SheetDescription>
          </SheetHeader>
          <div id="product-editor" className="flex-1 space-y-3 overflow-y-auto overscroll-contain p-3 sm:p-4 lg:grid lg:grid-cols-2 lg:items-start lg:gap-4 lg:space-y-0">
            <div className="space-y-3">
            <EditorSection title="Basics" open error={flagged("basics")}>
              <Field label="Name">
                <input className={input} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
              </Field>
              <Field label="Short description">
                <input className={input} value={draft.short_description} onChange={(e) => setDraft({ ...draft, short_description: e.target.value })} />
              </Field>
              <Field label="Emoji">
                <input className={input} value={draft.emoji} onChange={(e) => setDraft({ ...draft, emoji: e.target.value })} />
              </Field>
            </EditorSection>

            <EditorSection title="Price & stock" open error={flagged("price")}>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Price USDT">
                  <input inputMode="decimal" className={input} value={draft.price_usdt} onChange={(e) => setDraft({ ...draft, price_usdt: e.target.value })} />
                </Field>
                <Field label="Price INR">
                  <input inputMode="decimal" className={input} value={draft.price_inr} onChange={(e) => setDraft({ ...draft, price_inr: e.target.value })} />
                </Field>
              </div>
              <p className="text-xs text-muted-foreground">Blank USDT = price not configured. Blank INR = worked out from the USDT price.</p>
              <Field label="Price in Telegram Stars (whole number, blank = off)">
                <input inputMode="numeric" className={input} value={draft.price_stars} onChange={(e) => setDraft({ ...draft, price_stars: e.target.value })} />
              </Field>
              {draft.reseller_product_id && (
                <label className="flex items-start gap-2.5 rounded-lg border border-border bg-muted/40 p-3 text-sm">
                  <input type="checkbox" className="mt-0.5 size-4" checked={draft.own_stock} onChange={(e) => setDraft({ ...draft, own_stock: e.target.checked })} />
                  <span>
                    <span className="font-semibold">I have my own stock</span>
                    <span className="mt-0.5 block text-xs text-muted-foreground">{draft.own_stock ? "The stock you set here stays; the reseller can't change it. With a tracked quantity it follows the reseller again once yours sells out." : "Stock follows the reseller automatically. Change the stock below to sell from your own."}</span>
                  </span>
                </label>
              )}
              <div className="grid grid-cols-2 gap-3">
                <Field label="Availability">
                  <select className={input} value={draft.availability} onChange={(e) => setDraft({ ...draft, availability: e.target.value, ...(draft.reseller_product_id ? { own_stock: true } : {}) })}>
                    <option value="in_stock">In stock</option>
                    <option value="out_of_stock">Out of stock</option>
                    <option value="coming_soon">Coming soon</option>
                  </select>
                </Field>
                <Field label="Stock mode">
                  <select className={input} value={draft.stock_mode} onChange={(e) => setDraft({ ...draft, stock_mode: e.target.value, ...(draft.reseller_product_id ? { own_stock: true } : {}) })}>
                    <option value="manual">Manual availability</option>
                    <option value="tracked">Tracked quantity</option>
                  </select>
                </Field>
                {draft.stock_mode === "tracked" && (
                  <Field label="Stock quantity">
                    <input inputMode="numeric" className={input} value={draft.stock_quantity} onChange={(e) => setDraft({ ...draft, stock_quantity: e.target.value, ...(draft.reseller_product_id ? { own_stock: true } : {}) })} />
                  </Field>
                )}
                <Field label="Minimum quantity">
                  <input type="number" min="1" max="100" className={input} value={draft.min_per_order} onChange={e=>setDraft({...draft,min_per_order:e.target.value})} />
                </Field>
                <Field label="Max units per order">
                  <input inputMode="numeric" className={input} value={draft.max_per_order} onChange={(e) => setDraft({ ...draft, max_per_order: e.target.value })} />
                </Field>
              </div>
              <label className="flex min-h-11 items-center gap-3 rounded-xl border border-border px-3 text-sm">
                <input type="checkbox" className="size-5" checked={draft.shop_published} onChange={(e) => setDraft({ ...draft, shop_published: e.target.checked, status: publishedStatus(draft.status, e.target.checked) })} />
                Published in the store
              </label>
              <label className="flex min-h-11 items-center gap-3 rounded-xl border border-border px-3 text-sm">
                <input type="checkbox" className="size-5" checked={draft.featured} onChange={(e) => setDraft({ ...draft, featured: e.target.checked })} />
                Featured on the Home page
              </label>
              {!draft.id && (
                <label className="flex min-h-11 items-start gap-3 rounded-xl border border-primary/40 bg-primary/5 px-3 py-2.5 text-sm">
                  <input type="checkbox" className="mt-0.5 size-5" checked={announce} onChange={(e) => setAnnounce(e.target.checked)} />
                  <span>Tell all bot users about this new product<span className="block text-xs text-muted-foreground">Sends “New product” with the details and a Buy now button. Only when the product is published and can be bought.</span></span>
                </label>
              )}
            </EditorSection>

            <EditorSection title="Delivery" open={wide} error={flagged("delivery")}>
              <Field label="Delivery method">
                <input className={input} value={draft.delivery_method} onChange={(e) => setDraft({ ...draft, delivery_method: e.target.value })} />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Delivery time">
                  <input className={input} value={draft.delivery_time} onChange={e => setDraft({...draft,delivery_time:e.target.value})} />
                </Field>
                <Field label="Warranty">
                  <input className={input} value={draft.warranty_label} onChange={e => setDraft({...draft,warranty_label:e.target.value})} />
                </Field>
                <Field label="Duration label">
                  <input className={input} value={draft.duration_label} onChange={(e) => setDraft({ ...draft, duration_label: e.target.value })} />
                </Field>
                <Field label="Activation method">
                  <select className={input} value={draft.activation_method} onChange={e => setDraft({...draft,activation_method:e.target.value})}>
                    <option value="">Not specified</option><option value="ready_made_account">Ready-made account</option><option value="own_email_activation">Own email activation</option><option value="redeem_link">Redeem link</option><option value="invite">Invite</option><option value="license_key">Licence key</option>
                  </select>
                </Field>
              </div>
              <label className="flex min-h-11 items-center gap-3 rounded-xl border border-border px-3 text-sm">
                <input type="checkbox" className="size-5" checked={draft.requires_buyer_email} onChange={(e) => setDraft({ ...draft, requires_buyer_email: e.target.checked })} />
                Requires a buyer email
              </label>
              {draft.id && <InventoryManager productId={draft.id} />}
              <Field label="Installation instructions">
                <textarea rows={3} className={input} value={draft.installation_instructions} onChange={(e) => setDraft({ ...draft, installation_instructions: e.target.value })} />
              </Field>
              <Field label="Private delivery notes (admin only, never shown to customers)">
                <textarea rows={2} className={input} value={draft.private_delivery_notes} onChange={(e) => setDraft({ ...draft, private_delivery_notes: e.target.value })} />
              </Field>
            </EditorSection>
            </div>
            <div className="space-y-3">
            <EditorSection title="Pictures & paste setup" open={wide} error={flagged("pictures")}>
              <ProductPasteSetup draft={draft} onApply={applySetup} />
              <div className="grid gap-4 sm:grid-cols-2">
                <ImageUpload folder="products" label="Product image (cards & product page)" value={draft.image_url} onChange={(url) => setDraft({ ...draft, image_url: url })} />
                <ImageUpload folder="products" label="Brand logo (square)" value={draft.logo_url} onChange={(url) => setDraft({ ...draft, logo_url: url })} />
              </div>
              {draft.reseller_product_id && (
                <p className="rounded-lg bg-accent px-3 py-2 text-xs text-accent-foreground">
                  Connected to <strong>{supplierLabel(String(rows.find((r) => String(r["id"]) === draft.id)?.["supplier_name"] ?? "Supplier API"), String(rows.find((r) => String(r["id"]) === draft.id)?.["supplier_host"] ?? ""))}</strong>, supplier product <span className="font-mono">{draft.reseller_product_id}</span>. Name and stock are refreshed on each sync (stock is left alone while "I have my own stock" is on); selling prices stay unchanged; everything else you edit here is kept.
                </p>
              )}
            </EditorSection>

            <EditorSection title="Description & details" open={wide} error={flagged("details")}>
              <Field label="Full description">
                <textarea rows={4} className={input} value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} />
              </Field>
              <Field label="Features (one per line)">
                <textarea rows={4} className={input} value={draft.features} onChange={(e) => setDraft({ ...draft, features: e.target.value })} />
              </Field>
              <Field label="Requirements (one per line)">
                <textarea rows={3} className={input} value={draft.requirements} onChange={(e) => setDraft({ ...draft, requirements: e.target.value })} />
              </Field>
              <Field label="Activation steps (one per line)">
                <textarea rows={4} className={input} value={draft.activation_steps} onChange={(e) => setDraft({ ...draft, activation_steps: e.target.value })} />
              </Field>
              <Field label="Important notes (one per line)">
                <textarea rows={3} className={input} value={draft.important_notes} onChange={(e) => setDraft({ ...draft, important_notes: e.target.value })} />
              </Field>
              <Field label="Replacement policy">
                <textarea rows={2} className={input} value={draft.replacement_policy} onChange={(e) => setDraft({ ...draft, replacement_policy: e.target.value })} />
              </Field>
              <Field label="Product terms">
                <textarea rows={2} className={input} value={draft.terms} onChange={(e) => setDraft({ ...draft, terms: e.target.value })} />
              </Field>
            </EditorSection>

            <EditorSection title="More settings" error={flagged("more")}>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Display order">
                  <input inputMode="numeric" className={input} value={draft.shop_order} onChange={(e) => setDraft({ ...draft, shop_order: e.target.value })} />
                </Field>
                <Field label="State">
                  <select className={input} value={draft.status} onChange={(e) => setDraft({ ...draft, status: e.target.value, ...(e.target.value === "archived" ? { shop_published: false } : {}) })}>
                    <option value="active">Active</option>
                    <option value="draft">Draft</option>
                    <option value="archived">Archived</option>
                  </select>
                </Field>
                <Field label="Credits per interval">
                  <input className={input} value={draft.credits_per_interval} onChange={(e) => setDraft({ ...draft, credits_per_interval: e.target.value })} />
                </Field>
                <Field label="Renewal interval">
                  <input className={input} value={draft.renewal_interval} onChange={(e) => setDraft({ ...draft, renewal_interval: e.target.value })} />
                </Field>
              </div>
              <Field label="Public download / documentation URL">
                <input className={input} value={draft.download_url} onChange={(e) => setDraft({ ...draft, download_url: e.target.value })} />
              </Field>
            </EditorSection>
            </div>
          </div>
          {(issues.length > 0 || saveError) && (
            <div role="alert" className="max-h-36 overflow-y-auto border-t border-destructive/40 bg-destructive/10 px-4 py-2.5 text-sm text-destructive">
              <p className="font-bold">Not saved yet{issues.length > 0 ? " — please fix:" : ""}</p>
              {saveError && <p className="mt-0.5">{saveError}</p>}
              {issues.length > 0 && <ul className="mt-0.5 list-disc space-y-0.5 pl-5">{issues.map((issue) => <li key={issue.message}>{issue.message}</li>)}</ul>}
            </div>
          )}
          <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 border-t border-border bg-background p-3 lg:flex lg:flex-row-reverse lg:justify-start lg:px-4">
            <Button type="button" className="h-12 text-sm font-bold lg:min-w-48" disabled={busy} onClick={() => void save()}>
              {busy?"Saving…":"Save product"}
            </Button>
            <Button variant="outline" type="button" disabled={busy} className="h-12 px-5" onClick={() => setDraft(null)}>
              Cancel
            </Button>
          </div>
          </>)}
        </SheetContent>
      </Sheet>

      <PaymentMethodsEditor rows={methods} notify={notify} reload={load} save={fSaveMethod} />
    </section>
  );
}

function PaymentMethodsEditor({
  rows,
  notify,
  reload,
  save,
}: {
  rows: Row[];
  notify: Notify;
  reload: () => Promise<void>;
  save: ReturnType<typeof useServerFn<typeof shopSavePaymentMethod>>;
}) {
  const [draft, setDraft] = useState<Row | null>(null);
  const [busy,setBusy]=useState(false);
  const actionLock=useRef(false);

  const field = (key: string) => String(draft?.[key] ?? "");

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-black">Payment methods</h3>
        <Button variant="ghost"
          type="button"
          className={primaryBtn}
          onClick={() =>
            setDraft({
              name: "",
              provider: "",
              currency: "USDT",
              channel: "website",
              network: "",
              recipient: "",
              recipient_label: "Recipient",
              settlement_asset: "",
              reference_label: "",
              instructions: "",
              enabled: true,
              display_order: 0,
            })
          }
        >
          + Add Payment Method
        </Button>
      </div>
      {rows.map((row) => (
        <article key={String(row["id"])} className={`${card} flex flex-wrap items-center justify-between gap-2`}>
          <span className="min-w-0 max-w-full break-all text-sm">
            <strong>{String(row["name"])}</strong> · {String(row["currency"])} ·{" "}
            {String(row["network"] ?? "no network")} · {String(row["recipient"] ?? "—")} ·{" "}
            {row["enabled"] ? "enabled" : "disabled"}
          </span>
          <Button variant="ghost" type="button" disabled={busy} className={ghostBtn} onClick={() => setDraft(row)}>
            Edit
          </Button>
        </article>
      ))}
      {draft && (
        <div className={`${card} space-y-3 border-primary/40`}>
          <div className="grid gap-3 sm:grid-cols-2">
            {[
              ["name", "Name"],
              ["provider", "Provider key"],
              ["currency", "Currency"],
              ["network", "Network"],
              ["recipient", "Recipient address / ID"],
              ["recipient_label", "Recipient label"],
              ["settlement_asset", "Settlement asset"],
              ["reference_label", "Reference label"],
            ].map(([key, label]) => (
              <Field key={key} label={label}>
                <input className={input} value={field(key)} onChange={(e) => setDraft({ ...draft, [key]: e.target.value })} />
              </Field>
            ))}
            <Field label="Channel">
              <select className={input} value={String(draft["channel"] ?? "website")} onChange={(e) => setDraft({ ...draft, channel: e.target.value })}>
                <option value="website">Website</option>
                <option value="telegram">Telegram</option>
              </select>
            </Field>
            <Field label="Display order">
              <input className={input} value={String(draft["display_order"] ?? 0)} onChange={(e) => setDraft({ ...draft, display_order: e.target.value })} />
            </Field>
          </div>
          <Field label="Account / recipient name"><input className={input} value={String((draft["config"] as Row | undefined)?.["account_name"] ?? (draft["config"] as Row | undefined)?.["recipient_name"] ?? "")} onChange={e=>setDraft({...draft,config:{...((draft["config"] as Row)||{}),account_name:e.target.value,recipient_name:e.target.value}})} /></Field>
          <Field label="Payment QR"><ImageUpload folder="products" label="QR image" value={String((draft["config"] as Row | undefined)?.["qr_url"]??"")} onChange={url=>setDraft({...draft,config:{...((draft["config"] as Row)||{}),qr_url:url}})} /></Field>
          <Field label="Instructions">
            <textarea rows={3} className={input} value={field("instructions")} onChange={(e) => setDraft({ ...draft, instructions: e.target.value })} />
          </Field>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={draft["enabled"] === true} onChange={(e) => setDraft({ ...draft, enabled: e.target.checked })} />
            Enabled
          </label>
          <div className="flex gap-2">
            <Button variant="ghost"
              type="button"
              className={primaryBtn}
              disabled={busy}
              onClick={() =>
                void (async () => {
                  if(actionLock.current)return;
                  actionLock.current=true;setBusy(true);
                  try {
                    await save({
                      data: {
                        ...(draft["id"] ? { id: String(draft["id"]) } : {}),
                        name: String(draft["name"] ?? ""),
                        provider: String(draft["provider"] ?? ""),
                        currency: String(draft["currency"] ?? ""),
                        channel: (String(draft["channel"] ?? "website") as "website" | "telegram"),
                        network: String(draft["network"] ?? ""),
                        recipient: String(draft["recipient"] ?? ""),
                        recipient_label: String(draft["recipient_label"] ?? ""),
                        settlement_asset: String(draft["settlement_asset"] ?? ""),
                        reference_label: String(draft["reference_label"] ?? ""),
                        instructions: String(draft["instructions"] ?? ""),
                        config: {account_name:String((draft["config"] as Row|undefined)?.["account_name"]??""),recipient_name:String((draft["config"] as Row|undefined)?.["recipient_name"]??""),qr_url:String((draft["config"] as Row|undefined)?.["qr_url"]??"")},
                        enabled: draft["enabled"] === true,
                        display_order: Number(draft["display_order"] ?? 0),
                      },
                    });
                    notify("Payment method saved.");
                    setDraft(null);
                    await reload();
                  } catch (error) {
                    notify(error instanceof Error ? error.message : "Could not save this payment method.");
                  } finally {actionLock.current=false;setBusy(false);}
                })()
              }
            >
              Save
            </Button>
            <Button variant="ghost" type="button" disabled={busy} className={ghostBtn} onClick={() => setDraft(null)}>
              Cancel
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}

/* --------------------------------- Wallets -------------------------------- */

type WalletAccount = {
  id: string;
  member_number?: number | null;
  name: string;
  username: string | null;
  telegram_user_id: number | null;
  balance: number;
};

export function WalletPanel({ notify }: { notify: Notify }) {
  const fAccounts = useServerFn(shopWalletAccounts);
  const fTopUp = useServerFn(shopWalletTopUp);
  const fPending = useServerFn(shopWalletPendingTopUps);
  const fReview = useServerFn(shopWalletReviewTopUp);
  const fDeduct = useServerFn(shopWalletDeduct);
  const [pending, setPending] = useState<Awaited<ReturnType<typeof shopWalletPendingTopUps>>>([]);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [search, setSearch] = useState("");
  const [page,setPage]=useState(1);
  const [loading,setLoading]=useState(true);
  const [rows, setRows] = useState<WalletAccount[]>([]);
  const [amounts, setAmounts] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const actionLock = useRef(false);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setRows(await fAccounts({ data: { search: search.trim() || undefined, page } }));
      setPending(await fPending());
    } catch {
      notify("Could not load wallets.");
    } finally {setLoading(false);}
  }, [fAccounts, fPending, notify, search, page]);

  useEffect(() => {
    void load();
  }, [load]);

  const topUp = async (row: WalletAccount, quick?: number) => {
    if(actionLock.current)return;
    const amount = quick ?? Number(amounts[row.id] ?? "");
    if (!Number.isFinite(amount) || amount <= 0) {
      notify("Enter a dollar amount greater than zero.");
      return;
    }
    if(!window.confirm(`Add $${amount.toFixed(2)} to ${row.name} (${memberLabel(row.member_number)})? This changes the wallet balance immediately and is logged.`))return;
    actionLock.current=true;setBusy(true);
    try {
      await fTopUp({ data: { profileId: row.id, amount, note: "Added by admin" } });
      setAmounts((prev) => ({ ...prev, [row.id]: "" }));
      notify(`Added $${amount.toFixed(2)} to ${row.name}.`);
      await load();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Could not add funds.");
    } finally {
      actionLock.current=false;setBusy(false);
    }
  };

  return (
    <section className="space-y-4 rounded-2xl border border-border bg-card/60 p-5">
      <h3 className="text-lg font-bold">Pending top ups</h3>
      <div className="space-y-3">
        {pending.map(r => <div key={r.id} className="border-b border-border pb-4 space-y-2">
          <p className="font-semibold">{r.amount} {r.currency} · {r.reference}</p>
          <p className="text-xs text-muted-foreground break-all">{r.member ? `${[r.member.first_name,r.member.last_name].filter(Boolean).join(" ")} · ${memberLabel(r.member.member_number)}` : "Customer"} · {r.member?.telegram_username?`@${r.member.telegram_username}`:r.profile_id} · {r.network} · {r.recipient_used}</p>
          {r.evidence_url && <a href={/^(telegram-file|storage):/.test(r.evidence_url) ? `/api/admin/payment-proof/${r.id}` : r.evidence_url} target="_blank" rel="noreferrer" className="text-primary text-sm">Payment evidence</a>}
          <input aria-label={`Review note ${r.id}`} placeholder="Review note or rejection reason" className={input} value={notes[r.id] ?? ""} onChange={e => setNotes(p => ({ ...p, [r.id]: e.target.value }))} />
          <p className="text-sm text-muted-foreground">On approval: ${walletUsd(Number(r.amount), r.currency).toFixed(2)} USD / USDT · ₹100 = $1. Payment must be verified first.</p>
          <div className="flex gap-2">{[true,false].map(approve => <Button key={String(approve)} variant={approve ? "default" : "outline"} disabled={busy} onClick={async () => {
            if ((notes[r.id] ?? "").trim().length < 3) { notify("Enter a payment verification note or rejection reason."); return; }
            if(actionLock.current)return;
            if(!window.confirm(`${approve?'Approve verified':'Reject'} top-up of ${r.amount} ${r.currency}? ${approve?`The wallet receives $${walletUsd(Number(r.amount),r.currency).toFixed(2)}.`:'No funds will be added.'} The customer will be notified.`))return;
            actionLock.current=true;setBusy(true); try { const result = await fReview({ data: { id: r.id, approve, note: notes[r.id], creditUsd: undefined } }); notify(result.notified ? "Top up reviewed." : "Reviewed; Telegram notification failed."); await load(); } catch(e) { notify(e instanceof Error ? e.message : "Review failed."); } finally { actionLock.current=false;setBusy(false); }
          }}>{approve ? "Approve" : "Reject"}</Button>)}</div>
        </div>)}
        {!pending.length && <p className="text-sm text-muted-foreground">No pending top ups.</p>}
      </div>
      <div>
        <h3 className="text-lg font-black">Customer wallets</h3>
        <p className="text-sm text-muted-foreground">
          Add dollars to a customer&apos;s wallet. They can then pay for products instantly from that balance.
        </p>
      </div>
      <div className="flex gap-2">
        <input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search by name or username"
          className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm"
        />
        <Button variant="ghost"
          type="button"
          onClick={() => void load()}
          className="rounded-xl border border-border px-4 py-2 text-sm font-semibold hover:bg-muted/40"
        >
          Search
        </Button>
      </div>
      <div className="space-y-2">
        {rows.map((row) => (
          <div key={row.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border px-4 py-3">
            <div>
              <p className="text-sm font-semibold">{row.name}</p>
              <p className="text-xs text-muted-foreground">
                {memberLabel(row.member_number)} · {row.username ? `@${row.username}` : row.telegram_user_id ?? "—"}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 max-w-full">
              <span className="text-sm font-black text-primary">${row.balance.toFixed(2)}</span>
              {[5,10,20].map(value=><Button key={value} size="sm" variant="outline" disabled={busy} onClick={()=>void topUp(row,value)}>Add ${value}</Button>)}
              <input
                value={amounts[row.id] ?? ""}
                onChange={(event) => setAmounts((prev) => ({ ...prev, [row.id]: event.target.value }))}
                placeholder="0.00"
                inputMode="decimal"
                className="w-24 rounded-xl border border-border bg-background px-3 py-2 text-sm"
              />
              <Button variant="ghost"
                type="button"
                disabled={busy}
                onClick={() => void topUp(row)}
                className="rounded-xl bg-primary px-4 py-2 text-sm font-bold text-primary-foreground disabled:opacity-50"
              >
                Add funds
              </Button>
              <input aria-label={`Deduction note ${row.id}`} placeholder="Deduction note" className="min-w-0 w-32 border border-border rounded-md p-2 text-sm" value={notes[row.id] ?? ""} onChange={e => setNotes(p => ({ ...p, [row.id]: e.target.value }))} />
              <Button variant="outline" disabled={busy} onClick={async () => {
                if (!(Number(amounts[row.id]) > 0) || (notes[row.id] ?? "").trim().length < 3) { notify("Enter an amount and short deduction note."); return; }
                if(actionLock.current)return;
                if(!window.confirm(`Deduct $${Number(amounts[row.id]).toFixed(2)} from ${row.name}? Reason: ${notes[row.id]}. This is logged.`))return;
                actionLock.current=true;setBusy(true); try { await fDeduct({ data: { profileId: row.id, amount: Number(amounts[row.id]), note: notes[row.id] } }); await load(); notify("Wallet corrected."); } catch(e) { notify(e instanceof Error ? e.message : "Deduction failed."); } finally { actionLock.current=false;setBusy(false); }
              }}>Deduct</Button>
            </div>
          </div>
        ))}
        {loading && <div className="h-32 rounded-lg bg-muted animate-pulse" />}
        {!loading && rows.length === 0 && <p className="text-sm text-muted-foreground">No customers found.</p>}
        <div className="flex gap-2"><Button variant="outline" disabled={loading||page===1} onClick={()=>setPage(p=>p-1)}>Previous</Button><span className="self-center text-sm">Page {page}</span><Button variant="outline" disabled={loading||rows.length<50} onClick={()=>setPage(p=>p+1)}>Next</Button></div>
      </div>
    </section>
  );
}
