import { useCallback, useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import { botAlertsOverview, botAlertsPump, botAlertsSetNight, botSendAnnouncement } from "@/lib/bot-alerts.functions";
import { ALERT_LABELS, type AlertKind } from "@/lib/bot-alert-policy";

const wait = (ms: number) => new Promise((resolve) => window.setTimeout(resolve, ms));

/** Keeps sending queued bot notifications while an Admin page is open; the timer finishes the rest if it closes. */
export function useBotAlertPump() {
  const pumpFn = useServerFn(botAlertsPump);
  const [state, setState] = useState({ active: false, sent: 0, remaining: 0 });
  const running = useRef(false);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const start = useCallback(async () => {
    if (running.current) return;
    running.current = true;
    let sent = 0, errors = 0, idle = 0;
    setState({ active: true, sent: 0, remaining: 0 });
    try {
      while (alive.current) {
        try {
          const round = await pumpFn();
          errors = 0;
          sent += round.sent;
          if (alive.current) setState({ active: true, sent, remaining: round.remaining });
          if (!round.busy && round.remaining === 0) break;
          if (round.busy || (!round.sent && !round.failed)) { if (++idle > 20) break; await wait(2000); } else idle = 0;
        } catch {
          if (++errors >= 3) break;
          await wait(2000);
        }
      }
    } finally {
      running.current = false;
      if (alive.current) setState((current) => ({ ...current, active: false }));
    }
  }, [pumpFn]);
  return { ...state, start };
}

export function BotSendProgress({ pump }: { pump: { active: boolean; sent: number; remaining: number } }) {
  if (!pump.active && !pump.sent) return null;
  const total = pump.sent + pump.remaining;
  const percent = total ? Math.round((pump.sent / total) * 100) : 100;
  return (
    <div role="status" className="rounded-xl border border-primary/40 bg-primary/5 p-3 text-sm">
      <p className="font-medium">{pump.active ? "Sending to bot users…" : "Bot notification sent."} <span className="tabular-nums text-muted-foreground">{pump.sent} sent{pump.remaining ? ` · ${pump.remaining} left` : ""}</span></p>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary transition-[width]" style={{ width: `${percent}%` }} /></div>
      {pump.active && <p className="mt-1.5 text-xs text-muted-foreground">Messages go out one by one. You can leave this page; sending continues on its own.</p>}
    </div>
  );
}

type Overview = Awaited<ReturnType<typeof botAlertsOverview>>;

export function AnnouncementCard({ notify }: { notify: (message: string) => void }) {
  const overviewFn = useServerFn(botAlertsOverview);
  const sendFn = useServerFn(botSendAnnouncement);
  const nightFn = useServerFn(botAlertsSetNight);
  const pump = useBotAlertPump();
  const [overview, setOverview] = useState<Overview | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try { setOverview(await overviewFn()); } catch { /* the card still works without the counts */ }
  }, [overviewFn]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => { if (!pump.active && pump.sent) void load(); }, [pump.active, pump.sent, load]);

  const send = async () => {
    const message = text.trim();
    if (!message || busy) return;
    if (!window.confirm(`Send this announcement to ${overview?.announcementAudience ?? "all"} bot users now?`)) return;
    setBusy(true);
    try {
      const result = await sendFn({ data: { message } });
      if (!result.ok) { notify(result.reason); return; }
      notify(`Announcement is going out to ${result.audience} bot users.`);
      setText("");
      void pump.start();
      await load();
    } catch (error) { notify(error instanceof Error ? error.message : "Could not send the announcement."); }
    finally { setBusy(false); }
  };

  return (
    <section className="rounded-2xl border border-border bg-card p-4 shadow-soft sm:p-5">
      <h2 className="text-lg font-bold">📢 Announcement · send now</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Goes straight to every bot user{overview ? ` (${overview.announcementAudience} people)` : ""}, any time, with no daily limit. Messages are sent one by one so Telegram does not treat the bot as spam.
      </p>
      <label className="mt-3 block">
        <span className="sr-only">Announcement message</span>
        <textarea rows={4} maxLength={3500} value={text} onChange={(event) => setText(event.target.value)} placeholder="Example: The bot is under maintenance for 30 minutes. Orders will be delivered after that." className="w-full rounded-xl border border-border bg-background px-3 py-2 text-base sm:text-sm" />
      </label>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs tabular-nums text-muted-foreground">{text.length}/3500</span>
        <Button type="button" className="h-11 px-5" disabled={busy || !text.trim()} onClick={() => void send()}>{busy ? "Queuing…" : "Send to all bot users"}</Button>
      </div>
      <div className="mt-3 space-y-3">
        <BotSendProgress pump={pump} />
        {overview && overview.due > 0 && !pump.active && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border p-3 text-sm">
            <span>{overview.due} message(s) are still waiting to go out.</span>
            <Button type="button" variant="outline" onClick={() => void pump.start()}>Send them now</Button>
          </div>
        )}
        {overview && (
          <label className="flex items-start gap-2 rounded-xl border border-border p-3 text-sm">
            <input type="checkbox" className="mt-1" checked={overview.sendAtNight} onChange={async (event) => { const sendAtNight = event.target.checked; try { await nightFn({ data: { sendAtNight } }); setOverview({ ...overview, sendAtNight }); notify(sendAtNight ? "Product notifications now go out at night too." : "Product notifications now wait until 9:00 AM IST at night."); } catch { notify("Could not change this setting."); } }} />
            <span>Send product notifications at night too<span className="block text-xs text-muted-foreground">Off: New, Hot, Out of stock and Back in stock messages made between 10 PM and 9 AM IST go out at 9 AM. They reach {overview.productAudience} people (everyone except those who pressed Stop offers).</span></span>
          </label>
        )}
        {overview && overview.recent.length > 0 && (
          <div>
            <h3 className="text-sm font-bold">Recent bot notifications</h3>
            <ul className="mt-2 divide-y divide-border rounded-xl border border-border">
              {overview.recent.map((row) => (
                <li key={row.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 p-3 text-sm">
                  <div className="min-w-0">
                    <p className="font-medium">{ALERT_LABELS[row.kind as AlertKind] ?? row.kind}{row.source === "auto" ? " · automatic" : ""}</p>
                    <p className="truncate text-xs text-muted-foreground">{row.message}</p>
                  </div>
                  <p className="shrink-0 text-right text-xs tabular-nums text-muted-foreground">{row.sent}/{row.audience} sent{row.waiting ? <span className="block">{row.waiting} waiting</span> : null}{row.failed ? <span className="block">{row.failed} not reached</span> : null}</p>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}
