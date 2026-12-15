import { useEffect, useState } from "react";
import { Link, useLocation } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowRight, Check, Copy, Gift, ShoppingBagOpen, Snowflake, Timer, TreeEvergreen } from "@phosphor-icons/react/dist/ssr";
import { SEASON_OFFER } from "@/config/season-offer";
import { BRAND } from "@/lib/brand";
import { countdownParts } from "@/lib/festive-offer";
import { publicSeasonOffer } from "@/lib/season-offer.functions";
import { seasonPosterPath, seasonTimeLeft, type SeasonOffer } from "@/lib/season-offer";
import { BrandIcon } from "@/components/site/brand-icon";
import { ProductLogo } from "@/components/site/product-logo";
import type { CatalogProduct } from "@/components/site/product-card";
import { useCurrency } from "@/components/site/currency-provider";
import { cleanProductText } from "@/lib/product-content";

const SEASON_KEY = ["season-offer"] as const;
const MAX_TIMEOUT = 2_147_483_647;

/**
 * The live seasonal offer, or null. Every seasonal element reads this one cached answer, so the
 * whole campaign appears and disappears together and the coupon is asked for once.
 */
export function useSeasonOffer(): SeasonOffer | null {
  const load = useServerFn(publicSeasonOffer);
  const pathname = useLocation({ select: (l) => l.pathname });
  const allowed = seasonPosterPath(pathname);
  const { data } = useQuery({ queryKey: SEASON_KEY, queryFn: () => load(), staleTime: 5 * 60_000, enabled: allowed });
  return allowed && data ? data : null;
}

const FLAKES = Array.from({ length: 34 }, (_, i) => i);

/** Falling snow. Decorative only: never takes clicks, thins out on phones, stops for reduced motion and hidden tabs. */
export function Snowfall({ className = "" }: { className?: string }) {
  return (
    <div aria-hidden="true" className={`winter-snow ${className}`}>
      {FLAKES.map((i) => (
        <span
          key={i}
          className="winter-flake"
          style={{
            left: `${(i * 37 + 11) % 100}%`,
            animationDelay: `${-((i * 1.37) % 11)}s`,
            animationDuration: `${8 + (i % 7) * 1.6}s`,
            ["--flake" as string]: `${2.5 + (i % 5) * 1.3}px`,
            ["--sway" as string]: `${(i % 2 ? 1 : -1) * (10 + (i % 5) * 7)}px`,
            ["--sway-time" as string]: `${3 + (i % 4) * 0.9}s`,
            ["--flake-opacity" as string]: `${0.45 + (i % 4) * 0.15}`,
          }}
        >
          <i />
        </span>
      ))}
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
export function SeasonCountdown({ endsAt, className = "" }: { endsAt: string | null; className?: string }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);
  const left = now === null ? null : seasonTimeLeft(endsAt, now);
  if (!endsAt || left === null) return null;
  const { days, hours, minutes, seconds } = countdownParts(left);
  return (
    <time dateTime={endsAt} className={`font-mono tabular-nums ${className}`}>
      {days > 0 && `${days}d `}{pad(hours)}h {pad(minutes)}m {pad(seconds)}s
    </time>
  );
}

/** Coupon code with a copy button. The code stays readable if copying is blocked. */
export function SeasonCode({ code, className = "" }: { code: string; className?: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(code); setCopied(true); window.setTimeout(() => setCopied(false), 2000); } catch { /* the code stays visible to type */ }
  };
  return (
    <div className={`winter-code grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-xl py-2 pl-4 pr-2 ${className}`}>
      <span className="title-2 min-w-0 truncate font-mono tracking-wider" data-testid="season-code">{code}</span>
      <button type="button" onClick={copy} className="button-sm winter-copy inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        {copied ? <Check size={16} weight="bold" /> : <Copy size={16} weight="bold" />} {copied ? "Copied" : "Copy coupon"}
      </button>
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
    <Link to="/shop" aria-label={`${SEASON_OFFER.headline}: ${offer.percent}% off ${scope(offer)} with code ${offer.code}. Open the shop`} className="winter-bar flex h-9 items-center justify-center gap-2 px-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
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
    </Link>
  );
}

/** Snowy ground with trees and gifts, drawn with light and icons only. */
export function SeasonScenery({ className = "" }: { className?: string }) {
  return (
    <div aria-hidden="true" className={`winter-scenery ${className}`}>
      <TreeEvergreen weight="fill" className="winter-tree winter-tree-a" />
      <TreeEvergreen weight="fill" className="winter-tree winter-tree-b" />
      <TreeEvergreen weight="fill" className="winter-tree winter-tree-c" />
      <Gift weight="fill" className="winter-gift winter-gift-a" />
      <Gift weight="fill" className="winter-gift winter-gift-b" />
      <span className="winter-hill winter-hill-back" />
      <span className="winter-hill winter-hill-front" />
    </div>
  );
}

