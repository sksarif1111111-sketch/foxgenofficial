import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { ArrowLeft, CaretRight, Package, ShieldCheck, Star } from "@phosphor-icons/react/dist/ssr";
import { shopProductDetail } from "@/lib/shop.functions";
import { SiteNav } from "@/components/site/site-nav";
import { SeasonCode, useSeasonOffer } from "@/components/site/season";
import { SiteFooter } from "@/components/site/site-footer";
import { ProductImage, ProductShare } from "@/components/site/product-media";
import { AddToCart } from "@/components/site/store-cart";
import { PriceTag, ProductCard, StockPill } from "@/components/site/product-card";
import { categoryLabel, categoryOf } from "@/lib/store-categories";
import { Button } from "@/components/ui/button";
import { ProductDocumentation } from "@/components/site/product-documentation";
import { cleanProductText, productSections, deliveryMethodLabel } from "@/lib/product-content";
import { BRAND, BRAND_SHARE_IMAGE } from "@/lib/brand";
import { absoluteImage, jsonLdScript, productJsonLd, productSearchText } from "@/lib/product-seo";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { publicSiteInfo } from "@/lib/site.functions";
import { TelegramLogo } from "@phosphor-icons/react/dist/ssr";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const Route = createFileRoute("/product/$productId")({
  loader: async ({ params }) => {
    if (!UUID.test(params.productId)) throw notFound();
    const detail = await shopProductDetail({ data: { id: params.productId } });
    if (!detail) throw notFound();
    return detail;
  },
  head: ({ loaderData }) => {
    const p = loaderData?.product;
    const name = cleanProductText(p?.name);
    const duration = cleanProductText(p?.duration_label) || null;
    const summary = cleanProductText(p?.short_description) || null;
    const { title, description } = p
      ? productSearchText({ name, duration, description: summary, storeName: BRAND.name })
      : { title: `Product unavailable — ${BRAND.name}`, description: "This product is not available." };
    const image = absoluteImage(BRAND.site, p?.image_url ?? null) ?? absoluteImage(BRAND.site, p?.logo_url ?? null);
    const meta = [
      { title },
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:type", content: "product" },
      { name: "twitter:card", content: "summary_large_image" },
    ];
    if (!p) meta.push({ name: "robots", content: "noindex" });
    if (!p) return { meta };
    const url = `${BRAND.site}/product/${p.id}`;
    meta.push(
      { property: "og:url", content: url },
      { property: "og:image", content: image ?? BRAND_SHARE_IMAGE },
      { name: "twitter:image", content: image ?? BRAND_SHARE_IMAGE },
    );
    const category = categoryOf(p.name);
    const graph = productJsonLd({
      site: BRAND.site, storeName: BRAND.name, id: p.id, name, description: summary,
      image, duration, category: { id: category, label: categoryLabel(category) },
      rating: loaderData.stats ? { average: loaderData.stats.ratingAvg, count: loaderData.stats.ratingCount } : null,
    });
    return {
      meta,
      links: [{ rel: "canonical", href: url }],
      scripts: [{ type: "application/ld+json", children: jsonLdScript(graph) }],
    };
  },
  errorComponent: ProductError,
  notFoundComponent: ProductMissing,
  component: ProductPage,
});

function ProductError({ reset }: { reset: () => void }) {
  return <div className="min-h-screen bg-background"><SiteNav /><main className="container-page py-16"><h1 className="heading-5">This product could not be loaded</h1><p className="body-5 mt-4 text-muted-foreground">Please try again.</p><Button className="mt-6" onClick={() => { window.location.reload(); reset(); }}>Try again</Button></main><SiteFooter /></div>;
}

function ProductMissing() {
  return (
    <div className="min-h-screen bg-background">
      <SiteNav />
      <main id="main" className="container-page flex flex-col items-center py-24 text-center">
        <Package className="size-12 text-muted-foreground" />
        <h1 className="heading-5 mt-5">This product isn't available</h1>
        <p className="body-5 mt-2 max-w-md text-muted-foreground">It may have been removed or is no longer listed. Browse the store for current offers.</p>
        <Button asChild className="mt-8"><Link to="/shop"><ArrowLeft /> Back to the shop</Link></Button>
      </main>
      <SiteFooter />
    </div>
  );
}

