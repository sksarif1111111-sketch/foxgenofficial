import { useEffect, useState } from "react";
import { Link, useLocation } from "@tanstack/react-router";
import { ShoppingBagOpen, Snowflake } from "@phosphor-icons/react/dist/ssr";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { SEASON_OFFER } from "@/config/season-offer";
import { BRAND } from "@/lib/brand";
import { BrandIcon } from "@/components/site/brand-icon";
import { SeasonAmbience, SeasonCode, SeasonCountdown, SeasonScenery, Snowfall, useSeasonOffer } from "@/components/site/season";
import { armOpeningJingle } from "@/lib/foxy-sound";
import { seasonPosterPath } from "@/lib/season-offer";

const seenKey = (code: string) => `foxy-season-poster:${code}`;

/**
 * Seasonal entry poster: opens once per browser session on whichever page the visitor enters and must be
 * closed before the site can be used. It waits while an order is being placed so it never covers checkout.
 */
export function SeasonOfferPoster() {
  const pathname = useLocation({ select: (location) => location.pathname });
  const home = useLocation({ select: location => !(location.pathname === "/shop" && /[?&]buy=/.test(location.searchStr)) && !location.pathname.startsWith("/admin") });
  const offer = useSeasonOffer();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!seasonPosterPath(pathname)) return;
    return armOpeningJingle();
  }, [pathname]);

  useEffect(() => {
    if (!home || !offer) return setOpen(false);
    let seen = false;
    try { seen = window.sessionStorage.getItem(seenKey(offer.code)) === "1"; } catch { /* private mode: show it */ }
    if (!seen) setOpen(true);
  }, [home, offer]);

  if (!home || !offer) return <SeasonAmbience />;

  const close = () => {
    setOpen(false);
    try { window.sessionStorage.setItem(seenKey(offer.code), "1"); } catch { /* nothing to remember */ }
  };
  const until = offer.endsAt ? new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" }).format(new Date(offer.endsAt)) : null;

  return (
    <>
      <SeasonAmbience />
      <Dialog open={open} onOpenChange={(next) => { if (!next) close(); }}>
        <DialogContent className="winter-poster max-h-[calc(100dvh-1.5rem)] w-[calc(100vw-1.5rem)] max-w-[400px] gap-0 overflow-hidden p-0 sm:p-0" overlayClassName="winter-poster-overlay">
          <Snowfall />
          <SeasonScenery className="winter-scenery-small" />
          {/* The decoration is clipped by the poster itself; only on a very short screen does the content scroll, without a visible bar. */}
          <div className="relative z-[1] flex max-h-[calc(100dvh-1.5rem)] flex-col items-center overflow-y-auto px-5 pb-14 pt-8 text-center [scrollbar-width:none] sm:px-6">
            <BrandIcon size={96} alt={BRAND.name} priority />
            <p className="caption-3 mt-4 inline-flex items-center gap-1.5 uppercase tracking-wider">
              <Snowflake size={14} weight="bold" className="winter-twinkle" aria-hidden="true" /> {BRAND.name} · {SEASON_OFFER.edition}
            </p>
            <DialogTitle className="caption-1 winter-muted mt-2 uppercase tracking-[0.18em]">{SEASON_OFFER.headline}</DialogTitle>
            <p className="winter-lockup winter-lockup-sm mt-1">
              {SEASON_OFFER.tagline.split(". ").map((part, i, all) => (
                <span key={part} className={i === 0 ? "winter-lockup-cold" : "winter-lockup-hot"}>{part}{i < all.length - 1 ? ". " : ""}</span>
              ))}
            </p>
            <p className="winter-percent mt-4 font-mono tabular-nums">{offer.percent}% off</p>
            <DialogDescription className="body-6 winter-muted mt-2 max-w-[300px]">
              {offer.allProducts ? "On every product in the store." : "On selected products in the store."} Enter this coupon at checkout.
            </DialogDescription>
            <SeasonCode code={offer.code} className="mt-5 w-full text-left" />
            {until && (
              <p className="caption-2 winter-muted mt-3">
                Valid until {until}
                <SeasonCountdown endsAt={offer.endsAt} className="caption-4 mt-1 block before:content-['Ends_in_']" />
              </p>
            )}
            <div className="mt-5 grid w-full gap-2">
              <Link to="/shop" onClick={close} className="btn-glow button-md inline-flex items-center justify-center gap-2 rounded-xl px-6 py-3">
                <ShoppingBagOpen size={18} weight="bold" /> {SEASON_OFFER.dealsCta}
              </Link>
              <button type="button" onClick={close} className="button-sm winter-muted rounded-xl px-4 py-2 underline-offset-4 hover:underline">
                Continue shopping
              </button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
