import { db, getSettings } from "@/lib/hub.server";
import { resolveInrRate } from "@/lib/currency";
import { offerIsLive, sortOffers } from "@/lib/offers";
import type { PublicOffer } from "@/lib/offers.functions";
import { shopProductRows, toCatalogProduct, type ShopProduct } from "@/lib/shop.server";

/** Live offers with their linked product checked against the website listing. Pass rows already read for this request to avoid a second catalogue read. */
export async function livePublicOffers(rows?: ShopProduct[]): Promise<PublicOffer[]> {
  const { data, error } = await db.from("store_offers").select("*").eq("status", "active").limit(100);
  if (error) throw new Error("Offers are temporarily unavailable.");
  const live = sortOffers((data ?? []).filter((o) => offerIsLive(o)));
  if (!live.length) return [];
  const listed = rows ?? (await shopProductRows("website", resolveInrRate((await getSettings())["inr_per_usd"] ?? 100)));
  const products = new Map(listed.map((p) => [p.id, toCatalogProduct(p)]));
  const offers: PublicOffer[] = [];
  for (const o of live) {
    const p = o.product_id ? products.get(o.product_id) : undefined;
    if (o.product_id && !p) continue; // linked product is unpublished or archived
    offers.push({
      id: o.id,
      title: o.title,
      headline: o.headline,
      description: o.description,
      image_url: o.image_url,
      badge: o.badge,
      cta_text: o.cta_text,
      cta_url: o.cta_url,
      ends_at: o.ends_at,
      featured: o.featured,
      source: o.source,
      product: p
        ? {
            id: p.id,
            name: p.name,
            logo_url: p.logo_url,
            emoji: p.emoji,
            image_url: p.image_url,
            price_usdt: p.price_usdt,
            price_inr: p.price_inr,
            purchasable: p.purchasable,
            availability: p.availability,
            duration_label: p.duration_label,
          }
        : null,
    });
  }
  return offers;
}
