import { useEffect, useState } from "react";
import { Link, useLocation } from "@tanstack/react-router";
import { ShoppingBagOpen, Snowflake } from "@phosphor-icons/react/dist/ssr";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { SEASON_OFFER } from "@/config/season-offer";
import { BRAND } from "@/lib/brand";
import { BrandIcon } from "@/components/site/brand-icon";
import { SeasonAmbience, SeasonCode, SeasonCountdown, Snowfall, useSeasonOffer } from "@/components/site/season";
import popupArt from "@/assets/christmas-popup.webp.asset.json";

const seenKey = (code: string) => `foxy-season-poster:${code}`;

/**
 * Seasonal entry poster: opens once per browser session on whichever page the visitor enters and must be
 * closed before the site can be used. It waits while an order is being placed so it never covers checkout.
 */
export function SeasonOfferPoster() {
  const home = useLocation({ select: location => !(location.pathname === "/shop" && /[?&]buy=/.test(location.searchStr)) && !location.pathname.startsWith("/admin") });
  const offer = useSeasonOffer();
  const [open, setOpen] = useState(false);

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
  const until = offer.endsAt ? new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" }).format(new Date(Date.parse(offer.endsAt) - 1)) : null;

  return (
    <>
      <SeasonAmbience />
      <Dialog open={open} onOpenChange={(next) => { if (!next) close(); }}>
        <DialogContent className="winter-poster winter-entry gap-0 overflow-hidden p-0 sm:p-0" overlayClassName="winter-poster-overlay">
          <Snowfall />
          <div className="winter-entry-brand relative z-[1] flex shrink-0 items-center gap-2 px-5 py-3">
            <BrandIcon size={28} alt={BRAND.name} />
            <span className="caption-2 font-semibold">{BRAND.name}</span>
          </div>
          <div className="winter-popup-content relative z-[1] min-h-0 overflow-y-auto">
            <div className="winter-entry-art">
              <img src={popupArt.url} alt="Christmas snow globe and festive gifts" width={720} height={480} fetchPriority="high" decoding="async" />
            </div>
            <div className="winter-entry-copy px-5 pb-2 pt-4 text-center sm:px-6">
            <p className="winter-entry-eyebrow caption-3 inline-flex items-center gap-1.5 uppercase tracking-wider">
              <Snowflake size={14} weight="bold" aria-hidden="true" /> {SEASON_OFFER.edition}
            </p>
            <DialogTitle className="title-2 mt-2">Winter offer now available</DialogTitle>
            <p className="winter-entry-saving mt-2 tabular-nums">{offer.percent}% <span>off</span></p>
            <DialogDescription className="body-6 winter-muted mx-auto mt-2 max-w-[300px]">
              {offer.allProducts ? "On every product in the store." : "On selected products in the store."} Enter this coupon at checkout.
            </DialogDescription>
            <SeasonCode code={offer.code} className="mt-4 w-full text-left" />
            {until && (
              <p className="caption-2 winter-muted mt-3">
                <SeasonCountdown endsAt={offer.endsAt} className="caption-4 mt-1 block before:content-['Ends_in_']" />
              </p>
            )}
            </div>
          </div>
            <div className="winter-entry-actions relative z-[1] grid w-full shrink-0 gap-1 px-5 pb-3 pt-3 sm:px-6">
              {until && <p className="caption-3 winter-muted pb-2 text-center">Valid until {until}</p>}
              <Link to="/shop" onClick={close} className="winter-entry-cta button-md inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-6 py-3">
                <ShoppingBagOpen size={18} weight="bold" /> {SEASON_OFFER.dealsCta}
              </Link>
              <button type="button" onClick={close} className="button-sm winter-muted min-h-11 rounded-xl px-4 py-2 underline-offset-4 hover:underline">
                Continue shopping
              </button>
            </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
