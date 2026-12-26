import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "@tanstack/react-router";
import { CHRISTMAS_CREATIVE, SEASON_OFFER } from "@/config/season-offer";
import { rememberSeasonCoupon } from "@/lib/season-coupon-memory";
import { Check, ShoppingBagOpen, Snowflake } from "@phosphor-icons/react/dist/ssr";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { BRAND } from "@/lib/brand";
import { BrandIcon } from "@/components/site/brand-icon";
import { SeasonAmbience, SeasonCode, SeasonCountdown, SeasonScenery, Snowfall, useSeasonOfferState } from "@/components/site/season";
import popupArt from "@/assets/winter-tools-scene.webp.asset.json";

const seenKey = (code: string) => `foxy-season-poster:${code}`;

/**
 * Seasonal entry poster: opens once per browser session on whichever page the visitor enters and must be
 * closed before the site can be used. It waits while an order is being placed so it never covers checkout.
 */
export function SeasonOfferPoster() {
  const home = useLocation({ select: location => !(location.pathname === "/shop" && /[?&]buy=/.test(location.searchStr)) && !location.pathname.startsWith("/admin") });
  const { offer, christmas } = useSeasonOfferState();
  const [open, setOpen] = useState(false);
  const [copy, setCopy] = useState<"idle" | "copied" | "failed">("idle");
  const navigate = useNavigate();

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
  // Wording and picture follow the artwork period; outside it the campaign's own winter wording shows.
  const edition = christmas ? CHRISTMAS_CREATIVE.edition : SEASON_OFFER.edition;
  const title = christmas ? CHRISTMAS_CREATIVE.label : SEASON_OFFER.popupTitle;
  const eyebrow = christmas ? CHRISTMAS_CREATIVE.popupEyebrow : SEASON_OFFER.popupEyebrow;
  // Copy, confirm, then open the shop. Success is reported only when the copy really happened; a blocked copy keeps the code on screen instead.
  const copyAndShop = () => {
    rememberSeasonCoupon(offer.code);
    void (async () => {
      try {
        await navigator.clipboard.writeText(offer.code);
        setCopy("copied");
        // Leave the confirmation readable for a moment, then open the shop.
        window.setTimeout(() => { close(); void navigate({ to: "/shop" }); }, 1100);
      } catch { setCopy("failed"); }
    })();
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
            <span className="winter-entry-brand-name">{BRAND.name.toUpperCase()} <span>· {edition.toUpperCase()}</span></span>
          </div>
          <div className="winter-popup-content relative z-[1] min-h-0 overflow-y-auto">
            {christmas ? (
              <div className="winter-entry-art">
                <img src={popupArt.url} alt="Laptops, premium headphones and a white fox in a Christmas snow globe" width={768} height={326} fetchPriority="high" decoding="async" />
              </div>
            ) : (
              <div className="winter-entry-art winter-entry-scene" data-testid="winter-entry-scene" aria-hidden="true">
                <Snowflake size={56} weight="thin" className="winter-entry-scene-flake" />
                <SeasonScenery />
              </div>
            )}
            <div className="winter-entry-copy px-5 pb-2 pt-4 text-center sm:px-6">
            <p className="winter-entry-eyebrow caption-3 inline-flex items-center gap-1.5 uppercase tracking-wider">
              <Snowflake size={14} weight="bold" aria-hidden="true" /> {eyebrow}
            </p>
            <DialogTitle className="winter-entry-title">{title}</DialogTitle>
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
              {copy === "failed" ? (
                <>
                  <p role="alert" className="winter-entry-copy-failed">Copying is blocked on this device. Press and hold the code above to select and copy it, then enter it at checkout.</p>
                  <Link to="/shop" onClick={close} className="winter-entry-cta button-md inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-6 py-3">
                    <ShoppingBagOpen size={18} weight="bold" /> Shop Now
                  </Link>
                </>
              ) : (
                <>
                  <p role="status" className="winter-entry-copy-done">{copy === "copied" ? `Coupon ${offer.code} copied. Enter it at checkout to get your discount. Opening the shop…` : ""}</p>
                  <Link to="/shop" onClick={(event) => { event.preventDefault(); if (copy === "idle") copyAndShop(); }} className="winter-entry-cta button-md inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-6 py-3">
                    {copy === "copied" ? <Check size={18} weight="bold" /> : <ShoppingBagOpen size={18} weight="bold" />} {copy === "copied" ? "Coupon Copied" : "Copy Coupon & Shop Now"}
                  </Link>
                </>
              )}
              <button type="button" onClick={close} className="button-sm winter-muted min-h-11 rounded-xl px-4 py-2 underline-offset-4 hover:underline">
                Continue Shopping
              </button>
            </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