function ProductPage() {
  const { product: p, related, methods, reviewMinutes, stats } = Route.useLoaderData();
  const category = categoryOf(p.name);
  const name = cleanProductText(p.name);
  const summary = cleanProductText(p.short_description);
  // These fields already appear next to the price. Preserve every authored section.
  const sections = productSections({ ...p, duration_label: null, delivery_time: null, warranty_label: null });
  const delivery = deliveryMethodLabel(p.delivery_method);
  if (delivery) {
    const configured = sections.find(s => s.id === "delivery");
    const information = `## Delivery method\n${delivery}\n\nYour order is confirmed after the payment is checked.\n\nDelivery is guaranteed within 30 minutes after successful payment confirmation, subject to product availability and order verification.`;
    if (configured) configured.text += `\n\n${information}`;
    else sections.push({ id: "delivery", title: "Delivery information", text: information });
  }
  if (p.tutorial_url && /^https?:\/\//.test(p.tutorial_url) && !sections.some(s => s.id === "activation")) {
    sections.push({ id: "activation", title: "Activation guide", text: "" });
  }
  const order = ["overview", "how", "activation", "delivery", "warranty", "terms"];
  sections.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));

  const purchase = p.purchasable ? (
    <Button asChild className="h-12 w-full rounded-lg shadow-ember"><Link to="/shop" search={{ product: p.id, buy: true }}>Buy now</Link></Button>
  ) : (
    <Button disabled className="h-12 w-full rounded-lg">{p.availability === "coming_soon" ? "Coming soon" : p.price_usdt === null ? "Price on request" : "Currently sold out"}</Button>
  );

  return (
    <div className="min-h-screen bg-background text-foreground">
      <SiteNav />
      <div className="border-b border-border bg-card">
        <nav aria-label="Breadcrumb" className="container-page flex min-w-0 items-center gap-2 py-4 caption-4 text-muted-foreground">
          <Link to="/shop" className="shrink-0 hover:text-primary">Shop</Link><CaretRight className="size-3 shrink-0" />
          <Link to="/shop" search={{ category }} className="shrink-0 hover:text-primary">{categoryLabel(category)}</Link>
          <CaretRight className="size-3 shrink-0" /><span className="min-w-0 truncate text-foreground">{name}</span>
        </nav>
      </div>
      <main id="main" className="container-page py-4 sm:py-8">
        <div className="grid min-w-0 items-start gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:gap-10 lg:gap-12">
          <div className="min-w-0 md:sticky md:top-32">
            <ProductImage key={p.id} name={name} image={p.image_url} logo={p.logo_url} />
          </div>
          <div className="min-w-0" data-robot-point="">
            <div data-robot-avoid="" className="flex flex-wrap items-center gap-2">
              <StockPill product={p} />
              {p.purchasable && p.stock_label.includes("available") && <span className="caption-3 text-muted-foreground">{cleanProductText(p.stock_label).replace(/^In stock\s*—\s*/i, "")}</span>}
              <ProductShare key={p.id} id={p.id} name={name} />
            </div>
            <h1 data-robot-avoid="" className="heading-5 mt-2 [overflow-wrap:anywhere] sm:heading-4">{name}</h1>
            {stats && (stats.sold > 0 || stats.ratingCount > 0) && (
              <div className="body-6 mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-muted-foreground">
                {stats.ratingCount > 0 && stats.ratingAvg !== null && Number.isFinite(stats.ratingAvg) &&
                  <span className="inline-flex items-center gap-1.5"><Star weight="fill" className="text-warning" aria-hidden="true" /><strong className="text-foreground">{stats.ratingAvg.toFixed(1)}/5</strong> {stats.ratingCount} {stats.ratingCount === 1 ? "rating" : "ratings"}</span>}
                {stats.sold > 0 && <span>{stats.sold} sold</span>}
              </div>
            )}
            <div data-robot-avoid="" className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1">
              <PriceTag product={p} size="lg" />
              {p.duration_label && <span className="body-6 text-muted-foreground">{cleanProductText(p.duration_label)}</span>}
            </div>
            {summary && summary !== name && <p className="body-5 mt-3 whitespace-pre-line [overflow-wrap:anywhere] text-muted-foreground">{summary}</p>}
            <QuickFacts facts={[["Warranty", p.warranty_label], ["Activation", p.activation_method?.replace(/_/g, " ")], ["Delivery", delivery], ["Delivery time", p.delivery_time]]} />
            <div className="mt-5 hidden gap-3 sm:grid sm:grid-cols-2" data-robot-avoid="">
              {p.purchasable && <AddToCart product={p} />}
              {purchase}
            </div>
            {p.purchasable && <BuyOnTelegram productId={p.id} />}
            {p.purchasable && <SeasonNote />}
            <p className="body-6 mt-4 flex items-start gap-2 text-muted-foreground"><ShieldCheck className="mt-0.5 size-4 shrink-0" />Payment is checked before delivery.</p>
            {methods.length > 0 && <p className="body-6 mt-2 text-muted-foreground">Pay with {methods.map(cleanProductText).join(", ")}</p>}
            {reviewMinutes > 0 && <p className="body-6 mt-1 text-muted-foreground">Payment review usually takes {reviewMinutes} {reviewMinutes === 1 ? "minute" : "minutes"}.</p>}
            <div data-robot-avoid="" className="button-sm mt-3 flex flex-wrap gap-x-5 text-primary">
              <Link to="/support" className="inline-flex min-h-11 items-center hover:underline">Contact support</Link>
              <Link to="/" hash="faq" className="inline-flex min-h-11 items-center hover:underline">FAQs</Link>
              <Link to="/terms" hash="delivery" className="inline-flex min-h-11 items-center hover:underline">Delivery policy</Link>
              <Link to="/terms" hash="refunds" className="inline-flex min-h-11 items-center hover:underline">Refund policy</Link>
            </div>
          </div>
        </div>
        <ProductDocumentation sections={sections} tutorialUrl={p.tutorial_url} />
        {related.length > 0 && <section className="mt-10 border-t border-border pt-8 sm:mt-16"><div className="mb-6 flex items-center justify-between gap-4"><h2 className="heading-6">You may also like</h2><Button asChild variant="ghost" size="sm"><Link to="/shop" search={{ category }}>View all</Link></Button></div><div className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">{related.map(r => <ProductCard key={r.id} product={r} />)}</div></section>}
      </main>
      <div className="product-mobile-purchase" data-robot-floor="" data-robot-avoid="">
        <div className="container-page">
          <div className="mb-2 flex items-center justify-between gap-3">
            <span className="caption-3 min-w-0 truncate text-muted-foreground">{name}</span>
            <div className="shrink-0"><PriceTag product={p} /></div>
          </div>
          <div className={p.purchasable ? "grid grid-cols-2 gap-2" : ""}>
            {p.purchasable && <AddToCart product={p} />}
            {purchase}
          </div>
        </div>
      </div>
      <div className="pb-[calc(8rem+env(safe-area-inset-bottom))] sm:pb-0"><SiteFooter paymentMethods={methods} /></div>
    </div>
  );
}