/** Short strip for Shop, Latest offers and product pages. Renders nothing without a live offer. */
export function SeasonStrip({ cta = true, className = "" }: { cta?: boolean; className?: string }) {
  const offer = useSeasonOffer();
  if (!offer) return null;
  return (
    <section aria-label={SEASON_OFFER.headline} className={`winter-panel relative grid items-center gap-4 overflow-hidden rounded-2xl p-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:p-5 ${className}`}>
      <div className="relative z-[1] min-w-0">
        <p className="caption-3 inline-flex items-center gap-1.5 uppercase tracking-wider"><Snowflake size={14} weight="bold" className="winter-twinkle" aria-hidden="true" /> {SEASON_OFFER.headline}</p>
        <p className="title-2 mt-1"><span className="winter-accent font-semibold">{offer.percent}% off</span> {scope(offer)} with this coupon at checkout</p>
        {offer.endsAt && <p className="caption-4 winter-muted mt-1 flex items-center gap-1.5"><Timer size={14} aria-hidden="true" /> Ends in <SeasonCountdown endsAt={offer.endsAt} className="text-[inherit]" /></p>}
      </div>
      <div className="relative z-[1] grid min-w-0 gap-2 sm:w-[300px]">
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

/** Full width sale section for Home, with real products the coupon covers. */
export function SeasonSale({ products }: { products: CatalogProduct[] }) {
  const offer = useSeasonOffer();
  const { currency, priceParts } = useCurrency();
  if (!offer) return null;
  // Products are listed only when the coupon covers the whole store, so nothing is shown as discounted by mistake.
  const eligible = offer.allProducts ? [...products].filter((p) => p.purchasable).sort((a, b) => Number(b.featured) - Number(a.featured)).slice(0, 4) : [];
  return (
    <section id="winter-sale" aria-labelledby="season-sale-title" className="container-page scroll-mt-32 py-12 lg:py-16">
      <div className="winter-panel relative overflow-hidden rounded-3xl px-5 pb-24 pt-8 sm:px-10 sm:pb-28 sm:pt-12">
        <Snowfall />
        <SeasonScenery />
        <div className="relative z-[1] grid items-center gap-8 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
          <div className="min-w-0">
            <p className="caption-3 inline-flex items-center gap-2 uppercase tracking-wider">
              <BrandIcon size={28} /> {BRAND.name} · {SEASON_OFFER.edition}
            </p>
            <h2 id="season-sale-title" className="heading-4 mt-4 uppercase tracking-tight sm:heading-2">{SEASON_OFFER.saleTitle}</h2>
            <p className="body-3 winter-muted mt-3 max-w-[460px]">{SEASON_OFFER.saleText}</p>
            <p className="winter-percent mt-5 font-mono tabular-nums">{offer.percent}% off</p>
            <p className="caption-1 winter-muted mt-2">On {scope(offer)}, applied when you enter the coupon at checkout.</p>
            {offer.endsAt && (
              <p className="caption-1 mt-4 inline-flex items-center gap-2 rounded-lg px-3 py-2 winter-chip">
                <Timer size={16} aria-hidden="true" /> Ends in <SeasonCountdown endsAt={offer.endsAt} />
              </p>
            )}
          </div>
          <div className="grid min-w-0 gap-3">
            <SeasonCode code={offer.code} />
            <Link to="/shop" className="btn-glow button-md inline-flex items-center justify-center gap-2 rounded-xl px-6 py-3">
              <ShoppingBagOpen size={18} weight="bold" /> {SEASON_OFFER.saleCta}
            </Link>
            {eligible.length > 0 && (
              <ul className="mt-2 grid gap-2 sm:grid-cols-2" aria-label="Products in the sale">
                {eligible.map((p) => {
                  const name = cleanProductText(p.name);
                  const parts = priceParts(p, currency);
                  return (
                    <li key={p.id} className="min-w-0">
                      <Link to="/product/$productId" params={{ productId: p.id }} className="winter-product grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3 rounded-xl p-3">
                        <ProductLogo name={name} logoUrl={p.logo_url} emoji={null} size="sm" />
                        <span className="min-w-0">
                          <span className="title-4 block truncate">{name}</span>
                          <span className="caption-4 winter-muted block truncate">{parts ? parts.primary : "Price on request"}</span>
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
