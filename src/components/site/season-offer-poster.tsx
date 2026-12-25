import { useEffect, useState } from "react";
import { Link, useLocation } from "@tanstack/react-router";
import { ShoppingBagOpen, Snowflake } from "@phosphor-icons/react/dist/ssr";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { BRAND } from "@/lib/brand";
import { BrandIcon } from "@/components/site/brand-icon";
import { SeasonAmbience, SeasonCode, SeasonCountdown, Snowfall, useSeasonOffer } from "@/components/site/season";
import popupArt from "@/assets/winter-tools-scene.webp.asset.json";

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
          {open && <Snowfall />}
          <div className="winter-entry-brand relative z-[1] flex shrink-0 items-center gap-2 px-5 py-3">
            <BrandIcon size={28} alt={BRAND.name} />
            <span className="winter-entry-brand-name">{BRAND.name.toUpperCase()} <span>· CHRISTMAS EDITION</span></span>
          </div>
          <div className="winter-popup-content relative z-[1] min-h-0 overflow-y-auto">
            <div className="winter-entry-art">
              <img src={popupArt.url} alt="Laptops, premium headphones and a white fox in a Christmas snow globe" width={768} height={326} fetchPriority="high" decoding="async" />
            </div>
            <div className="winter-entry-copy px-5 pb-2 pt-4 text-center sm:px-6">
            <p className="winter-entry-eyebrow caption-3 inline-flex items-center gap-1.5 uppercase tracking-wider">
              <Snowflake size={14} weight="bold" aria-hidden="true" /> A little Christmas magic
            </p>
            <DialogTitle className="winter-entry-title">Christmas Sale</DialogTitle>
            <p className="winter-entry-saving tabular-nums">{offer.percent}% <span>OFF</span></p>
            <DialogDescription className="body-6 winter-muted mx-auto mt-2 max-w-[300px]">
              Enjoy exclusive savings on {offer.allProducts ? "every digital product" : "selected digital products"}.
            </DialogDescription>
            <p className="winter-entry-categories">AI Tools <span>•</span> Premium Software <span>•</span> OTT <span>•</span> Music</p>
            <div className="winter-entry-coupon"><p>Coupon Code</p><SeasonCode code={offer.code} premium className="w-full text-left" /></div>
            {until && (
              <div className="winter-entry-expiry"><p>Valid until {until}</p><SeasonCountdown endsAt={offer.endsAt} blocks /></div>
            )}
            </div>
          </div>
            <div className="winter-entry-actions relative z-[1] grid w-full shrink-0 gap-1 px-5 pb-3 pt-3 sm:px-6">
              <Link to="/shop" onClick={close} className="winter-entry-cta button-md inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-6 py-3">
                <ShoppingBagOpen size={18} weight="bold" /> Claim {offer.percent}% OFF Now
              </Link>
              <button type="button" onClick={close} className="button-sm winter-muted min-h-11 rounded-xl px-4 py-2 underline-offset-4 hover:underline">
                Continue Shopping
              </button>
            </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
