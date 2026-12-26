import { useEffect, useState } from "react";
import { Link, useLocation, useMatch } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Check, Copy, ShoppingBagOpen, Snowflake, Timer } from "@phosphor-icons/react/dist/ssr";
import { CHRISTMAS_CREATIVE, SEASON_OFFER } from "@/config/season-offer";
import { countdownParts } from "@/lib/festive-offer";
import { DialogTrigger } from "@/components/ui/dialog";
import { seasonOfferQuery } from "@/lib/season-offer.functions";
import { seasonCreativeLive, seasonPosterPath, seasonSavingsLabel, seasonTimeLeft, type SeasonOffer } from "@/lib/season-offer";

const SEASON_KEY = seasonOfferQuery.queryKey;
const MAX_TIMEOUT = 2_147_483_647;

/**
 * The live seasonal offer, or null. Every seasonal element reads this one cached answer, so the
 * whole campaign appears and disappears together and the coupon is asked for once.
 */
export function useSeasonOffer(): SeasonOffer | null {
  return useSeasonOfferState().offer;
}

/**
 * The same cached answer with its status: `settled` once the coupon has been asked for (or the page never
 * asks), and `christmas` while the live offer may wear the Christmas artwork. One request, no extra timer.
 */
export function useSeasonOfferState() {
  const pathname = useLocation({ select: (l) => l.pathname });
  const allowed = seasonPosterPath(pathname);
  // The first page carries the answer, so the right top section is drawn at once instead of swapping in later.
  const carried = useMatch({ from: "__root__", select: (match) => match.loaderData?.season });
  const { data, isFetched, isPending, isError, refetch } = useQuery({ ...seasonOfferQuery, enabled: allowed, ...(carried ? { initialData: carried.offer } : {}) });
  const expired = Boolean(data?.endsAt && Date.parse(data.endsAt) <= Date.now());
  const offer = allowed && data && !expired ? data : null;
  return { offer, settled: !allowed || isFetched || data !== undefined, pending: allowed && isPending, error: allowed && isError, retry: refetch, christmas: seasonCreativeLive(offer, CHRISTMAS_CREATIVE, Date.now()) };
}

/** Three depths of snow: most flakes are far away, a few drift close to the glass. */
const DEPTHS = [
  { size: 1.6, grow: 0.5, opacity: 0.4, time: 17, core: "38%", sway: 6, drift: 18 },
  { size: 3, grow: 0.7, opacity: 0.7, time: 11, core: "34%", sway: 12, drift: 34 },
  { size: 7, grow: 1.6, opacity: 0.42, time: 7, core: "4%", sway: 20, drift: 60 },
] as const;
const DEPTH_ORDER = [0, 1, 0, 1, 2, 0, 1] as const;
const FLAKES = Array.from({ length: 38 }, (_, i) => i);

/** Falling snow. Decorative only: never takes clicks, thins out on phones, stops for reduced motion and hidden tabs. */
export function Snowfall({ className = "" }: { className?: string }) {
  return (
    <div aria-hidden="true" className={`winter-snow ${className}`}>
      {FLAKES.map((i) => {
        const depth = DEPTHS[DEPTH_ORDER[i % DEPTH_ORDER.length] ?? 0] ?? DEPTHS[0];
        const side = i % 2 ? 1 : -1;
        return (
          <span
            key={i}
            className="winter-flake"
            style={{
              left: `${(i * 37 + 11) % 104 - 4}%`,
              animationDelay: `${-((i * 2.37) % depth.time)}s`,
              animationDuration: `${depth.time + (i % 5) * 1.3}s`,
              ["--drift" as string]: `${depth.drift + (i % 4) * 8}px`,
              ["--flake" as string]: `${depth.size + (i % 3) * depth.grow}px`,
              ["--flake-core" as string]: depth.core,
              ["--sway" as string]: `${side * (depth.sway + (i % 3) * 4)}px`,
              ["--sway-time" as string]: `${2.8 + (i % 4) * 0.9}s`,
              ["--flake-opacity" as string]: `${depth.opacity + (i % 3) * 0.08}`,
            }}
          >
            <i />
          </span>
        );
      })}
    </div>
  );
}

/**
 * Site-wide seasonal look: marks the page so the winter styling applies, keeps the snow falling,
 * and drops everything the moment the coupon ends or is switched off.
 */
