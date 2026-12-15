import { useEffect, useState } from "react";
import { Link, useLocation } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Check, Copy, ShoppingBagOpen, Snowflake } from "@phosphor-icons/react/dist/ssr";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { BRAND } from "@/lib/brand";
import { publicSeasonOffer } from "@/lib/season-offer.functions";
import { seasonPosterPath } from "@/lib/season-offer";

const FLAKES = Array.from({ length: 26 }, (_, i) => i);

/** Falling snow. Decorative only: never blocks clicks and is hidden for visitors who prefer reduced motion. */
export function Snowfall({ className = "" }: { className?: string }) {
  return (
    <div aria-hidden="true" className={`winter-snow ${className}`}>
      {FLAKES.map((i) => (
        <span key={i} className="winter-flake" style={{ left: `${(i * 37 + 11) % 100}%`, animationDelay: `${-((i * 1.37) % 9)}s`, animationDuration: `${7 + (i % 6) * 1.4}s`, ["--flake" as string]: `${3 + (i % 4) * 1.5}px`, ["--drift" as string]: `${(i % 2 ? 1 : -1) * (12 + (i % 5) * 8)}px` }} />
      ))}
    </div>
  );
}

/** Santa hat drawn for this store; colours come from the winter tokens in styles.css. */
export function SantaHat({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 100" aria-hidden="true" className={className}>
      <path className="santa-hat-body" d="M18 74C22 40 46 14 78 16c14 1 26 10 32 24-10-6-20-7-28-3 10 10 16 22 18 37z" />
      <path className="santa-hat-shade" d="M82 37c10 10 16 22 18 37H70c6-12 9-24 12-37z" />
      <rect className="santa-hat-trim" x="8" y="68" width="100" height="22" rx="11" />
      <circle className="santa-hat-trim" cx="108" cy="42" r="11" />
    </svg>
  );
}

const seenKey = (code: string) => `foxy-season-poster:${code}`;

/**
 * Seasonal entry poster: opens once per browser session, as soon as the store loads, and must be
 * closed before the site can be used. It only exists while the configured coupon really works.
 */
export function SeasonOfferPoster() {
  const load = useServerFn(publicSeasonOffer);
  const { pathname } = useLocation();
  const allowed = seasonPosterPath(pathname);
  const offer = useQuery({ queryKey: ["season-offer"], queryFn: () => load(), staleTime: 5 * 60_000, enabled: allowed }).data ?? null;
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!offer || !allowed) return;
    let seen = false;
    try { seen = window.sessionStorage.getItem(seenKey(offer.code)) === "1"; } catch { /* private mode: show it */ }
    if (!seen) setOpen(true);
  }, [offer, allowed]);

  if (!offer || !allowed) return null;

  const close = () => {
    setOpen(false);
    try { window.sessionStorage.setItem(seenKey(offer.code), "1"); } catch { /* nothing to remember */ }
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(offer.code); setCopied(true); window.setTimeout(() => setCopied(false), 2000); } catch { /* the code stays visible to type */ }
  };
  const until = offer.endsAt ? new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" }).format(new Date(offer.endsAt)) : null;

  return (
    <>
      <Snowfall className="winter-snow-site" />
      <Dialog open={open} onOpenChange={(next) => { if (!next) close(); }}>
        <DialogContent className="winter-poster max-w-[400px] gap-0 overflow-hidden p-0 sm:p-0" overlayClassName="winter-poster-overlay">
          <Snowfall />
          <div className="relative flex flex-col items-center px-6 pb-6 pt-10 text-center">
            <div className="relative">
              <img src={BRAND.mark} alt={BRAND.name} width={96} height={96} className="size-24 rounded-3xl object-cover" />
              <SantaHat className="winter-hat absolute -left-5 -top-9 w-20" />
            </div>
            <p className="caption-3 mt-6 inline-flex items-center gap-1.5 uppercase tracking-wider">
              <Snowflake size={14} weight="bold" aria-hidden="true" /> {BRAND.name}
            </p>
            <DialogTitle className="heading-4 mt-2">{offer.name}</DialogTitle>
            <p className="winter-percent mt-3 font-mono tabular-nums">{offer.percent}% off</p>
            <DialogDescription className="body-6 winter-muted mt-2 max-w-[300px]">
              {offer.allProducts ? "On every product in the store." : "On selected products in the store."} Enter this coupon at checkout.
            </DialogDescription>
            <div className="winter-code mt-5 flex w-full items-center justify-between gap-3 rounded-xl py-2 pl-4 pr-2">
              <span className="title-2 min-w-0 truncate font-mono tracking-wider" data-testid="season-code">{offer.code}</span>
              <button type="button" onClick={copy} className="button-sm winter-copy inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-2">
                {copied ? <Check size={16} weight="bold" /> : <Copy size={16} weight="bold" />} {copied ? "Copied" : "Copy code"}
              </button>
            </div>
            {until && <p className="caption-2 winter-muted mt-3">Valid until {until}</p>}
            <div className="mt-6 grid w-full gap-2">
              <Link to="/shop" onClick={close} className="btn-glow button-md inline-flex items-center justify-center gap-2 rounded-xl px-6 py-3">
                <ShoppingBagOpen size={18} weight="bold" /> Shop the offer
              </Link>
              <button type="button" onClick={close} className="button-sm winter-muted rounded-xl px-4 py-2 underline-offset-4 hover:underline">
                Continue to the store
              </button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
