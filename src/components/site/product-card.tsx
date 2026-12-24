import { useState } from "react";
import { AddToCart } from "./store-cart";
import { Link } from "@tanstack/react-router";
import type { ShopCatalog } from "@/lib/shop.functions";
import type { ProductCardData } from "@/lib/storefront.functions";
import { ProductLogo } from "@/components/site/product-logo";
import { Button } from "@/components/ui/button";
import { cleanProductText } from "@/lib/product-content";
import { useCurrency } from "@/components/site/currency-provider";

export type CatalogProduct = ShopCatalog["products"][number];

export function StockPill({ product }: { product: Pick<ProductCardData, "purchasable" | "availability"> }) {
  const tone = product.purchasable
    ? "bg-success/10 text-success"
    : product.availability === "coming_soon"
      ? "bg-warning/15 text-warning-foreground"
      : "bg-muted text-muted-foreground";
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[11px] font-medium sm:gap-1.5 sm:px-2 sm:text-[11px] ${tone}`}>
      <span className="size-1 rounded-full bg-current sm:size-1.5" />
      {product.purchasable ? "In stock" : product.availability === "coming_soon" ? "Coming soon" : "Sold out"}
    </span>
  );
}

/** Country-aware display only; the payment method still determines the charged currency. */
export function PriceTag({ product, size = "md" }: { product: Pick<ProductCardData, "price_usdt" | "price_inr">; size?: "md" | "lg" }) {
  const { currency, priceParts } = useCurrency();
  const parts = priceParts(product, currency);
  if (!parts) return <span className="text-sm font-medium text-muted-foreground">Price on request</span>;
  return (
    <span className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-1">
      <span className={`font-display font-bold tabular-nums ${size === "lg" ? "heading-5 sm:heading-3" : "title-4 sm:title-1"}`}>
        {parts.primary}
      </span>
      {parts.secondary && <span className="text-[10px] text-muted-foreground sm:text-xs">{parts.secondary}</span>}
    </span>
  );
}

/** Shared catalogue card with the existing product details and checkout destinations. */
export function ProductCard({ product, onOpen }: { product: ProductCardData; onOpen?: () => void; footnote?: string; ribbon?: string }) {
  const { currency, priceParts } = useCurrency();
  const parts = priceParts(product, currency);
  const [failedImage, setFailedImage] = useState<string | null>(null);
  const body = (
    <>
      <div className="catalog-card-image">
        {product.image_url && failedImage !== product.image_url ? (
          <img src={product.image_url} alt="" onError={() => setFailedImage(product.image_url)} loading="lazy" decoding="async" className="h-full w-full object-contain" />
        ) : (
          <ProductLogo name={cleanProductText(product.name)} logoUrl={product.logo_url} emoji={null} size="lg" />
        )}
      </div>
      <div className="catalog-card-content">
        <div><StockPill product={product} /></div>
        <h3 className="catalog-card-name">{cleanProductText(product.name)}</h3>
        <div className="catalog-card-price">
          {!parts ? <span className="caption-3 text-muted-foreground">Price on request</span> : (
            <>
              <span className="catalog-card-amount">{parts.primary}</span>
              {parts.secondary && <span className="caption-4 text-muted-foreground">{parts.secondary}</span>}
            </>
          )}
        </div>
      </div>
    </>
  );
  return <article className="catalog-card" data-robot-point="">
    {onOpen ? <Button variant="ghost" onClick={onOpen} className="contents">{body}</Button> : <Link to="/product/$productId" params={{ productId: product.id }} className="contents">{body}</Link>}
    {product.purchasable && (
      <div data-robot-avoid="" className="flex items-center gap-1.5 px-0.5 pb-1 sm:gap-2 sm:px-2 sm:pb-2">
        <AddToCart product={product} compact />
        <Button asChild className="h-11 min-w-0 flex-1 px-2"><Link to="/shop" search={{ product: product.id, buy: true }} aria-label={"Buy " + cleanProductText(product.name)}>Buy</Link></Button>
      </div>
    )}
  </article>;
}