export function SeasonAmbience() {
  const offer = useSeasonOffer();
  const client = useQueryClient();
  const live = Boolean(offer);
  const endsAt = offer?.endsAt ?? null;

  useEffect(() => {
    const root = document.documentElement;
    if (!live) return;
    root.dataset["season"] = SEASON_OFFER.theme;
    return () => { delete root.dataset["season"]; };
  }, [live]);

  // Ask again exactly when the coupon ends, so the campaign leaves without a reload.
  useEffect(() => {
    const left = seasonTimeLeft(endsAt, Date.now());
    if (left === null) return;
    const id = window.setTimeout(() => void client.invalidateQueries({ queryKey: SEASON_KEY }), Math.min(left + 1000, MAX_TIMEOUT));
    return () => window.clearTimeout(id);
  }, [endsAt, client]);

  // Open pages change artwork the moment a special artwork period starts or ends (same cached answer, no new request).
  useEffect(() => {
    if (!live) return;
    const now = Date.now();
    const next = [Date.parse(CHRISTMAS_CREATIVE.showFrom), Date.parse(CHRISTMAS_CREATIVE.showUntil)].filter((at) => Number.isFinite(at) && at > now).sort((a, b) => a - b)[0];
    if (next === undefined) return;
    const id = window.setTimeout(() => client.setQueryData<SeasonOffer | null>(SEASON_KEY, (old) => (old ? { ...old } : old)), Math.min(next - now + 500, MAX_TIMEOUT));
    return () => window.clearTimeout(id);
  }, [live, client, endsAt]);

  // No point animating snow nobody can see.
  useEffect(() => {
    if (!live) return;
    const root = document.documentElement;
    const sync = () => { root.dataset["seasonPaused"] = document.hidden ? "1" : "0"; };
    sync();
    document.addEventListener("visibilitychange", sync);
    return () => { document.removeEventListener("visibilitychange", sync); delete root.dataset["seasonPaused"]; };
  }, [live]);

  return live ? <Snowfall className="winter-snow-site" /> : null;
}

const pad = (v: number) => String(v).padStart(2, "0");

/** Real time left on the coupon. Shown after mount only, and not at all without an end date. */
export function SeasonCountdown({ endsAt, className = "", blocks = false }: { endsAt: string | null; className?: string; blocks?: boolean }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);
  const left = now === null ? null : seasonTimeLeft(endsAt, now);
  if (!endsAt || left === null) return null;
  const { days, hours, minutes, seconds } = countdownParts(left);
  if (blocks) return (
    <time dateTime={endsAt} className={`winter-entry-countdown ${className}`} aria-label={`${days} days ${hours} hours ${minutes} minutes ${seconds} seconds remaining`}>
      {[[days, "Days"], [hours, "Hours"], [minutes, "Minutes"], [seconds, "Seconds"]].map(([value, label]) => (
        <span key={label} className="winter-entry-time"><strong>{pad(Number(value))}</strong><span>{label}</span></span>
      ))}
    </time>
  );
  return (
    <time dateTime={endsAt} className={`font-mono tabular-nums ${className}`}>
      {days > 0 && `${days}d `}{pad(hours)}h {pad(minutes)}m {pad(seconds)}s
    </time>
  );
}

/** Coupon code with a copy button. The code stays readable if copying is blocked. */
export function SeasonCode({ code, className = "", premium = false }: { code: string; className?: string; premium?: boolean }) {
  const [status, setStatus] = useState<"idle" | "copied" | "failed">("idle");
  const copied = status === "copied";
  const copy = async () => {
    try { await navigator.clipboard.writeText(code); setStatus("copied"); } catch { setStatus("failed"); }
  };
  return (
    <div className={`winter-code season-code-layout items-center gap-3 rounded-xl p-3 ${className}`}>
      <span className="title-2 season-code-value min-w-0 select-text font-mono" data-testid="season-code">{code}</span>
      <button type="button" onClick={copy} className="button-sm winter-copy inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg px-3 py-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        {copied ? <Check size={16} weight="bold" /> : <Copy size={16} weight="bold" />} {copied ? (premium ? "Copied!" : "Copied") : (premium ? "Copy Coupon" : "Copy coupon")}
      </button>
      <span role="status" className="caption-4 season-copy-status">{copied ? "Coupon copied." : status === "failed" ? "Copy unavailable. Select the code to copy it manually." : ""}</span>
    </div>
  );
}

const scope = (offer: SeasonOffer) => (offer.allProducts ? "every product" : "selected products");

