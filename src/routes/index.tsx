import { createFileRoute, Link, ClientOnly } from "@tanstack/react-router";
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
import { paymentDisplayName } from "@/lib/payment-display";
import { homeStorefrontOptions } from "@/lib/storefront.queries";
import { StorefrontError, StorefrontMissing } from "@/components/site/storefront-error";
import { publicSiteInfo } from "@/lib/site.functions";
import { SiteNav } from "@/components/site/site-nav";
import { SiteFooter } from "@/components/site/site-footer";
import { ProductLogo } from "@/components/site/product-logo";
import { HomeOfferCard, OfferCardSkeleton } from "@/components/home/home-offer-card";
import { Reveal } from "@/components/home/reveal";
import { ShowcaseMarquee } from "@/components/home/showcase-marquee";
import { ProductBanner } from "@/components/site/product-banner";
import { TrustStatsBand } from "@/components/home/trust-stats-band";
import { HeroMotionScene } from "@/components/home/hero-motion/hero-motion-scene";
import { animationCatalogue } from "@/lib/animation-catalogue";
import { Faq, type FaqItem } from "@/components/home/faq";
import { FestiveOfferSection, HeroOfferVisual, OfferAnnouncementBar, PrimaryCta, findOfferProduct, useFestiveOffer } from "@/components/home/festive-offer";
import { categoryLabel, categoryOf, STORE_CATEGORIES, MORE_CATEGORY } from "@/lib/store-categories";
import { timeAgo } from "@/lib/format";
import { comparisonBrands } from "@/lib/brand-listings";
import { BRAND, BRAND_SHARE_IMAGE } from "@/lib/brand";
import { openAssistant } from "@/lib/assistant-events";
import { SEASON_OFFER } from "@/config/season-offer";
import { SeasonSale, SeasonScenery, useSeasonOfferState } from "@/components/site/season";
import { ChristmasHero } from "@/components/home/christmas-hero";

const ease = "ease-[cubic-bezier(0.22,1,0.36,1)]";

/** Static FAQ text used for structured data (dynamic details are added in the visible answers). */
const FAQ_SCHEMA: Array<{ q: string; a: string }> = [
  { q: "What products can I buy at Foxy AI Hub?", a: "Browse AI tools, entertainment subscriptions, developer tools and productivity software. Plans and availability change over time." },
  { q: "How do I buy a product?", a: "Tap Buy now, sign in and select a quantity. Review your payment method and follow the instructions at checkout. You can also save products to your cart in this tab and check out each one separately." },
  { q: "Is a typed payment reference enough to confirm my order?", a: "No. An order is confirmed only after the owner sees the payment arrive in the receiving account." },
  { q: "How do I check current prices and stock?", a: "Check availability on the product page. Your cart checks the latest prices and stock each time you open it." },
  { q: "How do free rewards work?", a: "Open our Telegram bot, complete the required community tasks, then share your invite link. Each verified friend earns 1 credit, and credits can be redeemed for FoxGEN Pro licences." },
  { q: "How do I contact support?", a: "Use the WhatsApp or Telegram support links on the support page, or ask the Foxy AI assistant on the website." },
  { q: "Where can I find tutorials?", a: "The buying guide covers choosing a plan, using a coupon, payment and delivery." },
  { q: "Can I order inside Telegram?", a: "Where available, use Buy on Telegram on a product page to open the store bot. Check its payment options before placing your order." },
];

