import { useEffect, useRef } from "react";
import { Link } from "@tanstack/react-router";
import { showcaseName, showcaseRows, type AnimationProduct } from "@/lib/animation-catalogue";
import { AnimationLogo } from "./animation-logo";

/** Keeps the first product per short name so a row never repeats the same label. */
function uniqueByName(items: AnimationProduct[]) {
  const seen = new Set<string>();
  return items.filter(p => { const k = showcaseName(p.name).toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; });
}

/** Every row is its own colour series (gold, violet, cyan, emerald) on the dark stage. */
const SERIES = ["gold", "violet", "cyan", "emerald"] as const;

function ShowcaseTile({ product, tone, copy = false }: { product: AnimationProduct; copy?: boolean; tone: (typeof SERIES)[number] }) {
  const content = <>
    <span className="showcase-chip-logo"><AnimationLogo product={product} className="size-6 sm:size-7" /></span>
    <span className="showcase-chip-name">{showcaseName(product.name)}</span>
  </>;
  return product.liveProductId
    ? <Link tabIndex={copy ? -1 : undefined} to="/product/$productId" params={{ productId: product.liveProductId }} aria-label={`${product.name} details`} className="showcase-chip" data-tone={tone}>{content}</Link>
    : <div className="showcase-chip" data-tone={tone}>{content}</div>;
}

/** Rows keep sliding on hover and touch; they hold still only while a keyboard user tabs through a row. */
function Row({ items, reverse = false, speed = 20, row }: { items: AnimationProduct[]; reverse?: boolean; speed?: number; row: number }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    const segment = el.querySelector<HTMLElement>(".showcase-segment");
    const copy = el.querySelector<HTMLElement>(".showcase-copy");
    if (!segment || !copy) return;
    let visible = false, raf = 0, last = 0, position = el.scrollLeft, distance = 0;
    const loop = (now: number) => {
      const dt = Math.min(now - last, 50);
      last = now;
      if (!el.matches(":focus-within")) {
        if (Math.abs(el.scrollLeft - position) > 2) position = el.scrollLeft;
        position = (position + (reverse ? -1 : 1) * dt * speed / 1000 + distance) % distance;
        el.scrollLeft = position;
      } else position = el.scrollLeft;
      raf = requestAnimationFrame(loop);
    };
    const sync = () => {
      cancelAnimationFrame(raf);
      distance = segment.getBoundingClientRect().width;
      copy.hidden = reduce.matches || distance <= el.clientWidth;
      if (visible && !copy.hidden && !document.hidden) raf = requestAnimationFrame(loop);
    };
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry?.isIntersecting ?? false;
      sync();
    }, { rootMargin: "100px" });
    const resize = new ResizeObserver(sync);
    resize.observe(segment);
    resize.observe(el);
    observer.observe(el);
    reduce.addEventListener("change", sync);
    document.addEventListener("visibilitychange", sync);
    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
      resize.disconnect();
      reduce.removeEventListener("change", sync);
      document.removeEventListener("visibilitychange", sync);
    };
  }, [items.length, reverse, speed]);
  return <div ref={ref} className="showcase-scroll no-scrollbar" data-direction={reverse ? "reverse" : "forward"} aria-label={`Sliding product showcase row ${row}`}>
    <div className="showcase-track mx-auto">
      <div className="showcase-segment">{items.map(p => <ShowcaseTile key={p.id} product={p} tone={SERIES[(row - 1) % SERIES.length]!} />)}</div>
      <div aria-hidden="true" className="showcase-segment showcase-copy">{items.map(p => <ShowcaseTile copy key={p.id} product={p} tone={SERIES[(row - 1) % SERIES.length]!} />)}</div>
    </div>
  </div>;
}

export function ShowcaseMarquee({ products, loading }: { products: AnimationProduct[]; loading: boolean }) {
  if (loading) return <div className="showcase-stage" aria-hidden="true"><div className="showcase-rows">{Array.from({ length: 4 }, (_, row) => <div key={row} className="showcase-scroll flex gap-2.5">{Array.from({ length: 8 }, (_, i) => <div key={i} className="showcase-chip showcase-chip-skeleton animate-pulse" />)}</div>)}</div></div>;
  if (!products.length) return null;
  return <div className="showcase-stage" aria-label="Products in the store">
    <div className="showcase-rows">{showcaseRows(uniqueByName(products)).filter(config => config.items.length > 0).map((config, row) => <Row key={row} row={row + 1} {...config} />)}</div>
  </div>;
}