/** Slim bar above the navigation: the campaign, the real discount and code, and the real time left. */
export function SeasonBar({ offer }: { offer: SeasonOffer }) {
  const lines = SEASON_OFFER.barLines;
  const [line, setLine] = useState(0);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = window.setInterval(() => setLine((v) => (v + 1) % lines.length), 4500);
    return () => window.clearInterval(id);
  }, [lines.length]);
  return (
    <DialogTrigger type="button" aria-label={`${SEASON_OFFER.headline}: ${offer.percent}% off ${scope(offer)} with code ${offer.code}. View coupon details`} className="winter-bar flex h-9 w-full cursor-pointer items-center justify-center gap-2 px-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
      <Snowflake size={15} weight="bold" className="winter-twinkle shrink-0" aria-hidden="true" />
      <span className="caption-3 shrink-0 uppercase tracking-wider">{SEASON_OFFER.headline}</span>
      <span key={line} className="caption-2 winter-muted winter-bar-line hidden min-w-0 truncate lg:inline">{lines[line]}</span>
      <span className="caption-1 min-w-0 truncate"><span className="font-semibold">{offer.percent}% off</span><span className="hidden min-[420px]:inline"> · {offer.code}</span></span>
      {offer.endsAt && (
        <span className="caption-4 hidden shrink-0 items-center gap-1 sm:inline-flex">
          <Timer size={14} aria-hidden="true" /> <SeasonCountdown endsAt={offer.endsAt} />
        </span>
      )}
      <ArrowRight size={14} weight="bold" className="shrink-0" aria-hidden="true" />
    </DialogTrigger>
  );
}

// Repeatable "random" so the forest is the same on the server and in the browser.
const rand = (n: number) => { const v = Math.sin(n * 127.1) * 43758.5453; return v - Math.floor(v); };
const at = (v: number) => v.toFixed(1);

/** One pine as a silhouette: drooping tiers that widen towards the ground. */
function pine(x: number, base: number, h: number, w: number): { tree: string; snow: string } {
  const tiers = 6;
  const right: string[] = [];
  const left: string[] = [];
  const snow: string[] = [];
  for (let i = 1; i <= tiers; i++) {
    const y = base - h + (h * i) / tiers;
    const half = (w / 2) * (i / tiers) ** 0.85;
    const droop = h * 0.035;
    right.push(`L${at(x + half)} ${at(y + droop)} L${at(x + half * 0.45)} ${at(y)}`);
    left.unshift(`L${at(x - half * 0.45)} ${at(y)} L${at(x - half)} ${at(y + droop)}`);
    // Snow settles on the windward (left) edge of each tier.
    if (i > 1) snow.push(`M${at(x - half * 0.45 * ((i - 1) / i))} ${at(y - h / tiers)} L${at(x - half)} ${at(y + droop)}`);
  }
  return { tree: `M${at(x)} ${at(base - h)} ${right.join(" ")} ${left.join(" ")} Z`, snow: snow.join(" ") };
}

const FAR_PINES = Array.from({ length: 34 }, (_, i) => pine(i * 36 + rand(i) * 22, 126, 30 + rand(i + 50) * 30, 20 + rand(i + 90) * 10).tree).join(" ");
const NEAR_PINES = [40, 96, 170, 262, 430, 770, 938, 1030, 1104, 1168].map((x, i) => pine(x + rand(i + 7) * 14, 140, 66 + rand(i + 20) * 46, 40 + rand(i + 30) * 18));
const NEAR_TREES = NEAR_PINES.map((p) => p.tree).join(" ");
const NEAR_SNOW = NEAR_PINES.map((p) => p.snow).join(" ");

/** Snowy ground: a hazy far forest, darker pines up close and soft snowbanks. Drawn, never a picture. */
export function SeasonScenery({ className = "" }: { className?: string }) {
  return (
    <div aria-hidden="true" className={`winter-scenery ${className}`}>
      <svg viewBox="0 0 1200 160" preserveAspectRatio="xMidYMax slice">
        <path className="winter-pine-far" d={FAR_PINES} />
        <path className="winter-bank-back" d="M0 128C150 112 300 132 470 122C640 112 760 134 930 122C1060 114 1140 124 1200 118V160H0Z" />
        <path className="winter-pine-near" d={NEAR_TREES} />
        <path className="winter-pine-snow" d={NEAR_SNOW} />
        <path className="winter-bank-front" d="M0 142C180 128 330 150 520 140C700 130 860 152 1040 140C1120 135 1170 138 1200 136V160H0Z" />
        <path className="winter-bank-shadow" d="M0 160V152C200 144 360 158 560 150C740 143 900 158 1200 148V160Z" />
      </svg>
    </div>
  );
}