export const Route = createFileRoute("/")({
  loader: ({ context }) => context.queryClient.ensureQueryData(homeStorefrontOptions()),
  errorComponent: StorefrontError,
  notFoundComponent: StorefrontMissing,
  head: ({ loaderData }) => ({
    meta: [
      ...(!loaderData?.ok ? [{ name: "robots", content: "noindex, follow" }] : []),
      { title: "AI Tools, Software & OTT Subscriptions — Foxy AI Hub" },
      {
        name: "description",
        content: "Compare AI tools, developer software and streaming subscriptions at Foxy AI Hub. Check prices, plan duration and availability before you order.",
      },
      { property: "og:title", content: "AI Tools, Software & OTT Subscriptions — Foxy AI Hub" },
      { property: "og:url", content: BRAND.site + "/" },
      { property: "og:description", content: "Browse digital products, subscriptions and software. Check current availability and see delivery details before you order." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { property: "og:image", content: BRAND_SHARE_IMAGE },
      { name: "twitter:image", content: BRAND_SHARE_IMAGE },
      { name: "twitter:title", content: "Foxy AI Hub — Premium software access" },
      { name: "twitter:description", content: "View plans, prices and availability for digital products and software." },
    ],
    links: loaderData?.ok ? [{ rel: "canonical", href: BRAND.site + "/" }] : [],
    scripts: [
      {
        type: "application/ld+json",
        children: JSON.stringify({
          "@context": "https://schema.org",
          "@graph": [
            { "@type": "OnlineStore", "@id": `${BRAND.site}/#store`, name: BRAND.name, url: BRAND.site, logo: `${BRAND.site}/app-icon-512.png`, image: BRAND_SHARE_IMAGE, description: "AI tools, premium software, productivity and OTT subscriptions with current prices and availability." },
            { "@type": "WebSite", "@id": `${BRAND.site}/#website`, name: BRAND.name, url: BRAND.site, publisher: { "@id": `${BRAND.site}/#store` } },
          ],
        }),
      },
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

const GROUPS = [...STORE_CATEGORIES, MORE_CATEGORY];
/** Keep the full Home selection visible on phones as well as larger screens. Wide PC screens show six per row, so they get four more to keep the rows full. */
const HOME_PRODUCTS = 24;
const HOME_GRID = "grid grid-cols-2 gap-2 sm:gap-4 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 min-[112.5rem]:grid-cols-6 max-[112.5rem]:[&>*:nth-child(n+21)]:hidden";

function Home() {
  const loadSite = useServerFn(publicSiteInfo);
  const catalog = useQuery({ ...homeStorefrontOptions(), initialData: Route.useLoaderData() });
  const homeData = !catalog.isError && catalog.data?.ok ? catalog.data : null;
  const available = homeData !== null;
  const loadFailed = !available || catalog.isError;
  const site = useQuery({ queryKey: ["site-info"], queryFn: () => loadSite() });
  const [selection, setGroup] = useState("all");

  const products = homeData?.cards ?? [];
  const live = useMemo(() => products.filter((p) => p.purchasable), [products]);
  const brands = useMemo(() => comparisonBrands(live), [live]);
  const groups = useMemo(() => GROUPS.map((g) => ({ ...g, count: live.filter((p) => categoryOf(p.name) === g.id).length })).filter((g) => g.count > 0), [live]);
  const featuredFirst = useMemo(() => [...live].sort((a, b) => Number(b.featured) - Number(a.featured)), [live]);
  const group = groups.some(g => g.id === selection) ? selection : "all";
  const filtered = group === "all" ? featuredFirst : featuredFirst.filter(p => categoryOf(p.name) === group);
  const shown = filtered.slice(0, HOME_PRODUCTS);
  // Sliding rows follow the live catalogue: add, rename, restock or remove a product and the rows update.
  const showcase = useMemo(() => animationCatalogue(live).map(p => ({ ...p, liveProductId: p.id })), [live]);
  const promos = useMemo(() => (homeData?.offers ?? []).filter(o => live.some(p => p.id === o.product?.id)), [homeData?.offers, live]);
  const festive = useFestiveOffer();
  // The seasonal hero stands in only when no dated festive offer already owns the hero.
  const seasonState = useSeasonOfferState();
  const seasonHero = seasonState.offer && !festive.live ? seasonState.offer : null;
  // Christmas artwork only for the campaign and dates it was made for; every other state keeps the regular hero.
  const christmasHero = seasonHero && seasonState.christmas ? seasonHero : null;
  const festiveProduct = useMemo(() => (festive.live ? findOfferProduct(products, festive.offer.productName) : null), [festive.live, festive.offer.productName, products]);

  const links = site.data?.links ?? {};
  const methods = homeData?.methods ?? [];
  const reviewMinutes = homeData?.reviewMinutes ?? null;
  const members = site.data?.stats.members ?? null;

  const faqs: FaqItem[] = [
    { q: FAQ_SCHEMA[0]!.q, a: <>{FAQ_SCHEMA[0]!.a} Right now {available ? `${live.length} products are in stock` : "availability could not be checked"}. <Link to="/shop" className="text-primary underline">Explore all offers</Link>.</> },
    { q: FAQ_SCHEMA[1]!.q, a: <>{FAQ_SCHEMA[1]!.a}{methods.length > 0 && <> Current payment methods: {methods.join(", ")}.</>}</> },
    { q: FAQ_SCHEMA[2]!.q, a: FAQ_SCHEMA[2]!.a },
    { q: "How long does delivery take?", a: <>We guarantee delivery within 30 minutes after successful payment confirmation, subject to product availability and order verification. The 30 minutes start when the payment is confirmed, not when a screenshot or reference is submitted. If your order is late, our team contacts you personally and completes the delivery. <Link to="/terms" hash="delivery" className="text-primary underline">Read the delivery policy</Link> or <Link to="/support" className="text-primary underline">contact support</Link> with your order number.</> },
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
        <section aria-labelledby="hero-title" className={`hero-studio relative isolate -mt-20 overflow-hidden pb-8 lg:pb-12 ${christmasHero ? "pt-24" : "season-hero pt-28 sm:pt-32"}`}>
          {christmasHero ? (
            <ChristmasHero offer={christmasHero} />
          ) : (
          <div className="relative">
          {seasonHero && <SeasonScenery className="winter-scenery-hero" />}
          {/* Quiet studio artwork behind the regular hero; only the active theme's picture is requested. */}
          {seasonState.settled && <div aria-hidden="true" className="hero-everyday-art" />}
          <div className="container-page relative">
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
                      <span className="sm:hidden">Premium software.<br />Better value.<br />One place.</span>
                      <span className="hidden sm:inline">Premium software access,<br />better value in one place</span>
                    </>
                  )}
                </h1>
                {seasonHero ? (
                  <p className="body-3 mt-6 max-w-[560px] text-muted-foreground lg:title-2 lg:font-normal">
                    Browse winter offers on digital products and subscriptions. <span className="font-semibold text-foreground">{seasonHero.percent}% off {seasonHero.allProducts ? "every product" : "selected products"} with code {seasonHero.code}.</span>
                  </p>
                ) : festive.live ? (
                  <p className="title-2 mt-6 max-w-[620px] font-normal text-muted-foreground">
                    Browse AI tools, streaming subscriptions and software. Compare plans, prices and availability before you order.
                  </p>
                ) : (
                  <p className="body-3 mt-6 max-w-[540px] text-muted-foreground lg:title-2 lg:font-normal">
                    Browse AI tools, streaming subscriptions and software. Compare plans, prices and availability before you order.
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
          </div>
          )}

          {/* Moving showcase of real products, directly under the hero as before */}
          <div className="relative mt-8 animate-fade-up [animation-delay:300ms] lg:mt-14">
            <ShowcaseMarquee products={showcase} loading={catalog.isLoading} />
            {homeData?.lastSupplierSync && (
              <p className="caption-5 container-page mt-4 flex items-center gap-2 text-muted-foreground">
                <span className="relative inline-flex size-2">
                  <span className="absolute inset-0 rounded-full bg-success animate-glow-ping" />
                  <span className="relative size-2 rounded-full bg-success" />
                </span>
                Stock checked <ClientOnly fallback="recently">{timeAgo(homeData.lastSupplierSync)}</ClientOnly>
              </p>
            )}
          </div>
        </section>

        {/* Live store figures and links to the delivery terms */}
        <TrustStatsBand
          members={members}
          membersError={site.isError}
          inStock={available ? live.length : null}
          reviewMinutes={reviewMinutes}
        />

        {/* SEASONAL SALE — only while the season coupon really works */}
        <SeasonSale />

        {/* ROTATING PRODUCT BANNER — real in-stock products with today's price */}
        {(catalog.isLoading || live.length > 0) && (
          <section aria-labelledby="banner-title" className="container-page py-5 lg:py-8">
            <p className="caption-3 uppercase tracking-wider text-primary">In stock now</p>
            <h2 id="banner-title" className="heading-6 mb-3 mt-1 sm:heading-5">Popular products, ready to order</h2>
            <ProductBanner products={products} offers={promos} loading={catalog.isLoading} />
          </section>
        )}

        {/* AVAILABLE OFFERS */}
        <section id="offers" aria-labelledby="offers-title" className="scroll-mt-32 border-y border-border bg-card py-8 lg:py-12">
          <div className="container-page">
            <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
              <div className="min-w-0">
                <p className="caption-3 uppercase tracking-wider text-primary">{seasonHero ? `${SEASON_OFFER.edition} · in stock` : "Available offers"}</p>
                <h2 id="offers-title" className="heading-5 mt-1 sm:heading-4">AI tools, software and streaming subscriptions</h2>
              </div>
              <Link to="/shop" className="body-5 inline-flex items-center gap-1 rounded-full border border-border px-3 py-2 transition duration-300 hover:bg-muted">
                <MagnifyingGlass size={16} /> Search all products
              </Link>
            </div>

            {brands.length > 0 && (
              <nav aria-label="Compare plans by brand" className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-1">
                <span className="body-6 text-muted-foreground">Compare plans</span>
                {brands.map((brand) => (
                  <Link key={brand.id} to="/shop" search={{ brand: brand.id }} preload={false}
                    className="button-sm inline-flex min-h-9 items-center text-primary underline-offset-4 hover:underline">
                    {brand.label}
                  </Link>
                ))}
              </nav>
            )}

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
              <div role="group" aria-label="Filter offers by category" className="mb-5 flex gap-2 overflow-x-auto pb-2 sm:flex-wrap">
                {[{ id: "all", label: "All offers", count: live.length }, ...groups].map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    aria-pressed={group === g.id}
                    onClick={() => setGroup(g.id)}
                    className={`button-sm inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full border px-3 py-2 transition duration-300 ${ease} active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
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
            ) : loadFailed ? (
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
                  <HomeOfferCard key={p.id} product={p} category={categoryLabel(categoryOf(p.name))} />
                ))}
              </div>
            )}
            {!catalog.isLoading && filtered.length > 20 && (
              <div className="mt-4 flex justify-center">
                <Link to="/shop" search={{ category: group === "all" ? undefined : group }}
                  className="button-sm inline-flex items-center gap-2 rounded-full border border-border bg-background px-4 py-3 transition-colors hover:bg-muted">
                  {group === "all" ? "View all products" : "View category"} <ArrowRight size={14} />
                </Link>
              </div>
            )}
          </div>
        </section>

        {/* WHY + HOW — one slim strip so the products stay the main thing */}
        <section aria-labelledby="why-title" className="container-page py-4">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <p className="caption-3 uppercase tracking-wider text-primary">Why Foxy</p>
            <h2 id="why-title" className="body-6 text-muted-foreground">Know the price before you pay</h2>
          </div>
          <ul className="mt-2 grid grid-cols-2 gap-2 lg:grid-cols-4">
            {[
              { Icon: SquaresFour, title: "All tools in one place" },
              { Icon: MagnifyingGlass, title: "Clear price and stock" },
              { Icon: ShieldCheck, title: "Payments checked by us" },
              { Icon: Lifebuoy, title: "WhatsApp / Telegram help" },
            ].map((b, i) => (
              <li key={b.title} className="flex min-w-0 items-center gap-2 rounded-lg border border-border bg-card p-2">
                <span className={`inline-flex size-6 shrink-0 items-center justify-center rounded-md text-foreground ${["bg-accent", "bg-tint-violet", "bg-tint-green", "bg-tint-amber"][i]}`}>
                  <b.Icon size={14} weight="duotone" />
                </span>
                <span className="caption-3 min-w-0 leading-4">{b.title}</span>
              </li>
            ))}
          </ul>
        </section>

        {/* FESTIVE OFFER (config driven, hidden outside its dates) */}
        {festive.live && <FestiveOfferSection product={festiveProduct} loading={catalog.isLoading} />}

        {/* SUPPORT — small buttons, full details on the Support page */}
        <section aria-labelledby="support-title" className="container-page pb-4">
          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-card p-2 [&_a]:caption-3 [&_a]:px-2 [&_button]:caption-3 [&_button]:px-2">
            <h2 id="support-title" className="caption-3 mr-auto flex items-center gap-2"><Lifebuoy size={14} weight="duotone" className="text-primary" /> Need help?</h2>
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
        <section id="faq" aria-labelledby="faq-title" className="container-page scroll-mt-32 py-4">
          <div className="grid gap-2 lg:grid-cols-[1fr_2fr] lg:gap-4">
            <Reveal>
              <p className="caption-3 uppercase tracking-wider text-primary">FAQ</p>
              <h2 id="faq-title" className="body-6 text-muted-foreground">Answers before you buy</h2>
            </Reveal>
            <Reveal delay={60}>
              <Faq items={faqs} />
            </Reveal>
          </div>
        </section>

        {/* FINAL CTA */}
        <section aria-labelledby="final-title" className="container-page pb-4 pt-2">
          <Reveal className="surface-ink tile-night relative overflow-hidden rounded-xl p-4 text-center">
            <h2 id="final-title" className="title-3 mx-auto max-w-[680px]">Find the software you need.</h2>
            <p className="body-6 mx-auto mt-2 max-w-[680px] text-muted-foreground">Explore the available {BRAND.name} offers and start your order when you are ready.</p>
            <div className="mt-3 flex flex-col items-center gap-2">
              <PrimaryCta live={festive.live} className="button-sm" />
              <p className="caption-3 inline-flex items-center gap-2 text-muted-foreground">
                <CheckCircle size={16} /> You pay only the amount shown on your order, checked by a person.
              </p>
            </div>
          </Reveal>
        </section>
      </main>

      <SiteFooter paymentMethods={methods} />
    </div>
  );
}
