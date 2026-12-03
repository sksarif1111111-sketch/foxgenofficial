import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowRight, CaretLeft, CaretRight, Lightning, Pause, Play } from "@phosphor-icons/react/dist/ssr";
import { ProductLogo } from "@/components/site/product-logo";
import type { CatalogProduct } from "@/components/site/product-card";
import { useCurrency } from "@/components/site/currency-provider";
import { cleanProductText } from "@/lib/product-content";
import { bannerSlides, type BannerOfferLike } from "@/lib/product-banner";

const TONES = ["banner-tone-blue", "banner-tone-violet", "banner-tone-magenta"] as const;

/** Flipkart-style rotating banner of real, in-stock products with their current price. */
export function ProductBanner({ products, offers = [], loading = false, label = "Products available now" }: { products: CatalogProduct[]; offers?: BannerOfferLike[]; loading?: boolean; label?: string }) {
  const slides = useMemo(() => bannerSlides(products, offers), [products, offers]);
  const { currency, priceParts } = useCurrency();
  const track = useRef<HTMLDivElement>(null);
  const indexRef = useRef(0);
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [reduced, setReduced] = useState(false);
  const count = slides.length;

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

  useEffect(() => {
    if (!playing || hovered || count < 2) return;
    const id = window.setInterval(() => go(indexRef.current + 1), 5000);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, hovered, count, reduced]);

  const onScroll = () => {
    const el = track.current;
    if (!el || !el.clientWidth) return;
    const i = Math.round(el.scrollLeft / el.clientWidth);
    indexRef.current = i;
    setIndex(i);
  };
  // Manual navigation stops the automatic rotation.
  const manual = (i: number) => { setPlaying(false); go(i); };

  if (loading) return <div className="h-[220px] animate-pulse rounded-2xl border border-border bg-card sm:h-[280px]" aria-hidden="true" />;
  if (!count) return null;

  return (
    <section aria-roledescription="carousel" aria-label={label} onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)}>
      <div ref={track} onScroll={onScroll} onTouchStart={() => setPlaying(false)} className="no-scrollbar flex snap-x snap-mandatory overflow-x-auto rounded-2xl">
        {slides.map((slide, i) => {
          const product = slide.product;
          const name = cleanProductText(product.name);
          const parts = priceParts(product, currency);
          return (
            <div
              key={slide.key}
              role="group"
              aria-roledescription="slide"
              aria-label={`${i + 1} of ${count}: ${name}`}
              className={`${TONES[i % TONES.length]} relative grid min-h-[220px] w-full shrink-0 snap-center grid-cols-[minmax(0,1fr)_auto] items-center gap-4 overflow-hidden rounded-2xl border border-border p-5 sm:min-h-[280px] sm:gap-8 sm:p-8 lg:px-12`}
            >
              <div className="relative min-w-0">
                <p className="caption-3 inline-flex items-center gap-1.5 text-primary">
                  <Lightning size={14} weight="fill" /> {slide.badge ?? "Available now"}
                </p>
                <h3 className="heading-6 mt-2 line-clamp-2 sm:heading-4">{slide.headline ?? name}</h3>
                {slide.headline && <p className="body-6 mt-1 truncate text-muted-foreground">{name}</p>}
                {product.duration_label && <p className="caption-4 mt-1 text-muted-foreground">{product.duration_label}</p>}
                <p className="mt-3 flex flex-wrap items-baseline gap-x-2 gap-y-1">
                  {parts ? (
                    <>
                      <span className="caption-3 text-muted-foreground">Now at</span>
                      <span className="heading-5 font-bold tabular-nums sm:heading-3">{parts.primary}</span>
                      {parts.secondary && <span className="caption-4 text-muted-foreground">{parts.secondary}</span>}
                    </>
                  ) : (
                    <span className="caption-3 text-muted-foreground">Price on request</span>
                  )}
                </p>
                <div className="mt-4 flex flex-wrap gap-2">
                  <Link to="/shop" search={{ product: product.id, buy: true }} tabIndex={i === index ? 0 : -1} className="btn-glow button-sm inline-flex items-center gap-2 rounded-lg px-4 py-2">
                    Buy now <ArrowRight size={14} />
                  </Link>
                  <Link to="/product/$productId" params={{ productId: product.id }} tabIndex={i === index ? 0 : -1} className="button-sm hidden items-center rounded-lg border border-border bg-background/60 px-4 py-2 transition duration-300 hover:bg-muted sm:inline-flex">
                    Details
                  </Link>
                </div>
              </div>
              <div className="relative flex size-24 items-center justify-center sm:size-44 lg:size-52">
                <div className="bg-brand-gradient absolute inset-2 rounded-full opacity-30 blur-2xl" aria-hidden="true" />
                {product.image_url ? (
                  <img src={product.image_url} alt="" width={208} height={208} loading={i === 0 ? "eager" : "lazy"} decoding="async" className="relative size-full rounded-2xl object-contain" />
                ) : (
                  <span className="relative sm:scale-150">
                    <ProductLogo name={name} logoUrl={product.logo_url} emoji={null} size="xl" />
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
      {count > 1 && (
        <div className="mt-3 flex items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {slides.map((s, i) => (
              <button
                key={s.key}
                type="button"
                aria-label={`Show product ${i + 1}`}
                aria-current={i === index}
                onClick={() => manual(i)}
                className={`h-1.5 rounded-full transition-all duration-300 ${i === index ? "w-8 bg-primary" : "w-3 bg-foreground/25 hover:bg-foreground/40"}`}
              />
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
