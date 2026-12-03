import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowRight, CaretLeft, CaretRight, Lightning, Pause, Play, ShieldCheck, Sparkle } from "@phosphor-icons/react/dist/ssr";
import { ProductLogo } from "@/components/site/product-logo";
import type { CatalogProduct } from "@/components/site/product-card";
import { useCurrency } from "@/components/site/currency-provider";
import { cleanProductText } from "@/lib/product-content";
import { bannerSlides, type BannerOfferLike } from "@/lib/product-banner";

const TONE_COUNT = 5;
const SLIDE_MS = 5000;

/** Flipkart-style rotating banner of real, in-stock products with their current price. */
export function ProductBanner({ products, offers = [], loading = false, label = "Products available now" }: { products: CatalogProduct[]; offers?: BannerOfferLike[]; loading?: boolean; label?: string }) {
  const slides = useMemo(() => bannerSlides(products, offers), [products, offers]);
  const { currency, priceParts } = useCurrency();
  const track = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [reduced, setReduced] = useState(false);
  const count = slides.length;
  const running = playing && !hovered && count > 1;

  // Decided after mount: the server cannot read the visitor's motion setting.
  useEffect(() => {
    const r = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setReduced(r);
    setPlaying(!r);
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
  // Manual navigation stops the automatic rotation.
  const manual = (i: number) => { setPlaying(false); go(i); };

  if (loading) return <div className="h-[240px] animate-pulse rounded-3xl border border-border bg-card sm:h-[300px]" aria-hidden="true" />;
  if (!count) return null;

  return (
    <section aria-roledescription="carousel" aria-label={label} onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)}>
      <div ref={track} onScroll={onScroll} onTouchStart={() => setPlaying(false)} className="no-scrollbar flex snap-x snap-mandatory overflow-x-auto rounded-3xl">
        {slides.map((slide, i) => {
          const product = slide.product;
          const name = cleanProductText(product.name);
          const parts = priceParts(product, currency);
          const active = i === index;
          return (
            <div
              key={slide.key}
              role="group"
              aria-roledescription="slide"
              aria-label={`${i + 1} of ${count}: ${name}`}
              data-active={active}
              className={`pb-slide pb-tone-${i % TONE_COUNT} grid min-h-[240px] w-full shrink-0 snap-center grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-3xl p-5 sm:min-h-[300px] sm:gap-8 sm:p-8 lg:px-12`}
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
                  <Lightning size={14} weight="fill" /> {slide.badge ?? "Available now"}
                </p>
                <h3 className="heading-6 mt-3 line-clamp-2 sm:heading-3">{slide.headline ?? name}</h3>
                <p className="body-6 pb-soft mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                  {slide.headline && <span className="truncate">{name}</span>}
                  {product.duration_label && <span>{product.duration_label}</span>}
                  <span className="inline-flex items-center gap-1"><ShieldCheck size={14} weight="fill" /> Checked by a person</span>
                </p>
                <p className="mt-3 flex flex-wrap items-baseline gap-x-2 gap-y-1">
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
                <div className="mt-4 flex flex-wrap gap-2 sm:mt-5">
                  <Link to="/shop" search={{ product: product.id, buy: true }} tabIndex={active ? 0 : -1} className="pb-buy button-sm inline-flex items-center gap-2 rounded-xl px-4 py-2.5 sm:px-5">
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
                <Sparkle className="pb-spark left-0 top-2" size={18} weight="fill" />
                <Sparkle className="pb-spark bottom-3 right-1 [animation-delay:900ms]" size={14} weight="fill" />
                <Sparkle className="pb-spark right-6 top-0 hidden [animation-delay:1600ms] sm:block" size={10} weight="fill" />
                <div className="pb-tile">
                  {product.image_url ? (
                    <img src={product.image_url} alt="" width={128} height={128} loading={i === 0 ? "eager" : "lazy"} decoding="async" className="size-14 rounded-2xl object-contain sm:size-28" />
                  ) : (
                    <span className="block sm:scale-125">
                      <ProductLogo name={name} logoUrl={product.logo_url} emoji={null} size="xl" />
                    </span>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
      {count > 1 && (
        <div className="mt-4 flex items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {slides.map((s, i) => (
              <button
                key={s.key}
                type="button"
                aria-label={`Show product ${i + 1}`}
                aria-current={i === index}
                onClick={() => manual(i)}
                className={`h-1.5 overflow-hidden rounded-full transition-all duration-300 ${i === index ? "w-10 bg-foreground/20" : "w-3 bg-foreground/25 hover:bg-foreground/40"}`}
              >
                {i === index && (running ? <span key={`${index}-${hovered}`} className="pb-progress" /> : <span className="block h-full rounded-full bg-primary" />)}
              </button>
            ))}
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <button type="button" onClick={() => setPlaying((p) => !p)} aria-label={playing ? "Pause banner" : "Play banner"} className="inline-flex size-9 items-center justify-center rounded-full border border-border bg-card transition hover:bg-muted">
              {playing ? <Pause size={14} weight="fill" /> : <Play size={14} weight="fill" />}
            </button>
            <button type="button" onClick={() => manual(index - 1)} aria-label="Previous product" className="inline-flex size-9 items-center justify-center rounded-full border border-border bg-card transition hover:bg-muted">
              <CaretLeft size={16} />
            </button>
            <button type="button" onClick={() => manual(index + 1)} aria-label="Next product" className="inline-flex size-9 items-center justify-center rounded-full border border-border bg-card transition hover:bg-muted">
              <CaretRight size={16} />
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
