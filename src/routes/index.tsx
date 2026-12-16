import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState } from "react";
import {
  ArrowRight,
  ChatCircleDots,
  CheckCircle,
  Lifebuoy,
  MagnifyingGlass,
  SealCheck,
  ShieldCheck,
  Snowflake,
  Sparkle,
  SquaresFour,
  TelegramLogo,
  WhatsappLogo,
  Warning,
} from "@phosphor-icons/react/dist/ssr";
import { shopCatalog } from "@/lib/shop.functions";
import { publicOffers } from "@/lib/offers.functions";
import { publicSiteInfo } from "@/lib/site.functions";
import { SiteNav } from "@/components/site/site-nav";
import { SiteFooter } from "@/components/site/site-footer";
import { ProductLogo } from "@/components/site/product-logo";
import type { CatalogProduct } from "@/components/site/product-card";
import { HomeOfferCard, OfferCardSkeleton } from "@/components/home/home-offer-card";
import { ShowcaseMarquee } from "@/components/home/showcase-marquee";
import { ProductBanner } from "@/components/site/product-banner";
import { TrustStatsBand } from "@/components/home/trust-stats-band";
import { HeroMotionScene } from "@/components/home/hero-motion/hero-motion-scene";
import { fullAnimationCatalogue } from "@/lib/animation-catalogue";
import { Faq, type FaqItem } from "@/components/home/faq";
import { FestiveOfferSection, HeroOfferVisual, OfferAnnouncementBar, PrimaryCta, findOfferProduct, useFestiveOffer } from "@/components/home/festive-offer";
import { categoryOf, type StoreCategoryId } from "@/lib/store-categories";
import { timeAgo } from "@/lib/format";
import { BRAND, BRAND_SHARE_IMAGE } from "@/lib/brand";
import { openAssistant } from "@/lib/assistant-events";
import { SEASON_OFFER } from "@/config/season-offer";
import { SeasonSale, useSeasonOffer } from "@/components/site/season";

const ease = "ease-[cubic-bezier(0.22,1,0.36,1)]";

/** Static FAQ text used for structured data (dynamic details are added in the visible answers). */
const FAQ_SCHEMA: Array<{ q: string; a: string }> = [
  { q: "What products can I buy at Foxy AI Hub?", a: "AI assistants such as Gemini and ChatGPT plans, builder tools such as Lovable, productivity software, design tools and more. The store shows every product that is currently listed with its price and availability." },
  { q: "How do I buy a product?", a: "Press Buy now on a product, choose the quantity and a payment method, pay the exact amount and submit your payment reference. The owner checks the payment and then sends your access details." },
  { q: "Is a typed payment reference enough to confirm my order?", a: "No. An order is confirmed only after the owner sees the payment arrive in the receiving account." },
  { q: "How do I check current prices and stock?", a: "Every product card and product page shows the current store price and availability. Supplier products also show when their stock was last checked." },
  { q: "How do free rewards work?", a: "Open Free rewards in the menu. Start the Foxgen Telegram bot, complete the required community tasks, then share your invite link. Each verified friend earns 1 credit, and credits can be redeemed for FoxGEN Pro licences." },
  { q: "How do I contact support?", a: "Use the WhatsApp or Telegram support links on the support page, or ask the Foxy AI assistant on the website." },
  { q: "Where can I find tutorials?", a: "The Tutorials page has step by step guides for installing and using the FoxGEN Pro extension." },
  { q: "Can I order inside Telegram?", a: "Yes. The Telegram bot has the same catalogue and supports payment with Telegram Stars." },
];

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Foxy AI Hub — Lovable, ChatGPT and Gemini offers in one place" },
      {
        name: "description",
        content: "Premium software marketplace for Lovable, ChatGPT, Gemini and developer tools. Genuine digital products, real prices and stock, with delivery guaranteed within 30 minutes of payment confirmation.",
      },
      { property: "og:title", content: "Foxy AI Hub — Premium software access, better value, one place" },
      { property: "og:description", content: "Genuine digital products for Lovable, ChatGPT, Gemini and developer tools, with fast order processing and a 30 minute delivery guarantee." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { property: "og:image", content: BRAND_SHARE_IMAGE },
      { name: "twitter:image", content: BRAND_SHARE_IMAGE },
      { name: "twitter:title", content: "Foxy AI Hub — Premium software access" },
      { name: "twitter:description", content: "Current offers for Lovable, ChatGPT, Gemini and developer tools." },
    ],
    scripts: [
      {
        type: "application/ld+json",
        children: JSON.stringify({
          "@context": "https://schema.org",
          "@type": "FAQPage",
          mainEntity: FAQ_SCHEMA.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
        }),
      },
    ],
  }),
  component: Home,
});

