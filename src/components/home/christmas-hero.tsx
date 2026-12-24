import { useId, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowRight, CaretDown, Ticket } from "@phosphor-icons/react/dist/ssr";
import { CHRISTMAS_CREATIVE } from "@/config/season-offer";
import type { SeasonOffer } from "@/lib/season-offer";

/**
 * Christmas hero panel: the live coupon's real discount and code on the left, the snow globe picture on
 * the right (below the text on phones and tablets). The picture is decoration only, so every word stays
 * readable if it fails to load. The interactive tool scene opens underneath on request, mounted once.
 */
export function ChristmasHero({ offer, scene }: { offer: SeasonOffer; scene: () => ReactNode }) {
  const [open, setOpen] = useState(false);
  const sceneId = useId();
  return (
    <div className="container-page relative">
      <div className="xmas-hero">
        <div className="xmas-hero-copy animate-fade-up">
          <p className="xmas-hero-label caption-3 uppercase">{CHRISTMAS_CREATIVE.label}</p>
          <h1 id="hero-title" className="xmas-hero-title mt-3">
            <span className="xmas-gold block">{offer.percent}% off</span>
            {offer.allProducts ? "every digital product" : "selected products"}
          </h1>
          <p className="xmas-hero-text mt-4">
            Use <span className="font-mono font-semibold tracking-wide" data-testid="christmas-hero-code">{offer.code}</span> at checkout.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link to="/" hash="winter-sale" className="xmas-btn xmas-btn-gold button-md max-[380px]:w-full">
              <Ticket size={18} weight="bold" aria-hidden="true" /> Get the code
            </Link>
            <Link to="/shop" className="xmas-btn xmas-btn-ghost button-md max-[380px]:w-full">
              Shop all products <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </div>
        </div>
        <div className="xmas-hero-media" aria-hidden="true">
          <img src="/images/foxy/christmas-hero.webp" alt="" width={1600} height={639} fetchPriority="high" decoding="async" draggable={false} />
        </div>
      </div>

      <div className="mt-4 flex justify-center">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={sceneId}
          onClick={() => setOpen((v) => !v)}
          className="button-sm inline-flex min-h-11 items-center gap-2 rounded-full border border-border bg-card/85 px-4 py-2 text-foreground shadow-soft transition duration-300 ease-weighted hover:bg-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          Explore tools <CaretDown size={14} weight="bold" aria-hidden="true" className={`transition-transform duration-300 ${open ? "rotate-180" : ""}`} />
        </button>
      </div>
      <div id={sceneId} hidden={!open} className="mx-auto mt-2 w-full max-w-[640px]">
        {open && scene()}
      </div>
    </div>
  );
}
