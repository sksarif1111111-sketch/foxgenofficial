import { BrandIcon } from "@/components/site/brand-icon";
import { useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import type { User } from "@supabase/supabase-js";
import { ArrowUpRight, CheckCircle, Copy, GraduationCap, Receipt, ShoppingBag, UserCircle, Wallet } from "@phosphor-icons/react/dist/ssr";
import { supabase } from "@/integrations/supabase/client";
import { customerAccountSummary, customerMyOrders } from "@/lib/customer-shop.functions";
import { customerStudentVoucher } from "@/lib/coupons.functions";
import { customerSignupMetadata } from "@/lib/customer-auth.policy";
import { countryOptions, flagOf } from "@/lib/countries";
import { memberLabel } from "@/lib/member-number";
import { CustomerNotices } from "@/components/site/customer-notices";
import { ReviewCountdown } from "@/components/site/review-countdown";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";

export function CustomerAccountPanel({ user, memberNumber, signOut }: { user: User; memberNumber: number | null | undefined; signOut: () => Promise<void> }) {
  const loadSummary = useServerFn(customerAccountSummary);
  const loadOrders = useServerFn(customerMyOrders);
  const loadVoucher = useServerFn(customerStudentVoucher);
  const queryClient = useQueryClient();
  const summary = useQuery({ queryKey: ["customer-account-summary", user.id], queryFn: () => loadSummary() });
  const orders = useQuery({ queryKey: ["customer-account-orders", user.id], queryFn: () => loadOrders() });
  const savedName = typeof user.user_metadata["display_name"] === "string" ? user.user_metadata["display_name"] : "";
  const [name, setName] = useState(savedName);
  const meta = (k: string) => typeof user.user_metadata[k] === "string" ? String(user.user_metadata[k]) : "";
  const [first, setFirst] = useState(meta("first_name")); const [middle, setMiddle] = useState(meta("middle_name"));
  const [last, setLast] = useState(meta("last_name")); const [country, setCountry] = useState(meta("country_code"));
  const countries = useMemo(() => countryOptions(), []);
  const [student, setStudent] = useState(user.user_metadata["is_student"] === true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const savedTelegram = typeof user.user_metadata["telegram_username"] === "string" ? user.user_metadata["telegram_username"] : "";
  const [telegram, setTelegram] = useState(savedTelegram);
  const [pw, setPw] = useState(""); const [pw2, setPw2] = useState("");
  const [pwBusy, setPwBusy] = useState(false); const [pwMsg, setPwMsg] = useState(""); const [pwErr, setPwErr] = useState("");
  const changePassword = async (event: React.FormEvent) => {
    event.preventDefault(); setPwMsg(""); setPwErr("");
    if (pw.length < 8) { setPwErr("Password must be at least 8 characters."); return; }
    if (pw !== pw2) { setPwErr("The two passwords do not match."); return; }
    setPwBusy(true);
    try {
      const result = await supabase.auth.updateUser({ password: pw });
      if (result.error) { setPwErr("Could not change your password. Please try again."); return; }
      setPw(""); setPw2(""); setPwMsg("Your password has been changed.");
    } catch { setPwErr("Could not change your password. Please try again."); } finally { setPwBusy(false); }
  };
  useEffect(() => { setFirst(meta("first_name")); setMiddle(meta("middle_name")); setLast(meta("last_name")); setCountry(meta("country_code")); setName(savedName); setTelegram(savedTelegram); setStudent(user.user_metadata["is_student"] === true); }, [savedName, savedTelegram, user]);
  const isStudent = user.user_metadata["is_student"] === true;
  const voucherQuery = useQuery({ queryKey: ["customer-student-voucher"], queryFn: () => loadVoucher(), enabled: isStudent });
  const voucher = isStudent ? voucherQuery.data?.code ?? null : null;
  const voucherOffer = voucherQuery.data ? `${voucherQuery.data.discount_type === "percent" ? `${voucherQuery.data.value}% off` : `$${voucherQuery.data.value} off`} ${voucherQuery.data.all_products ? "every product" : "selected products"}` : "";
  const save = async (event: React.FormEvent) => {
    event.preventDefault(); setBusy(true); setNotice(""); setError("");
    try {
      const result = await supabase.auth.updateUser({ data: { ...(first.trim() ? customerSignupMetadata(first, middle, last, country) : { display_name: name.trim() }), is_student: student, telegram_username: telegram.trim().replace(/^@/, "").slice(0, 32) } });
      if (result.error) { setError("Could not save your details. Please try again."); return; }
      setNotice("Your details have been saved.");
      await queryClient.invalidateQueries({ queryKey: ["customer-account-summary", user.id] });
    } catch { setError("Could not save your details. Please try again."); } finally { setBusy(false); }
  };
  const initials = (savedName || user.email || "F").slice(0, 1).toUpperCase();
  return <section className="space-y-8">
    <header className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-6">
      <div className="flex min-w-0 items-center gap-4">
        <span className="flex size-16 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary heading-4">{initials}</span>
        <div className="min-w-0"><p className="caption-3 flex items-center gap-2 text-muted-foreground"><BrandIcon size={18} />{memberLabel(memberNumber)} · My account</p><h1 className="heading-4 mt-2 break-words">{savedName || "Your store account"}</h1><p className="body-6 mt-2 break-all text-muted-foreground">{user.email}</p><p className="caption-3 mt-2 flex items-center gap-2 text-success"><CheckCircle size={16} weight="fill"/>Email verified</p></div>
      </div>
      <Button variant="outline" onClick={signOut}>Sign out</Button>
    </header>
    {summary.isError ? <p role="alert" className="text-sm text-destructive">Could not load your totals. <Button variant="link" onClick={() => void summary.refetch()}>Try again</Button></p> : <div className="grid gap-4 sm:grid-cols-3">
      <div className="rounded-lg border border-border bg-card p-5 shadow-soft"><Wallet size={22} className="text-primary"/><p className="caption-3 mt-3 text-muted-foreground">Total spent</p><div className="title-2 mt-2 tabular-nums">{summary.isPending ? "…" : summary.data?.spending.length ? summary.data.spending.map(s => <p key={s.currency}>{s.amount.toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})} <span className="caption-3 text-muted-foreground">{s.currency}</span></p>) : "0.00"}</div><p className="caption-4 mt-2 text-muted-foreground">Confirmed purchases</p></div>
      <div className="rounded-lg border border-border bg-card p-5 shadow-soft"><ShoppingBag size={22} className="text-primary"/><p className="caption-3 mt-3 text-muted-foreground">Orders</p><p className="heading-4 mt-2 tabular-nums">{summary.isPending ? "…" : summary.data?.orderCount ?? 0}</p><p className="caption-4 mt-2 text-muted-foreground">{summary.data?.paidCount ?? 0} paid</p></div>
      <div className="rounded-lg border border-border bg-card p-5 shadow-soft"><CheckCircle size={22} className="text-success"/><p className="caption-3 mt-3 text-muted-foreground">Delivered</p><p className="heading-4 mt-2 tabular-nums">{summary.isPending ? "…" : summary.data?.deliveredCount ?? 0}</p><p className="caption-4 mt-2 text-muted-foreground">Completed orders</p></div>
    </div>}
    <div className="grid gap-8 lg:grid-cols-[1fr_1fr]">
      <section><h2 className="title-2 flex items-center gap-2"><UserCircle size={22}/>Personal details</h2>
        <form onSubmit={save} className="mt-4 space-y-4"><div className="grid gap-3 sm:grid-cols-3"><div className="space-y-2"><Label htmlFor="customer-first-name">First name</Label><Input id="customer-first-name" autoComplete="given-name" maxLength={80} value={first} onChange={e => setFirst(e.target.value)}/></div><div className="space-y-2"><Label htmlFor="customer-middle-name">Middle name</Label><Input id="customer-middle-name" autoComplete="additional-name" maxLength={80} value={middle} onChange={e => setMiddle(e.target.value)}/></div><div className="space-y-2"><Label htmlFor="customer-last-name">Last name</Label><Input id="customer-last-name" autoComplete="family-name" maxLength={80} value={last} onChange={e => setLast(e.target.value)}/></div></div>
          {!first.trim() && <div className="space-y-2"><Label htmlFor="customer-display-name">Your name</Label><Input id="customer-display-name" autoComplete="name" maxLength={80} value={name} onChange={e => setName(e.target.value)} placeholder="Your name"/></div>}
          <div className="space-y-2"><Label htmlFor="customer-country">Country</Label><select id="customer-country" value={country} onChange={e => setCountry(e.target.value)} className="h-10 w-full rounded-md border border-input bg-background px-2 text-base sm:text-sm"><option value="">Choose country</option>{countries.map(c => <option key={c.code} value={c.code}>{flagOf(c.code)} {c.name}</option>)}</select></div>
          <div className="space-y-2"><Label htmlFor="customer-telegram">Telegram username</Label><Input id="customer-telegram" autoComplete="off" maxLength={33} value={telegram} onChange={e => setTelegram(e.target.value)} placeholder="@yourname"/><p className="caption-4 text-muted-foreground">So our team can reach you on Telegram about your orders.</p></div>
          <div className="flex items-center justify-between gap-4 border-y border-border py-4"><Label htmlFor="customer-student" className="flex items-center gap-2"><GraduationCap size={22}/>I'm a student</Label><Switch id="customer-student" checked={student} onCheckedChange={setStudent}/></div>
          {error && <p role="alert" className="body-6 text-destructive">{error}</p>}{notice && <p role="status" className="body-6 text-success">{notice}</p>}
          <Button type="submit" disabled={busy}>{busy ? "Saving…" : "Save details"}</Button>
        </form>
      </section>
      <section className="border-t border-border pt-6 lg:border-l lg:border-t-0 lg:pl-8 lg:pt-0"><h2 className="title-2 flex items-center gap-2"><GraduationCap size={22}/>Student voucher</h2>
        {voucher ? <><div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-primary/20 bg-primary/5 p-4"><code className="title-3 font-mono">{voucher}</code><Button variant="ghost" size="icon" aria-label="Copy student voucher" onClick={async () => { try { await navigator.clipboard.writeText(voucher); setCopied(true); } catch { setError("Could not copy the code. Please select it and copy."); } }}>{copied ? <CheckCircle size={20}/> : <Copy size={20}/>}</Button></div><p className="caption-3 mt-3 text-muted-foreground">{voucherOffer} — apply this code at checkout on the website or in the bot.</p>{voucherQuery.data?.description && <p className="caption-3 mt-2 text-muted-foreground">{voucherQuery.data.description}</p>}{copied && <p role="status" className="caption-3 mt-2 text-success">Code copied</p>}</> : <p className="body-6 mt-4 text-muted-foreground">{!isStudent ? "Save your student status to see your student voucher." : voucherQuery.isPending ? "Loading your student voucher…" : voucherQuery.isError ? "Could not load your student voucher. Please reload the page." : "There is no student voucher available right now."}</p>}
      </section>
    </div>
    <section className="border-t border-border pt-6"><h2 className="title-2">Change password</h2>
      <form onSubmit={changePassword} className="mt-4 grid gap-4 sm:grid-cols-2"><div className="space-y-2"><Label htmlFor="customer-new-password">New password</Label><Input id="customer-new-password" type="password" autoComplete="new-password" value={pw} onChange={e => setPw(e.target.value)}/></div><div className="space-y-2"><Label htmlFor="customer-confirm-password">Confirm new password</Label><Input id="customer-confirm-password" type="password" autoComplete="new-password" value={pw2} onChange={e => setPw2(e.target.value)}/></div>
        <div className="sm:col-span-2 space-y-3">{pwErr && <p role="alert" className="body-6 text-destructive">{pwErr}</p>}{pwMsg && <p role="status" className="body-6 text-success">{pwMsg}</p>}<Button type="submit" disabled={pwBusy}>{pwBusy ? "Saving…" : "Change password"}</Button></div>
      </form>
    </section>
    <section className="border-t border-border pt-6"><div className="flex items-center justify-between gap-3"><h2 className="title-2 flex items-center gap-2"><Receipt size={22}/>My orders</h2><Button asChild variant="ghost"><Link to="/shop" search={{view: "orders"}}>View all<ArrowUpRight size={18}/></Link></Button></div>
      {orders.isError ? <p role="alert" className="body-6 mt-4 text-destructive">Could not load orders. <Button variant="link" onClick={() => void orders.refetch()}>Try again</Button></p> : orders.isPending ? <div role="status" aria-label="Loading orders" className="mt-4 space-y-3">{[1,2,3].map(i=><div key={i} className="h-20 animate-pulse rounded-lg bg-muted" />)}</div> : !orders.data?.length ? <div className="py-8 text-center"><ShoppingBag size={32} className="mx-auto text-muted-foreground"/><p className="title-3 mt-3">No orders yet</p><Button asChild className="mt-4"><Link to="/shop">Browse shop<ArrowUpRight size={18}/></Link></Button></div> : <ul className="mt-4 divide-y divide-border">{orders.data.slice(0, 5).map(o => <li key={o.id}><Link to="/shop" search={{view: "orders"}} aria-label={`Open order ${o.order_number}`} className="-mx-2 flex flex-wrap items-center justify-between gap-3 rounded-lg px-2 py-4 transition hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><div className="min-w-0"><p className="title-4 break-words">{o.items.map(i => i.product_name).join(", ") || o.order_number}</p><p className="caption-3 mt-1 text-muted-foreground">{o.order_number} · {new Date(o.created_at).toLocaleDateString("en-GB")}</p></div><div className="text-right"><p className="body-6 tabular-nums">{o.currency==='XTR'?o.stars_total:Number(o.total).toFixed(2)} {o.currency}</p><p className={`caption-3 mt-1 ${o.status === "delivered" ? "text-success" : "text-muted-foreground"}`}>{o.status.replaceAll("_", " ")}</p>{["under_review", "awaiting_email"].includes(o.status) && o.submitted_at && <ReviewCountdown submittedAt={o.submitted_at} className="caption-3 mt-1 text-primary"/>}</div></Link></li>)}</ul>}
    </section>
    <CustomerNotices userId={user.id} />
  </section>;
}