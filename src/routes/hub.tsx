import { useCallback, useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { completeTask, getHubState, redeemReward, verifyMembership, type HubState } from "@/lib/hub.functions";
import { Gift } from "lucide-react";
import { SiteNav } from "@/components/site/site-nav";
import { BRAND } from "@/lib/brand";
import { ExtensionDownloadButton } from "@/components/site/extension-download-button";

export const Route = createFileRoute("/hub")({
  head: ({ match }) => Object.hasOwn(match.search, "t") ? {
    meta: [
      { title: `Free Rewards — ${BRAND.name}` },
      { name: "robots", content: "noindex, follow" },
    ],
  } : ({
    meta: [
      { title: "Free Rewards — Foxy AI Hub" },
      {
        name: "description",
        content:
          "Invite friends, collect credits and unlock free FoxGEN Pro extension licenses from your rewards dashboard.",
      },
      { property: "og:title", content: "Free Rewards — Foxy AI Hub" },
      { property: "og:description", content: "Earn credits with referrals and unlock free extension licenses." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [{ rel: "canonical", href: `${BRAND.site}/hub` }],
  }),
  component: HubPage,
});

const TABS = [
  "Dashboard",
  "Invite",
  "Tasks",
  "Store",
  "My Licenses",
  "Credits",
  "Leaderboard",
  "Download",
] as const;
type Tab = (typeof TABS)[number];

function Card({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-2xl border border-border bg-card p-5 shadow-soft">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="mt-2 font-display text-3xl font-bold capitalize tabular-nums">{value}</p>
    </div>
  );
}

function HubPage() {
  const load = useServerFn(getHubState);
  const done = useServerFn(completeTask);
  const verify = useServerFn(verifyMembership);
  const redeem = useServerFn(redeemReward);

  const [token, setToken] = useState("");
  const [state, setState] = useState<HubState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("Dashboard");
  const [busy, setBusy] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [unlocked, setUnlocked] = useState<{ license_key: string; duration_days: number; credits_used: number } | null>(null);

  useEffect(() => {
    const url = new URL(window.location.href);
    const fromUrl = url.searchParams.get("t");
    const stored = localStorage.getItem("foxgen_hub_token");
    const t = fromUrl || stored || "";
    if (fromUrl) localStorage.setItem("foxgen_hub_token", fromUrl);
    setToken(t);
  }, []);

  const refresh = useCallback(
    async (t: string) => {
      if (!t) return;
      try {
        setState(await load({ data: { token: t } }));
        setError(null);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not load your account.");
      }
    },
    [load],
  );

  useEffect(() => {
    void refresh(token);
  }, [token, refresh]);

  if (!token || error) {
    return (
      <div className="min-h-screen bg-background">
      <SiteNav />
      <main id="main" className="container-page flex justify-center py-16 sm:py-24">
        <div className="rewards-entry w-full max-w-md rounded-3xl border border-border bg-card p-7 shadow-lift sm:p-9">
        <img src="/images/foxy/rewards-gift.webp" alt="" width={440} height={440} className="rewards-gift-art" />
        <span className="flex size-14 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-ember">
          <Gift className="size-6" />
        </span>
        <p className="eyebrow mt-6 text-primary">Free rewards</p>
        <h1 className="mt-2 text-3xl font-bold">{BRAND.name} Rewards Hub</h1>
        <p className="mt-3 text-sm text-muted-foreground">
          {error ?? "Open the Telegram bot, tap “My account” and use the web dashboard link to sign in."}
        </p>
        <label className="mt-6 block text-sm font-medium" htmlFor="hub-token">Access token</label>
        <input
          id="hub-token"
          placeholder="Paste your access token"
          className="mt-1.5 h-11 w-full rounded-xl border border-input bg-background px-4 text-sm outline-none focus:border-primary"
          onChange={(e) => {
            const t = e.target.value.trim();
            if (t.length > 20) {
              localStorage.setItem("foxgen_hub_token", t);
              setError(null);
              setToken(t);
            }
          }}
        />
        </div>
      </main>
      </div>
    );
  }

  if (!state)
    return (
      <div className="min-h-screen bg-background">
        <SiteNav />
        <main id="main" className="container-page py-12">
          <div className="h-24 animate-pulse rounded-2xl bg-muted" />
          <div className="mt-6 grid gap-4 sm:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-28 animate-pulse rounded-2xl bg-muted" />
            ))}
          </div>
        </main>
      </div>
    );

  const links = state.links;
  const shareMessage = state.referralLink
    ? `🦊 Join FoxGEN PRO Rewards Hub!\n\n🎁 Earn FREE Lovable Unlimited Extension licenses.\n\nComplete tasks, invite friends and earn credits.\n\nJoin using my referral link:\n${state.referralLink}`
    : "";
  const encodedMessage = encodeURIComponent(shareMessage);

  async function run(fn: () => Promise<string | void>) {
    setBusy(true);
    try {
      const msg = await fn();
      if (msg) setFlash(msg);
      await refresh(token);
    } catch (err) {
      setFlash(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-background">
    <SiteNav />
    <main id="main" className="container-page max-w-6xl py-10">
      <header className="rewards-header mb-8 rounded-3xl border border-border bg-card p-6 shadow-soft sm:p-8">
        <img src="/images/foxy/rewards-gift.webp" alt="" width={440} height={440} className="rewards-gift-art" />
        <div className="flex min-w-0 items-center gap-4">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full border border-primary/40 bg-primary/10 text-lg font-black text-primary">
            {avatarFailed ? (
              state.profile.initials
            ) : (
              <img
                src={`/api/public/telegram/avatar?t=${encodeURIComponent(token)}`}
                alt={`${state.profile.name} profile`}
                className="h-full w-full object-cover"
                onError={() => setAvatarFailed(true)}
              />
            )}
          </div>
          <div>
            <h1 className="text-2xl font-bold sm:text-3xl">{links["brand_name"] || `${BRAND.name} Rewards Hub`}</h1>
            <p className="text-sm font-semibold">{state.profile.name}{state.profile.username ? ` · @${state.profile.username}` : ""}</p>
            <p className="text-sm text-muted-foreground">{links["brand_description"] || "Earn. Refer. Unlock."}</p>
          </div>
        </div>
      </header>

      <nav className="no-scrollbar mb-8 flex gap-1 overflow-x-auto rounded-xl border border-border bg-card p-1 shadow-soft">
        {TABS.map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`h-9 shrink-0 rounded-lg px-4 text-sm font-medium transition ${
              tab === t ? "bg-ink text-ink-foreground" : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {t}
          </button>
        ))}
      </nav>

      {flash && <p className="mb-4 rounded-xl border border-primary/40 bg-primary/10 px-4 py-3 text-sm">{flash}</p>}

      {tab === "Dashboard" && (
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card label="Available credits" value={state.profile.credits_available} />
          <Card label="Total earned" value={state.profile.credits_earned} />
          <Card label="Total spent" value={state.profile.credits_spent} />
           <Card label="Joined referrals" value={state.verifiedReferrals} />
          <Card label="Bonus credits" value={state.bonusCredits} />
          <Card label="Pending referrals" value={state.pendingReferrals} />
          <Card label="Status" value={state.profile.status} />
          {state.announcements.map((a) => (
            <div key={a.title} className="rounded-2xl border border-border bg-card/60 p-5 sm:col-span-2 lg:col-span-4">
              <p className="font-bold">{a.title}</p>
              <p className="text-sm text-muted-foreground">{a.message}</p>
              {a.button_url && (
                <a className="mt-2 inline-block text-sm font-semibold text-primary" href={a.button_url}>
                  {a.button_text || "Open"}
                </a>
              )}
            </div>
          ))}
        </section>
      )}

      {tab === "Invite" && (
        <section className="rounded-2xl border border-border bg-card/60 p-6">
          <h2 className="text-xl font-black">👥 Invite & Earn</h2>
          {!state.referralLink ? (
            <div className="mt-5 border border-border bg-muted/40 p-5">
              <p className="font-bold">Complete every required task first.</p>
              <p className="mt-1 text-sm text-muted-foreground">Your referral link unlocks after your account is fully verified.</p>
              <button onClick={() => setTab("Tasks")} className="mt-4 rounded-xl bg-primary px-4 py-2 text-xs font-black text-primary-foreground">Open Tasks</button>
            </div>
          ) : (
          <>
           <p className="mt-1 text-sm text-muted-foreground">A friend's first bot Start = 1 credit.</p>
          <div className="mt-5 grid gap-3 sm:grid-cols-3">
             <Card label="Joined referrals" value={state.verifiedReferrals} />
            <Card label="Available credits" value={state.profile.credits_available} />
            <Card label="Referral code" value={state.profile.referral_code ?? "—"} />
          </div>
          <p className="mt-5 text-xs font-bold uppercase text-muted-foreground">Your referral link</p>
          <p className="mt-2 break-all rounded-xl bg-muted/40 px-4 py-3 font-mono text-sm">{state.referralLink}</p>
          {state.nextReward && (
            <div className="mt-5">
              <div className="flex justify-between text-sm">
                <span>Next reward: <b>{state.nextReward.name}</b></span>
                <span>{state.nextReward.progress} / {state.nextReward.credit_cost} credits</span>
              </div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted">
                <div className="h-full bg-primary" style={{ width: `${Math.min(100, (state.nextReward.progress / state.nextReward.credit_cost) * 100)}%` }} />
              </div>
            </div>
          )}
          <div className="mt-5 flex flex-wrap gap-2">
            <a href={`https://t.me/share/url?url=${encodeURIComponent(state.referralLink)}&text=${encodeURIComponent(shareMessage.replace(state.referralLink, ""))}`} target="_blank" rel="noreferrer" className="rounded-xl border border-border px-4 py-2 text-xs font-bold">Telegram Share</a>
            <a href={`https://wa.me/?text=${encodedMessage}`} target="_blank" rel="noreferrer" className="rounded-xl border border-border px-4 py-2 text-xs font-bold">WhatsApp Share</a>
            <a href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(state.referralLink)}`} target="_blank" rel="noreferrer" className="rounded-xl border border-border px-4 py-2 text-xs font-bold">Facebook Share</a>
            <button onClick={() => navigator.clipboard.writeText(state.referralLink ?? "").then(() => setFlash("Referral link copied"))} className="rounded-xl bg-primary px-4 py-2 text-xs font-black text-primary-foreground">Copy Referral Link</button>
          </div>
          </>
          )}
        </section>
      )}

      {tab === "Tasks" && (
        <section className="space-y-3">
          {state.tasks.map((t) => (
            <div key={t.id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-border bg-card/60 p-4">
              <div className="flex-1">
                <p className="font-bold">
                  {t.completed ? "✅ " : "⬜ "}
                  {t.name}
                </p>
                <p className="text-xs text-muted-foreground">{t.description}</p>
              </div>
              {t.url && (
                <a
                  href={t.url}
                  target="_blank"
                  rel="noreferrer"
                  className="rounded-lg border border-border px-3 py-2 text-xs font-semibold"
                >
                  Open
                </a>
              )}
              {t.verification_type === "manual_confirmation" && !t.completed && (
                <button
                  disabled={busy}
                  onClick={() => run(async () => void (await done({ data: { token, taskId: t.id } })))}
                  className="rounded-lg bg-primary px-3 py-2 text-xs font-bold text-primary-foreground"
                >
                  I completed this
                </button>
              )}
            </div>
          ))}
          <button
            disabled={busy}
            onClick={() =>
              run(async () => {
                const res = await verify({ data: { token } });
                await refresh(token);
                return res.allDone ? "Verified — account active!" : "Some required tasks are still incomplete.";
              })
            }
            className="rounded-xl bg-ink px-5 py-3 text-xs font-black uppercase text-ink-foreground"
          >
            Complete verification
          </button>
        </section>
      )}

      {tab === "Store" && (
        <section className="space-y-5">
          {unlocked && (
            <div className="border border-primary bg-primary/10 p-6">
              <h2 className="text-2xl font-black">🎉 Congratulations!</h2>
              <p className="mt-1 text-sm">Your FoxGEN licence was generated instantly.</p>
              <p className="mt-5 text-xs font-bold uppercase text-muted-foreground">Your Lovable Unlimited License</p>
              <p className="mt-2 break-all font-mono text-xl font-black text-primary">{unlocked.license_key}</p>
              <p className="mt-3 text-sm">📅 {unlocked.duration_days} Days · 💰 {unlocked.credits_used} Credits Used</p>
              <p className="mt-1 text-xs text-muted-foreground">Keep your license key safe.</p>
              <div className="mt-4 flex gap-2">
                <button onClick={() => navigator.clipboard.writeText(unlocked.license_key).then(() => setFlash("License copied"))} className="rounded-lg bg-primary px-4 py-2 text-xs font-black text-primary-foreground">📋 Copy License</button>
                <button onClick={() => setTab("My Licenses")} className="rounded-lg border border-border px-4 py-2 text-xs font-black">🔑 My Licenses</button>
              </div>
            </div>
          )}
          <div className="grid gap-4 sm:grid-cols-3">
          {state.rewards.map((r) => (
            <div key={r.id} className="rounded-lg border border-border bg-card/60 p-6">
              <p className="text-xs font-black uppercase text-primary">{r.duration_days === 15 ? "🟢" : r.duration_days === 30 ? "🔵" : "🟣"} {r.duration_days} Days License</p>
              <p className="mt-3 text-sm text-muted-foreground">Lovable Unlimited Extension License</p>
              <p className="mt-5 text-3xl font-black">💰 {r.credit_cost}</p>
              <p className="text-xs text-muted-foreground">Credits</p>
              <button
                disabled={busy || state.profile.credits_available < r.credit_cost}
                onClick={() =>
                  run(async () => {
                    const row = await redeem({ data: { token, rewardId: r.id } });
                    setUnlocked(row);
                    return "License generated successfully.";
                  })
                }
                className="mt-4 w-full rounded-xl bg-primary px-4 py-2 text-xs font-black uppercase text-primary-foreground"
              >
                🔑 Generate License
              </button>
            </div>
          ))}
          </div>
        </section>
      )}

      {tab === "My Licenses" && (
        <section className="space-y-2">
          {state.licenses.length === 0 && <p className="text-sm text-muted-foreground">No licenses yet.</p>}
          {state.licenses.map((l) => (
            <div key={l.license_key} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card/60 p-4">
              <div><p className="font-mono text-sm text-primary">{l.license_key}</p><p className="text-xs text-muted-foreground">{l.duration_days} days · {l.status} · {new Date(l.redeemed_at).toLocaleString()}</p></div>
              <button onClick={() => navigator.clipboard.writeText(l.license_key).then(() => setFlash("License copied"))} className="rounded-lg border border-border px-3 py-2 text-xs font-bold">📋 Copy</button>
            </div>
          ))}
        </section>
      )}

      {tab === "Credits" && (
        <section className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-4">
            <Card label="Available" value={state.profile.credits_available} />
            <Card label="Total earned" value={state.profile.credits_earned} />
            <Card label="Total spent" value={state.profile.credits_spent} />
            <Card label="Bonus credits" value={state.bonusCredits} />
          </div>
          <div className="space-y-2">
          {state.transactions.map((t) => (
            <div key={t.id} className="grid grid-cols-[1fr_auto] gap-2 rounded-xl border border-border bg-card/60 p-3 text-sm">
              <div><p>{t.description || t.transaction_type}</p><p className="text-xs text-muted-foreground">{t.transaction_type.replace(/_/g, " ")} · {new Date(t.created_at).toLocaleString()}</p></div>
              <span className={t.amount > 0 ? "font-bold text-primary" : "font-bold text-destructive"}>{t.amount > 0 ? `+${t.amount}` : t.amount}</span>
            </div>
          ))}
          </div>
        </section>
      )}

      {tab === "Leaderboard" && (
        <section className="space-y-2">
          {state.leaderboard.map((row, i) => (
            <div key={i} className="flex justify-between rounded-xl border border-border bg-card/60 p-3 text-sm">
              <span>
                #{i + 1} {row.name}
              </span>
              <span className="font-bold">{row.credits} credits</span>
            </div>
          ))}
        </section>
      )}

      {tab === "Download" && (
        <section className="border border-border bg-card/60 p-7 text-center">
          <h2 className="text-3xl font-black">🦊 {links["extension_name"] || "FoxGEN PRO Extension"}</h2>
          <p className="mt-2 text-sm">Lovable Unlimited Extension Experience</p>
          <p className="mt-1 text-xs font-bold uppercase text-primary">Premium Access • Unlimited Possibilities</p>
          <div className="mt-5 flex flex-wrap justify-center gap-3 text-xs text-muted-foreground"><span>Version {links["extension_version"] || "—"}</span>{links["extension_release_date"] && <span>Released {links["extension_release_date"]}</span>}</div>
          {links["extension_description"] && <p className="mx-auto mt-4 max-w-2xl text-sm text-muted-foreground">{links["extension_description"]}</p>}
          <a
            href="/foxgen-pro-extension.zip"
            download="FoxGEN-Pro-5.1.5.zip"
            className="mt-6 inline-block rounded-xl bg-primary px-6 py-3 text-xs font-black uppercase text-primary-foreground"
          >
            📥 Download Extension
          </a>
          <div className="mx-auto mt-6 max-w-2xl border border-border bg-background/40 p-5">
            <p className="text-xs font-black uppercase tracking-[0.3em] text-primary">Lovable edition</p>
            <p className="mt-1 text-lg font-bold">FoxGEN Pro 6.3.0</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Reliable activation, stable device binding, and direct Approve action.
            </p>
            <a
              href="/foxgen-pro-lovable-extension.zip"
              download="FoxGEN-Pro-Lovable-6.3.0.zip"
              className="mt-4 inline-block rounded-xl bg-primary px-6 py-3 text-xs font-black uppercase text-primary-foreground"
            >
              📥 Download Extension
            </a>
          </div>

          <div className="mx-auto mt-6 max-w-2xl border border-primary/30 bg-background/40 p-5">
            <p className="text-xs font-black uppercase tracking-[0.3em] text-primary">New edition</p>
            <p className="mt-1 text-lg font-bold">FoxGEN Pro 6.10</p>
            <p className="mt-1 text-xs text-muted-foreground">Premium design · FoxGEN license activation</p>
            <a
              href="/foxgen-pro-6.10.zip"
              download="FoxGEN-Pro-6.10.zip"
              className="mt-4 inline-block rounded-xl bg-primary px-6 py-3 text-xs font-black uppercase text-primary-foreground"
            >
              📥 Download FoxGEN Pro 6.10
            </a>
          </div>

          <div className="mx-auto mt-6 max-w-2xl border border-accent/30 bg-background/40 p-5">
            <div className="flex flex-col items-center gap-3 sm:flex-row sm:text-left">
              <img
                src={BRAND.mark}
                alt="FoxGEN Pro logo"
                width={64}
                height={64}
                className="h-16 w-16 rounded-xl border border-accent/30 object-cover"
              />
              <div className="flex-1">
                <p className="text-xs font-black uppercase tracking-[0.3em] text-accent">New edition</p>
                <p className="mt-1 text-lg font-bold">FoxGEN Pro 5.40</p>
                <p className="mt-1 text-xs text-muted-foreground">FoxGEN branding and licence activation</p>
              </div>
            </div>
            <div className="mt-4 flex justify-center"><ExtensionDownloadButton /></div>
          </div>

          <p className="mt-7 text-xs font-bold uppercase text-muted-foreground">Need help?</p>
          <div className="mt-3 flex flex-wrap justify-center gap-3 text-sm text-primary">
            {links["installation_guide_url"] && <a className="rounded-lg border border-border px-4 py-2" href={links["installation_guide_url"]}>📖 Installation Guide</a>}
            {links["tutorial_url"] && <a className="rounded-lg border border-border px-4 py-2" href={links["tutorial_url"]}>▶️ Video Tutorial</a>}
            {links["support_url"] && <a className="rounded-lg border border-border px-4 py-2" href={links["support_url"]}>💬 Contact Support</a>}
          </div>
        </section>
      )}
    </main>
    </div>
  );
}
