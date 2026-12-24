import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowRight, Lightning, ShieldCheck, Snowflake, Sparkle, Tag } from "@phosphor-icons/react/dist/ssr";
import { ProductStage } from "@/components/site/product-stage";
import type { ProductCardData } from "@/lib/storefront.functions";
import { useCurrency } from "@/components/site/currency-provider";
import { cleanProductText } from "@/lib/product-content";
import { bannerSlides, type BannerOfferLike } from "@/lib/product-banner";
import { SEASON_OFFER } from "@/config/season-offer";
import { seasonBannerBadge } from "@/lib/season-offer";
import { useSeasonOffer } from "@/components/site/season";

const TONE_COUNT = 5;
const SLIDE_MS = 5000;

/** Flipkart-style rotating banner of real, in-stock products with their current price. */
export function ProductBanner({ products, offers = [], loading = false, label = "Products available now" }: { products: ProductCardData[]; offers?: BannerOfferLike[]; loading?: boolean; label?: string }) {
  const slides = useMemo(() => bannerSlides(products, offers), [products, offers]);
  const { currency, priceParts } = useCurrency();
  const season = useSeasonOffer();
  const Spark = season ? Snowflake : Sparkle;
  const track = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const [mounted, setMounted] = useState(false);
  const [reduced, setReduced] = useState(false);
  const count = slides.length;
  // Owner rule: the banner slides all the time, with no pause control and no pause on hover or touch.
  const running = mounted && count > 1;

  // Decided after mount: the server cannot read the visitor's motion setting.
  useEffect(() => {
    const r = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setReduced(r);
    setMounted(true);
  }, []);

  const go = (i: number) => {
    const el = track.current;
    if (!el || !count) return;
    const next = (i + count) % count;
    el.scrollTo({ left: next * el.clientWidth, behavior: reduced ? "auto" : "smooth" });
  };

  // One timer per visible slide, so the progress bar and the change always line up.
  useEffect(() => {
    if (!running) return;
    const id = window.setTimeout(() => go(index + 1), SLIDE_MS);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running, index, count, reduced]);

  const onScroll = () => {
    const el = track.current;
    if (!el || !el.clientWidth) return;
    setIndex(Math.round(el.scrollLeft / el.clientWidth));
  };

  if (loading) return <div className="h-[240px] animate-pulse rounded-3xl border border-border bg-card sm:h-[300px]" aria-hidden="true" />;
  if (!count) return null;

  return (
    <section aria-roledescription="carousel" aria-label={label} className="relative">
      <div ref={track} onScroll={onScroll} className="no-scrollbar flex snap-x snap-mandatory overflow-x-auto rounded-3xl">
        {slides.map((slide, i) => {
          const product = slide.product;
          const name = cleanProductText(product.name);
          const parts = priceParts(product, currency);
          const active = i === index;
          const seasonBadge = slide.badge ? null : seasonBannerBadge(season, i, SEASON_OFFER.bannerBadges);
          return (
            <div
              key={slide.key}
              role="group"
              aria-roledescription="slide"
              aria-label={`${i + 1} of ${count}: ${name}`}
              data-active={active}
              className={`pb-slide pb-tone-${i % TONE_COUNT} ${season ? "pb-season" : ""} grid min-h-[240px] w-full shrink-0 snap-center grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-3xl p-5 sm:min-h-[300px] sm:gap-8 sm:p-8 lg:px-12`}
            >
              {/* Decorative graphics */}
              <div className="pb-dots" aria-hidden="true" />
              <div className="pb-orb pb-orb-a" aria-hidden="true" />
              <div className="pb-orb pb-orb-b" aria-hidden="true" />
              <svg className="pb-wave" viewBox="0 0 1200 160" preserveAspectRatio="none" aria-hidden="true">
                <path d="M0 90 C 200 30, 380 150, 600 90 S 1000 30, 1200 90 V160 H0Z" fill="currentColor" opacity="0.5" />
                <path d="M0 120 C 240 70, 420 170, 640 115 S 1020 70, 1200 120 V160 H0Z" fill="currentColor" />
              </svg>
              <div className="pb-shine" aria-hidden="true" />

              <div className="pb-copy relative z-[2] min-w-0">
                <p className="caption-3 pb-chip w-fit">
                  {seasonBadge ? <Snowflake size={14} weight="bold" /> : <Lightning size={14} weight="fill" />} {slide.badge ?? seasonBadge ?? "Available now"}
                </p>
                <h3 className="heading-6 mt-3 line-clamp-2 sm:heading-3">{slide.headline ?? name}</h3>
                <p className="body-6 pb-soft mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                  {slide.headline && <span className="truncate">{name}</span>}
                  {product.duration_label && <span>{product.duration_label}</span>}
                  <span className="inline-flex items-center gap-1"><ShieldCheck size={14} weight="fill" /> Checked by a person</span>
                </p>
                <p data-robot-avoid="" className="mt-3 flex flex-wrap items-baseline gap-x-2 gap-y-1">
                  {parts ? (
                    <>
                      <span className="caption-3 pb-soft uppercase tracking-wider">Now at</span>
                      <span className="pb-price heading-4 font-bold tabular-nums sm:heading-2">{parts.primary}</span>
                      {parts.secondary && <span className="caption-4 pb-soft">{parts.secondary}</span>}
                    </>
                  ) : (
                    <span className="caption-3 pb-soft">Price on request</span>
                  )}
                </p>
                {seasonBadge && season && (
                  <p className="caption-3 pb-soft mt-2">
                    <Tag size={14} weight="fill" className="mr-1 inline align-[-2px]" />Extra {season.percent}% off at checkout with code <span className="whitespace-nowrap font-mono tracking-wider text-[var(--pb-ink)]">{season.code}</span>
                  </p>
                )}
                <div data-robot-avoid="" className="mt-4 flex flex-wrap gap-2 sm:mt-5">
                  <Link data-robot-avoid="" to="/shop" search={{ product: product.id, buy: true }} tabIndex={active ? 0 : -1} className="pb-buy button-sm inline-flex items-center gap-2 rounded-xl px-4 py-2.5 sm:px-5">
                    Buy now <ArrowRight size={14} weight="bold" />
                  </Link>
                  <Link to="/product/$productId" params={{ productId: product.id }} tabIndex={active ? 0 : -1} className="pb-ghost button-sm hidden items-center rounded-xl px-4 py-2.5 sm:inline-flex">
                    Details
                  </Link>
                </div>
              </div>

              <div className="pb-stage relative z-[2] size-28 sm:size-56 lg:size-64" aria-hidden="true">
                <div className="pb-halo" />
                <div className="pb-ring" />
                <div className="pb-ring pb-ring-inner" />
                <Spark className="pb-spark left-0 top-2" size={18} weight="fill" />
                <Spark className="pb-spark bottom-3 right-1 [animation-delay:900ms]" size={14} weight="fill" />
                <Spark className="pb-spark right-6 top-0 hidden [animation-delay:1600ms] sm:block" size={10} weight="fill" />
                <div className="pb-tile">
                  <BannerMedia key={product.id} product={product} eager={i === 0} />
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function BannerMedia({ product, eager }: { product: ProductCardData; eager: boolean }) {
  const [failed, setFailed] = useState<string | null>(null);
  if (product.image_url && failed !== product.image_url) return <img src={product.image_url} alt="" width={128} height={128} loading={eager ? "eager" : "lazy"} decoding="async" onError={() => setFailed(product.image_url)} className="size-14 rounded-2xl object-contain sm:size-28" />;
  return <div className="pb-fallback-media"><ProductStage name={cleanProductText(product.name)} logo={product.logo_url} eager={eager} /></div>;
}