const GROUPS: Array<{ id: string; label: string; cats: StoreCategoryId[] }> = [
  { id: "ai", label: "AI software", cats: ["ai"] },
  { id: "dev", label: "Website and development tools", cats: ["build"] },
  { id: "productivity", label: "Productivity tools", cats: ["office"] },
  { id: "other", label: "Other software", cats: ["creative", "learning", "entertainment", "security", "more"] },
];
const groupOf = (p: CatalogProduct) => GROUPS.find((g) => g.cats.includes(categoryOf(p.name))) ?? GROUPS[3]!;

function Home() {
  const loadCatalog = useServerFn(shopCatalog);
  const loadOffers = useServerFn(publicOffers);
  const loadSite = useServerFn(publicSiteInfo);
  const catalog = useQuery({ queryKey: ["home-catalog"], queryFn: () => loadCatalog(), refetchInterval: 60_000 });
  const offers = useQuery({ queryKey: ["public-offers"], queryFn: () => loadOffers() });
  const site = useQuery({ queryKey: ["site-info"], queryFn: () => loadSite() });
  const [group, setGroup] = useState("all");

  const products = catalog.data?.products ?? [];
  const live = useMemo(() => products.filter((p) => p.purchasable), [products]);
  const groups = useMemo(() => GROUPS.map((g) => ({ ...g, count: live.filter((p) => groupOf(p).id === g.id).length })).filter((g) => g.count > 0), [live]);
  const featuredFirst = useMemo(() => [...live].sort((a, b) => Number(b.featured) - Number(a.featured)), [live]);
  // A shop front: enough products to browse straight away, the full list lives on /shop.
  const inGroup = group === "all" ? featuredFirst : featuredFirst.filter((p) => groupOf(p).id === group);
  const matching = inGroup.length;
  const shown = inGroup.slice(0, 12);
  // Sliding rows follow the live catalogue: add, rename, restock or remove a product and the rows update.
  const showcase = useMemo(() => fullAnimationCatalogue(products), [products]);
  const promos = offers.data?.offers ?? [];
  const festive = useFestiveOffer();
  // The seasonal hero stands in only when no dated festive offer already owns the hero.
  const season = useSeasonOffer();
  const seasonHero = season && !festive.live ? season : null;
  const festiveProduct = useMemo(() => (festive.live ? findOfferProduct(products, festive.offer.productName) : null), [festive.live, festive.offer.productName, products]);

  const links = site.data?.links ?? {};
  const methods = (catalog.data?.methods ?? []).filter((m) => m.provider !== "wallet").map((m) => m.name);
  const reviewMinutes = catalog.data?.reviewMinutes ?? null;
  const members = site.data?.stats.members ?? null;

  const faqs: FaqItem[] = [
    { q: FAQ_SCHEMA[0]!.q, a: <>{FAQ_SCHEMA[0]!.a} Right now {catalog.data ? `${live.length} products are in stock` : "the catalogue is loading"}. <Link to="/shop" className="text-primary underline">Explore all offers</Link>.</> },
    { q: FAQ_SCHEMA[1]!.q, a: <>{FAQ_SCHEMA[1]!.a}{methods.length > 0 && <> Current payment methods: {methods.join(", ")}.</>}</> },
    { q: FAQ_SCHEMA[2]!.q, a: FAQ_SCHEMA[2]!.a },
    { q: "How long does delivery take?", a: "We guarantee delivery within 30 minutes after successful payment confirmation, subject to product availability and order verification. Access details are sent to your delivery email, or in Telegram for bot orders. If your order is not delivered within 30 minutes, our team will personally contact you and complete your delivery as soon as possible." },
    { q: FAQ_SCHEMA[3]!.q, a: FAQ_SCHEMA[3]!.a },
    { q: FAQ_SCHEMA[4]!.q, a: FAQ_SCHEMA[4]!.a },
    { q: FAQ_SCHEMA[7]!.q, a: FAQ_SCHEMA[7]!.a },
    { q: FAQ_SCHEMA[5]!.q, a: <>{FAQ_SCHEMA[5]!.a} <Link to="/support" className="text-primary underline">Open support</Link>.</> },
    { q: FAQ_SCHEMA[6]!.q, a: <>{FAQ_SCHEMA[6]!.a} <Link to="/tutorials" className="text-primary underline">Open tutorials</Link>.</> },
    { q: "What are your refund terms?", a: <>If we are unable to provide the purchased product, you will receive a full refund. An order that arrives late but is delivered and accepted is not refunded. Questions? <Link to="/support" className="text-primary underline">Ask support</Link>.</> },
  ];

  return (
    <div className="min-h-screen bg-background text-foreground">
      <SiteNav announcement={festive.live ? <OfferAnnouncementBar /> : undefined} />

      <main id="main">
        {/* COMPACT HERO — one short line and two small buttons, so the products start on the first screen */}
        <section aria-labelledby="hero-title" className="hero-studio season-hero relative -mt-20 overflow-hidden pb-5 pt-28 sm:pt-32 lg:pb-8">
          <div className="container-page">
            <div className="grid items-center gap-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
              <div className="relative z-10 min-w-0 animate-fade-up">
                <p className="caption-3 inline-flex items-center gap-1.5 uppercase tracking-wider text-primary">
                  {seasonHero ? <><Snowflake size={14} weight="bold" className="winter-twinkle" /> {SEASON_OFFER.edition}</> : <><SealCheck size={14} weight="fill" /> Every payment checked by a person</>}
                </p>
                <h1 id="hero-title" className="heading-5 text-hero-gradient mt-2 max-w-[640px] pb-1 sm:heading-4 lg:heading-3">
                  {seasonHero ? SEASON_OFFER.tagline : "Premium software, better value, one place"}
                </h1>
                <p className="body-6 mt-2 max-w-[560px] text-muted-foreground sm:body-5">
                  {seasonHero ? (
                    <><span className="font-semibold text-foreground">{seasonHero.percent}% off {seasonHero.allProducts ? "every product" : "selected products"}</span> with code <span className="whitespace-nowrap font-mono font-semibold text-foreground">{seasonHero.code}</span>.</>
                  ) : (
                    "Lovable, ChatGPT, Gemini and more. Real prices and stock, delivered after a person confirms your payment."
                  )}
                </p>
                <div className="mt-4 flex flex-wrap items-center gap-2">
                  {seasonHero ? (
                    <Link to="/" hash="offers" className="btn-glow button-sm inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">
                      <Snowflake size={16} weight="bold" /> {SEASON_OFFER.dealsCta}
                    </Link>
                  ) : (
                    <PrimaryCta live={festive.live} className="button-sm" />
                  )}
                  <Link to="/shop" className="button-sm inline-flex items-center gap-2 rounded-xl border border-border bg-card/80 px-4 py-2.5 text-foreground transition duration-300 hover:bg-card">
                    <MagnifyingGlass size={16} /> Search products
                  </Link>
                </div>
              </div>
              {/* The rotating product stage stays, at a third of its old size */}
              <div className="hero-scene-small hidden lg:block">
                <HeroMotionScene products={live} loading={catalog.isLoading}>
                  {festive.live ? <HeroOfferVisual product={festiveProduct} loading={catalog.isLoading} /> : undefined}
                </HeroMotionScene>
              </div>
            </div>
          </div>
        </section>

        {/* PRODUCTS — the shop itself, first thing after the short hero */}
        <section id="offers" aria-labelledby="offers-title" className="scroll-mt-24 py-5 lg:py-8">
          <div className="container-page">
            <div className="mb-3 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
              <h2 id="offers-title" className="title-1 truncate sm:heading-5">Shop products</h2>
              <Link to="/shop" className="caption-1 inline-flex items-center gap-1 rounded-full border border-border px-3 py-1.5 transition duration-300 hover:bg-muted">
                View all{catalog.data ? ` ${live.length}` : ""} <ArrowRight size={12} />
              </Link>
            </div>

            {promos.length > 0 && (
              <div className="no-scrollbar mb-3 flex gap-2 overflow-x-auto">
                {promos.slice(0, 3).map((o) =>
                  o.product ? (
                    <Link
                      key={o.id}
                      to="/product/$productId"
                      params={{ productId: o.product.id }}
                      className="flex shrink-0 items-center gap-2 rounded-xl border border-primary/30 bg-accent px-3 py-2 transition duration-300 hover:border-primary"
                    >
                      <ProductLogo name={o.product.name} logoUrl={o.product.logo_url} emoji={o.product.emoji} size="sm" />
                      <span className="min-w-0">
                        <span className="title-4 block max-w-[200px] truncate">{o.title}</span>
                        <span className="caption-5 block text-accent-foreground">{o.badge ?? "Current promotion"}</span>
                      </span>
                    </Link>
                  ) : null,
                )}
              </div>
            )}

            {groups.length > 0 && (
              <div role="tablist" aria-label="Filter offers by category" className="no-scrollbar -mx-4 mb-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">
                {[{ id: "all", label: "All", count: live.length }, ...groups].map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    role="tab"
                    aria-selected={group === g.id}
                    onClick={() => setGroup(g.id)}
                    className={`caption-1 inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 transition duration-300 ${ease} active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                      group === g.id ? "border-ink bg-ink text-ink-foreground" : "border-border bg-card text-foreground hover:bg-muted"
                    }`}
                  >
                    {g.label}
                    <span className={`tabular-nums ${group === g.id ? "text-ink-foreground/70" : "text-muted-foreground"}`}>{g.count}</span>
                  </button>
                ))}
              </div>
            )}

            {catalog.isLoading ? (
              <div className="grid grid-cols-2 gap-2 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">{Array.from({ length: 8 }).map((_, i) => <OfferCardSkeleton key={i} />)}</div>
            ) : catalog.isError ? (
              <div role="alert" className="flex flex-col items-start gap-3 rounded-2xl border border-destructive/30 bg-destructive/5 p-4 sm:flex-row sm:items-center sm:justify-between">
                <p className="body-5 flex items-center gap-2 text-destructive"><Warning size={18} /> Offers could not be loaded. Check your connection and try again.</p>
                <button type="button" onClick={() => void catalog.refetch()} className="button-sm rounded-full border border-border bg-background px-3 py-2 hover:bg-muted">Try again</button>
              </div>
            ) : shown.length === 0 ? (
              <div className="flex flex-col items-center rounded-2xl border border-dashed border-border px-6 py-10 text-center">
                <SquaresFour size={28} className="text-muted-foreground" />
                <p className="title-3 mt-3">No products are in stock right now</p>
                <p className="body-6 mt-1 text-muted-foreground">New stock is added often. Ask support about a product or join the Telegram channel for updates.</p>
                <Link to="/support" className="button-sm mt-4 rounded-full bg-ink px-3 py-2 text-ink-foreground">Contact support</Link>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">
                {shown.map((p) => (
                  <HomeOfferCard key={p.id} product={p} category={groupOf(p).label} />
                ))}
              </div>
            )}
            {!catalog.isLoading && matching > shown.length && (
              <div className="mt-5 flex justify-center">
                <Link to="/shop" className="button-sm inline-flex items-center gap-2 rounded-full border border-border bg-card px-4 py-2 transition duration-300 hover:bg-muted">
                  View all {live.length} products <ArrowRight size={14} />
                </Link>
              </div>
            )}
          </div>
        </section>

        {/* ROTATING PRODUCT BANNER — real in-stock products with today's price */}
        {(catalog.isLoading || live.length > 0) && (
          <section aria-labelledby="banner-title" className="container-page py-4 lg:py-6">
            <h2 id="banner-title" className="title-1 mb-3 sm:heading-5">Popular right now</h2>
            <ProductBanner products={products} offers={promos} loading={catalog.isLoading} />
          </section>
        )}

        {/* SEASONAL SALE — only while the season coupon really works */}
        <SeasonSale />

        {/* FESTIVE OFFER (config driven, hidden outside its dates) */}
        {festive.live && <FestiveOfferSection product={festiveProduct} loading={catalog.isLoading} />}

        {/* MOVING ROWS of real products */}
        <section aria-label="More products in the store" className="py-4 lg:py-6">
          <ShowcaseMarquee products={showcase} loading={catalog.isLoading} />
          {catalog.data?.lastSupplierSync && (
            <p className="caption-5 container-page mt-3 flex items-center gap-2 text-muted-foreground">
              <span className="relative inline-flex size-2">
                <span className="absolute inset-0 rounded-full bg-success animate-glow-ping" />
                <span className="relative size-2 rounded-full bg-success" />
              </span>
              Stock checked {timeAgo(catalog.data.lastSupplierSync)}
            </p>
          )}
        </section>

        {/* TRUST BAND — real member count, 30 minute delivery and refund promise */}
        <TrustStatsBand
          members={members}
          membersError={site.isError}
          inStock={catalog.data ? live.length : null}
          reviewMinutes={reviewMinutes}
        />

        {/* STORE INFO — kept, but small: this is a shop, the products come first */}
        <section aria-labelledby="why-title" className="container-page py-6 lg:py-8">
          <h2 id="why-title" className="title-2">Why {BRAND.name}</h2>
          <ul className="mt-3 grid grid-cols-2 gap-2 lg:grid-cols-4">
            {[
              { Icon: SquaresFour, title: "Many tools, one place", body: "AI, builder, productivity and design software." },
              { Icon: MagnifyingGlass, title: "Price shown first", body: "Price, plan and stock before you order." },
              { Icon: ShieldCheck, title: "Payment checked by a person", body: "Confirmed only after it arrives." },
              { Icon: Lifebuoy, title: "Help when you need it", body: "WhatsApp, Telegram and setup guides." },
            ].map((b, i) => (
              <li key={b.title} className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-2.5 rounded-xl border border-border bg-card p-3">
                <span className={`inline-flex size-8 items-center justify-center rounded-lg text-foreground ${["bg-accent", "bg-tint-violet", "bg-tint-green", "bg-tint-amber"][i]}`}>
                  <b.Icon size={16} weight="duotone" />
                </span>
                <span className="min-w-0">
                  <span className="title-4 block">{b.title}</span>
                  <span className="caption-5 mt-0.5 block text-muted-foreground">{b.body}</span>
                </span>
              </li>
            ))}
          </ul>

          <h2 className="title-2 mt-6">How to order</h2>
          <ol className="mt-3 grid gap-2 sm:grid-cols-3">
            {[
              { title: "Pick a product", body: "Check its plan, delivery steps and terms." },
              { title: "Press Buy now", body: "Choose a payment method and pay the exact amount." },
              { title: "Get your access", body: "We check the payment and send your details." },
            ].map((s, i) => (
              <li key={s.title} className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-2.5 rounded-xl border border-border bg-card p-3">
                <span className="caption-3 inline-flex size-6 items-center justify-center rounded-full bg-ink text-ink-foreground tabular-nums">{i + 1}</span>
                <span className="min-w-0">
                  <span className="title-4 block">{s.title}</span>
                  <span className="caption-5 mt-0.5 block text-muted-foreground">{s.body}</span>
                </span>
              </li>
            ))}
          </ol>
          <p className="caption-2 mt-4 text-muted-foreground">The software you need, at a price you can check, delivered after a real person confirms your payment.</p>
        </section>

        {/* SUPPORT — small buttons */}
        <section aria-labelledby="support-title" className="container-page py-4 lg:py-6">
          <h2 id="support-title" className="title-2">Need help?</h2>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
            {links.whatsapp_support_url && (
              <a href={links.whatsapp_support_url} target="_blank" rel="noreferrer" className="caption-1 inline-flex items-center gap-2 rounded-xl border border-border bg-card px-3 py-2.5 transition duration-300 hover:bg-muted">
                <WhatsappLogo size={16} weight="fill" className="shrink-0 text-primary" /> <span className="truncate">WhatsApp</span>
              </a>
            )}
            {links.support_url && (
              <a href={links.support_url} target="_blank" rel="noreferrer" className="caption-1 inline-flex items-center gap-2 rounded-xl border border-border bg-card px-3 py-2.5 transition duration-300 hover:bg-muted">
                <TelegramLogo size={16} weight="fill" className="shrink-0 text-primary" /> <span className="truncate">Telegram</span>
              </a>
            )}
            <button type="button" onClick={openAssistant} className="caption-1 inline-flex items-center gap-2 rounded-xl border border-border bg-card px-3 py-2.5 text-left transition duration-300 hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <Sparkle size={16} weight="fill" className="shrink-0 text-primary" /> <span className="truncate">Ask Foxy AI</span>
            </button>
            <Link to="/support" className="caption-1 inline-flex items-center gap-2 rounded-xl border border-border bg-card px-3 py-2.5 transition duration-300 hover:bg-muted">
              <ChatCircleDots size={16} weight="fill" className="shrink-0 text-primary" /> <span className="truncate">Support centre</span>
            </Link>
          </div>
        </section>

        {/* FAQ — compact */}
        <section aria-labelledby="faq-title" className="container-page py-6 lg:py-8">
          <h2 id="faq-title" className="title-2 mb-3">Questions and answers</h2>
          <div className="max-w-3xl">
            <Faq items={faqs} />
          </div>
        </section>

        {/* FINAL CTA — one small line */}
        <section aria-labelledby="final-title" className="container-page pb-6 pt-2">
          <div className="surface-ink tile-night grid items-center gap-3 rounded-2xl px-4 py-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:px-6">
            <div className="min-w-0">
              <h2 id="final-title" className="title-2">Find the software you need.</h2>
              <p className="caption-2 mt-1 inline-flex items-center gap-1.5 text-muted-foreground">
                <CheckCircle size={14} className="shrink-0" /> You pay only the amount shown on your order.
              </p>
            </div>
            <PrimaryCta live={festive.live} className="button-sm" />
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
