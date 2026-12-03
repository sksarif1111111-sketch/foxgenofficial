/** Rules for the rotating product banner: only products a buyer can order right now, admin offers first. */
export type BannerProductLike = { id: string; purchasable: boolean; featured: boolean };
export type BannerOfferLike = { id: string; title: string; badge: string | null; product: { id: string } | null };
export type BannerSlide<P> = { key: string; product: P; headline: string | null; badge: string | null };

export function bannerSlides<P extends BannerProductLike>(products: P[], offers: BannerOfferLike[] = [], limit = 8): Array<BannerSlide<P>> {
  const live = new Map(products.filter((p) => p.purchasable).map((p) => [p.id, p]));
  const slides: Array<BannerSlide<P>> = [];
  const used = new Set<string>();
  for (const offer of offers) {
    const product = offer.product ? live.get(offer.product.id) : undefined;
    if (!product || used.has(product.id)) continue;
    used.add(product.id);
    slides.push({ key: `offer-${offer.id}`, product, headline: offer.title, badge: offer.badge });
  }
  const rest = [...live.values()].filter((p) => !used.has(p.id)).sort((a, b) => Number(b.featured) - Number(a.featured));
  for (const product of rest) slides.push({ key: `product-${product.id}`, product, headline: null, badge: null });
  return slides.slice(0, limit);
}
