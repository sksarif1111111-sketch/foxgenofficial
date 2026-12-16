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
import { Reveal } from "@/components/home/reveal";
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
import { SeasonSale, SeasonScenery, useSeasonOffer } from "@/components/site/season";

const ease = "ease-[cubic-bezier(0.22,1,0.36,1)]";

/** Static FAQ text used for structured data (dynamic details are added in the visible answers). */
const FAQ_SCHEMA: Array<{ q: string; a: string }> = [
  { q: "What products can I buy at Foxy AI Hub?", a: "AI assistants such as Gemini and ChatGPT plans, builder tools such as Lovable, productivity software, design tools and more. The store shows every product that is currently listed with its price and availability." },
  { q: "How do I buy a product?", a: "Press Buy now on a product, choose the quantity and a payment method, pay the exact amount and submit your payment reference. The owner checks the payment and then sends your access details." },
  { q: "Is a typed payment reference enough to confirm my order?", a: "No. An order is confirmed only after the owner sees the payment arrive in the receiving account." },
  { q: "How do I check current prices and stock?", a: "Every product card and product page shows the current store price and availability. Supplier products also show when their stock was last checked." },
  { q: "How do free rewards work?", a: "Start the Foxgen Telegram bot, complete the required community tasks, then share your invite link. Each verified friend earns 1 credit, and credits can be redeemed for FoxGEN Pro licences." },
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
/** Products listed on Home: the whole set on larger screens, the first 12 on phones. */
const HOME_PRODUCTS = 20;
const HOME_GRID = "grid grid-cols-2 gap-2 [&>*:nth-child(n+13)]:hidden sm:gap-4 sm:[&>*:nth-child(n+13)]:flex md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5";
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
  const shown = (group === "all" ? featuredFirst : featuredFirst.filter((p) => groupOf(p).id === group)).slice(0, HOME_PRODUCTS);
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
        {/* HERO — existing copy and buttons on the left, white studio 3D scene behind/right */}
        <section aria-labelledby="hero-title" className="hero-studio season-hero relative -mt-20 overflow-hidden pb-16 pt-28 sm:pt-36 lg:pb-24">
          {seasonHero && <SeasonScenery className="winter-scenery-hero" />}
          <div className="container-page">
            <div className="grid items-center gap-8 lg:grid-cols-[minmax(0,1.08fr)_minmax(0,1fr)] lg:gap-6">
              <div className="relative z-10 min-w-0 animate-fade-up">
                {seasonHero ? (
                  <p className="caption-3 inline-flex items-center gap-2 rounded-lg border border-border bg-card/90 px-3 py-1.5 uppercase tracking-wider text-primary shadow-soft">
                    <Snowflake size={16} weight="bold" className="winter-twinkle" /> {BRAND.name} · {SEASON_OFFER.edition}
                  </p>
                ) : (
                  <p className="caption-1 inline-flex items-center gap-2 rounded-lg border border-border bg-card/90 px-3 py-1.5 text-primary shadow-soft">
                    <SealCheck size={16} weight="fill" /> Every payment checked by a person
                  </p>
                )}
                <h1 id="hero-title" className={seasonHero ? "winter-lockup mt-5 max-w-[760px]" : "heading-3 text-hero-gradient mt-6 max-w-[760px] pb-1 [text-wrap:wrap] sm:heading-2 sm:leading-[1.1]"}>
                  {seasonHero ? (
                    <>
                      {SEASON_OFFER.tagline.split(". ").map((part, i, all) => (
                        <span key={part} className={`block ${i === 0 ? "winter-lockup-cold" : "winter-lockup-hot"}`}>{part}{i < all.length - 1 ? "." : ""}</span>
                      ))}
                    </>
                  ) : (
                  <>
                  <span className="sm:hidden">
                    Premium software.
                    <br />
                    Better value.
                    <br />
                    One place.
                  </span>
                  <span className="hidden sm:inline">
                    Premium software access,
                    <br />
                    better value in one place
                  </span>
                  </>
                  )}
                </h1>
                {seasonHero ? (
                  <p className="body-3 mt-6 max-w-[560px] text-muted-foreground lg:title-2 lg:font-normal">
                    {SEASON_OFFER.heroText} <span className="font-semibold text-foreground">{seasonHero.percent}% off {seasonHero.allProducts ? "every product" : "selected products"} with code {seasonHero.code}.</span>
                  </p>
                ) : festive.live ? (
                  <p className="title-2 mt-6 max-w-[620px] font-normal text-muted-foreground">
                    Discover current offers for Lovable, ChatGPT, Gemini, AI tools and developer software, then press Buy now to start your order.
                  </p>
                ) : (
                  <p className="body-3 mt-6 max-w-[540px] text-muted-foreground lg:title-2 lg:font-normal">
                    Discover current offers for Lovable, ChatGPT, Gemini, AI tools and developer software. Check the real price, then start your order with our team.
                  </p>
                )}
                <div className="mt-8 flex flex-wrap items-center gap-3">
                  {seasonHero ? (
                    <Link to="/" hash="winter-sale" className="btn-glow button-md inline-flex items-center justify-center gap-2 rounded-xl px-6 py-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">
                      <Snowflake size={18} weight="bold" /> {SEASON_OFFER.dealsCta}
                    </Link>
                  ) : (
                    <PrimaryCta live={festive.live} className="button-md" />
                  )}
                  <Link to="/shop" className="button-md inline-flex items-center gap-2 rounded-xl border border-border bg-card/80 px-5 py-3 text-foreground shadow-soft transition duration-300 ease-weighted hover:-translate-y-0.5 hover:bg-card">
                    {seasonHero ? "Shop all products" : "Explore all offers"} <ArrowRight size={16} />
                  </Link>
                </div>
              </div>

              <HeroMotionScene products={live} loading={catalog.isLoading}>
                {festive.live ? <HeroOfferVisual product={festiveProduct} loading={catalog.isLoading} /> : undefined}
              </HeroMotionScene>
            </div>
          </div>

          {/* Moving showcase of real products */}
          <div className="mt-14 animate-fade-up [animation-delay:300ms] lg:mt-20">
            <ShowcaseMarquee products={showcase} loading={catalog.isLoading} />
            {catalog.data?.lastSupplierSync && (
              <p className="caption-5 container-page mt-4 flex items-center gap-2 text-muted-foreground">
                <span className="relative inline-flex size-2">
                  <span className="absolute inset-0 rounded-full bg-success animate-glow-ping" />
                  <span className="relative size-2 rounded-full bg-success" />
                </span>
                Stock checked {timeAgo(catalog.data.lastSupplierSync)}
              </p>
            )}
          </div>
        </section>

        {/* FULL WIDTH TRUST BAND — real member count, 30 minute delivery and refund promise */}
        <TrustStatsBand
          members={members}
          membersError={site.isError}
          inStock={catalog.data ? live.length : null}
          reviewMinutes={reviewMinutes}
        />

        {/* SEASONAL SALE — only while the season coupon really works */}
        <SeasonSale />

        {/* ROTATING PRODUCT BANNER — real in-stock products with today's price */}
        {(catalog.isLoading || live.length > 0) && (
          <section aria-labelledby="banner-title" className="container-page py-6 lg:py-8">
            <p className="caption-3 uppercase tracking-wider text-primary">In stock now</p>
            <h2 id="banner-title" className="heading-6 mb-4 mt-1 sm:heading-5">Popular products, ready to order</h2>
            <ProductBanner products={products} offers={promos} loading={catalog.isLoading} />
          </section>
        )}

        {/* AVAILABLE OFFERS */}
        <section id="offers" aria-labelledby="offers-title" className="scroll-mt-24 border-y border-border bg-card py-8 lg:py-12">
          <div className="container-page">
            <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
              <div className="min-w-0">
                <p className="caption-3 uppercase tracking-wider text-primary">{seasonHero ? `${SEASON_OFFER.edition} · in stock` : "Available offers"}</p>
                <h2 id="offers-title" className="heading-5 mt-1 sm:heading-4">Shop the store</h2>
              </div>
              <Link to="/shop" className="body-5 inline-flex items-center gap-1 rounded-full border border-border px-3 py-2 transition duration-300 hover:bg-muted">
                <MagnifyingGlass size={16} /> Search all products
              </Link>
            </div>

            {promos.length > 0 && (
              <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
                {promos.slice(0, 3).map((o) =>
                  o.product ? (
                    <Link
                      key={o.id}
                      to="/product/$productId"
                      params={{ productId: o.product.id }}
                      className="flex items-center gap-3 rounded-2xl border border-primary/30 bg-accent px-4 py-3 transition duration-300 hover:border-primary"
                    >
                      <ProductLogo name={o.product.name} logoUrl={o.product.logo_url} emoji={o.product.emoji} size="sm" />
                      <span className="min-w-0">
                        <span className="title-4 block truncate">{o.title}</span>
                        <span className="caption-5 block text-accent-foreground">{o.badge ?? "Current promotion"}</span>
                      </span>
                    </Link>
                  ) : null,
                )}
              </div>
            )}

            {groups.length > 0 && (
              <div role="tablist" aria-label="Filter offers by category" className="mb-5 flex flex-wrap gap-2">
                {[{ id: "all", label: "All offers", count: live.length }, ...groups].map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    role="tab"
                    aria-selected={group === g.id}
                    onClick={() => setGroup(g.id)}
                    className={`button-sm inline-flex shrink-0 items-center gap-2 rounded-full border px-3 py-2 transition duration-300 ${ease} active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                      group === g.id ? "border-ink bg-ink text-ink-foreground" : "border-border bg-background text-foreground hover:bg-muted"
                    }`}
                  >
                    {g.label}
                    <span className={`caption-4 tabular-nums ${group === g.id ? "text-ink-foreground/70" : "text-muted-foreground"}`}>{g.count}</span>
                  </button>
                ))}
              </div>
            )}

            {catalog.isLoading ? (
              <div className={HOME_GRID}>{Array.from({ length: HOME_PRODUCTS }).map((_, i) => <OfferCardSkeleton key={i} />)}</div>
            ) : catalog.isError ? (
              <div role="alert" className="flex flex-col items-start gap-3 rounded-2xl border border-destructive/30 bg-destructive/5 p-6 sm:flex-row sm:items-center sm:justify-between">
                <p className="body-5 flex items-center gap-2 text-destructive"><Warning size={18} /> Offers could not be loaded. Check your connection and try again.</p>
                <button type="button" onClick={() => void catalog.refetch()} className="button-sm rounded-full border border-border bg-background px-3 py-2 hover:bg-muted">Try again</button>
              </div>
            ) : shown.length === 0 ? (
              <div className="flex flex-col items-center rounded-2xl border border-dashed border-border px-6 py-16 text-center">
                <SquaresFour size={32} className="text-muted-foreground" />
                <p className="title-3 mt-4">No products are in stock right now</p>
                <p className="body-6 mt-1 text-muted-foreground">New stock is added often. Ask support about a product or join the Telegram channel for updates.</p>
                <Link to="/support" className="button-sm mt-6 rounded-full bg-ink px-3 py-2 text-ink-foreground">Contact support</Link>
              </div>
            ) : (
              <div className={HOME_GRID}>
                {shown.map((p) => (
                  <HomeOfferCard key={p.id} product={p} category={groupOf(p).label} />
                ))}
              </div>
            )}
            {!catalog.isLoading && live.length > shown.length && (
              <div className="mt-8 flex justify-center sm:mt-10">
                <Link to="/shop" className="button-sm inline-flex items-center gap-2 rounded-full border border-border bg-background px-3 py-2 transition duration-300 hover:bg-muted">
                  View all {live.length} products <ArrowRight size={14} />
                </Link>
              </div>
            )}
            {!catalog.isLoading && live.length > 12 && live.length <= shown.length && (
              <div className="mt-8 flex justify-center sm:hidden">
                <Link to="/shop" className="button-sm inline-flex items-center gap-2 rounded-full border border-border bg-background px-3 py-2 transition duration-300 hover:bg-muted">
                  View all {live.length} products <ArrowRight size={14} />
                </Link>
              </div>
            )}
          </div>
        </section>

        {/* WHY + HOW — one slim strip so the products stay the main thing */}
        <section aria-labelledby="why-title" className="container-page py-8 lg:py-10">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <p className="caption-3 uppercase tracking-wider text-primary">Why Foxy</p>
            <h2 id="why-title" className="title-1 font-semibold">Know the price before you pay</h2>
          </div>
          <ul className="mt-4 grid grid-cols-2 gap-2 lg:grid-cols-4 lg:gap-3">
            {[
              { Icon: SquaresFour, title: "Many tools, one place" },
              { Icon: MagnifyingGlass, title: "Price and stock shown first" },
              { Icon: ShieldCheck, title: "A person checks every payment" },
              { Icon: Lifebuoy, title: "WhatsApp and Telegram help" },
            ].map((b, i) => (
              <li key={b.title} className="flex min-w-0 items-center gap-2.5 rounded-xl border border-border bg-card px-3 py-2.5 shadow-soft">
                <span className={`inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-foreground ${["bg-accent", "bg-tint-violet", "bg-tint-green", "bg-tint-amber"][i]}`}>
                  <b.Icon size={16} weight="duotone" />
                </span>
                <span className="title-4 min-w-0">{b.title}</span>
              </li>
            ))}
          </ul>
          <ol aria-label="How it works" className="caption-1 mt-3 flex flex-wrap items-center gap-x-2 gap-y-1.5 text-muted-foreground">
            {["Explore offers", "Choose your product", "Press Buy now"].map((step, i, all) => (
              <li key={step} className="inline-flex items-center gap-2">
                <span className="caption-3 inline-flex size-5 items-center justify-center rounded-full bg-ink text-ink-foreground tabular-nums">{i + 1}</span>
                <span className="text-foreground">{step}</span>
                {i < all.length - 1 && <ArrowRight size={12} aria-hidden="true" />}
              </li>
            ))}
          </ol>
        </section>

        {/* FESTIVE OFFER (config driven, hidden outside its dates) */}
        {festive.live && <FestiveOfferSection product={festiveProduct} loading={catalog.isLoading} />}

        {/* SUPPORT — small buttons, full details on the Support page */}
        <section aria-labelledby="support-title" className="container-page pb-8 lg:pb-10">
          <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-border bg-card p-3 sm:gap-3 sm:p-4">
            <h2 id="support-title" className="title-3 mr-auto flex items-center gap-2"><Lifebuoy size={18} weight="duotone" className="text-primary" /> Need help?</h2>
            {links.whatsapp_support_url && (
              <a href={links.whatsapp_support_url} target="_blank" rel="noreferrer" className="button-sm inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-2 transition duration-300 hover:bg-muted">
                <WhatsappLogo size={16} weight="fill" className="text-primary" /> WhatsApp
              </a>
            )}
            {links.support_url && (
              <a href={links.support_url} target="_blank" rel="noreferrer" className="button-sm inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-2 transition duration-300 hover:bg-muted">
                <TelegramLogo size={16} weight="fill" className="text-primary" /> Telegram
              </a>
            )}
            <button type="button" onClick={openAssistant} className="button-sm inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-2 transition duration-300 hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <Sparkle size={16} weight="fill" className="text-primary" /> Ask Foxy AI
            </button>
            <Link to="/support" className="button-sm inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-2 transition duration-300 hover:bg-muted">
              <ChatCircleDots size={16} weight="fill" className="text-primary" /> Support centre
            </Link>
          </div>
        </section>

        {/* FAQ */}
        <section aria-labelledby="faq-title" className="container-page py-8 lg:py-10">
          <div className="grid gap-5 lg:grid-cols-[1fr_2fr] lg:gap-10">
            <Reveal>
              <p className="caption-3 uppercase tracking-wider text-primary">FAQ</p>
              <h2 id="faq-title" className="heading-5 mt-1 sm:heading-4">Answers before you buy</h2>
              <Link to="/support" className="button-sm mt-4 inline-flex items-center gap-2 rounded-full border border-border px-3 py-2 transition duration-300 hover:bg-muted">
                <Lifebuoy size={16} /> Contact support
              </Link>
            </Reveal>
            <Reveal delay={60}>
              <Faq items={faqs} />
            </Reveal>
          </div>
        </section>

        {/* FINAL CTA */}
        <section aria-labelledby="final-title" className="container-page pb-8 pt-4">
          <Reveal className="surface-ink tile-night relative overflow-hidden rounded-3xl px-6 py-10 text-center shadow-lift sm:px-12 lg:py-12">
            <h2 id="final-title" className="heading-5 mx-auto max-w-[680px] sm:heading-4">Find the software you need.</h2>
            <p className="body-6 mx-auto mt-2 max-w-[680px] text-muted-foreground">Explore the available {BRAND.name} offers and start your order when you are ready.</p>
            <div className="mt-5 flex flex-col items-center gap-3">
              <PrimaryCta live={festive.live} className="button-md" />
              <p className="caption-2 inline-flex items-center gap-2 text-muted-foreground">
                <CheckCircle size={16} /> You pay only the amount shown on your order, checked by a person.
              </p>
            </div>
          </Reveal>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