/** Short strip for Shop, Latest offers and product pages. Renders nothing without a live offer. */
export function SeasonStrip({ cta = true, className = "" }: { cta?: boolean; className?: string }) {
  const { offer, christmas } = useSeasonOfferState();
  const onOffers = useLocation({ select: (l) => l.pathname === "/offers" });
  if (!offer) return null;
  if (christmas && onOffers) return <ChristmasSalePanel offer={offer} cta={cta} className={className} />;
  return (
    <section aria-label={SEASON_OFFER.headline} className={`winter-panel relative grid items-center gap-4 overflow-hidden rounded-2xl p-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:p-5 ${className}`}>
      <div className="relative z-[1] min-w-0">
        <p className="caption-3 inline-flex items-center gap-1.5 uppercase tracking-wider"><Snowflake size={14} weight="bold" className="winter-twinkle" aria-hidden="true" /> {SEASON_OFFER.headline}</p>
        <p className="title-2 mt-1"><span className="winter-accent font-semibold">{offer.percent}% off</span> {scope(offer)} with this coupon at checkout</p>
        {offer.endsAt && <p className="caption-4 winter-muted mt-1 flex items-center gap-1.5"><Timer size={14} aria-hidden="true" /> Ends in <SeasonCountdown endsAt={offer.endsAt} className="text-[inherit]" /></p>}
      </div>
      <div className="relative z-[1] grid min-w-0 gap-2 sm:w-auto sm:min-w-[300px] sm:max-w-[440px]">
        <SeasonCode code={offer.code} />
        {cta && (
          <Link to="/shop" className="winter-link button-sm inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2">
            {SEASON_OFFER.saleCta} <ArrowRight size={14} weight="bold" />
          </Link>
        )}
      </div>
    </section>
  );
}

/** Compact sale band for Home: the headline, the advertised savings, the coupon and one button. */
export function SeasonSale() {
  const { offer, christmas } = useSeasonOfferState();
  if (!offer) return null;
  if (christmas) return <section id="winter-sale" aria-labelledby="season-sale-title" className="container-page scroll-mt-32 py-4 lg:py-6"><ChristmasSalePanel offer={offer} titleId="season-sale-title" /></section>;
  return (
    <section id="winter-sale" aria-labelledby="season-sale-title" className="container-page scroll-mt-32 py-4 lg:py-6">
      <div className="winter-panel relative grid items-center gap-3 overflow-hidden rounded-2xl p-4 sm:p-5 lg:grid-cols-[minmax(0,1fr)_auto] lg:gap-6">
        <Snowfall />
        <div className="relative z-[1] min-w-0">
          <p className="caption-3 hidden items-center gap-1.5 uppercase tracking-wider winter-muted sm:inline-flex">
            <Snowflake size={14} weight="bold" className="winter-twinkle" aria-hidden="true" /> {SEASON_OFFER.edition}
          </p>
          <div className="mt-1 flex flex-wrap items-baseline gap-x-4 gap-y-1">
            <h2 id="season-sale-title" className="heading-6 uppercase tracking-tight sm:heading-5">{SEASON_OFFER.saleTitle}</h2>
            <p className="winter-percent winter-percent-sm font-mono tabular-nums" data-testid="season-sale-savings">{seasonSavingsLabel(offer.percent, null)}</p>
          </div>
          <p className="caption-2 winter-muted mt-1.5">
            Use this coupon at checkout on {scope(offer)}.
            {offer.endsAt && <span className="hidden whitespace-nowrap sm:inline"> Ends in <SeasonCountdown endsAt={offer.endsAt} className="text-[inherit]" />.</span>}
          </p>
        </div>
        <div className="relative z-[1] grid min-w-0 gap-2 sm:grid-cols-[minmax(0,1fr)_auto] lg:w-[540px]">
          <SeasonCode code={offer.code} />
          <Link to="/shop" className="btn-glow button-sm inline-flex items-center justify-center gap-2 rounded-xl px-5 py-3">
            <ShoppingBagOpen size={18} weight="bold" /> {SEASON_OFFER.saleCta}
          </Link>
        </div>
      </div>
    </section>
  );
}

/** Shared Christmas presentation; coupon eligibility remains in the existing cached query. */
function ChristmasSalePanel({ offer, cta = true, titleId, className = "" }: { offer: SeasonOffer; cta?: boolean; titleId?: string; className?: string }) {
  return (
    <section aria-label={CHRISTMAS_CREATIVE.label} className={`xmas-sale ${className}`}>
      <div className="xmas-sale-art" aria-hidden="true">
        <img src="/images/foxy/christmas-sale.webp" alt="" width={1600} height={800} loading="lazy" decoding="async" />
      </div>
      <div className="xmas-sale-copy" data-robot-avoid>
        <p className="caption-3 xmas-hero-label uppercase">{CHRISTMAS_CREATIVE.label}</p>
        <h2 id={titleId} className="heading-5 mt-2"><span className="xmas-gold" data-testid="season-sale-savings">{seasonSavingsLabel(offer.percent, null)}</span> {scope(offer)}</h2>
        <p className="body-6 xmas-hero-text mt-2">Use this coupon at checkout.</p>
        {offer.endsAt && <p className="caption-2 xmas-hero-text mt-2">Ends in <SeasonCountdown endsAt={offer.endsAt} /></p>}
        <SeasonCode code={offer.code} className="mt-4" />
        {cta && <Link to="/shop" className="xmas-btn xmas-btn-gold button-sm mt-3"><ShoppingBagOpen size={18} weight="bold" aria-hidden="true" />{SEASON_OFFER.saleCta}</Link>}
      </div>
    </section>
  );
}