/** Opens this exact product in the store's Telegram bot via /start prod_<id>. */
function BuyOnTelegram({ productId }: { productId: string }) {
  const load = useServerFn(publicSiteInfo);
  const { data } = useQuery({ queryKey: ["site-info"], queryFn: () => load() });
  const bot = data?.links.bot_username?.replace(/^@/, "");
  if (!bot || !/^[A-Za-z0-9_]{5,32}$/.test(bot)) return null;
  return <a data-robot-avoid="" href={`https://t.me/${bot}?start=prod_${productId}`} target="_blank" rel="noreferrer" className="mt-3 inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg border border-border text-sm font-semibold hover:bg-card"><TelegramLogo size={18} className="text-primary" />Buy on Telegram</a>;
}

/** Product details (duration, warranty, delivery) shown only when the product has the value. */
function QuickFacts({ facts }: { facts: Array<[string, string | null | undefined]> }) {
  const shown = facts.filter((f): f is [string, string] => !!f[1] && !!cleanProductText(f[1]));
  if (!shown.length) return null;
  return (
    <dl className="body-6 mt-5 space-y-2.5 border-y border-border py-4">
      {shown.map(([label, value]) => (
        <div key={label} className="grid grid-cols-[minmax(6rem,32%)_1fr] gap-3">
          <dt className="text-muted-foreground">{label}</dt>
          <dd className="min-w-0 font-medium [overflow-wrap:anywhere]">{cleanProductText(value)}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Seasonal coupon reminder; shown only when the coupon covers every product, so this product is surely included. */
function SeasonNote() {
  const offer = useSeasonOffer();
  return offer?.allProducts ? (
    <aside className="mt-4">
      <p className="body-6 mb-2">Save {offer.percent}% with this coupon at checkout</p>
      <SeasonCode code={offer.code} className="product-coupon" />
    </aside>
  ) : null;
}
