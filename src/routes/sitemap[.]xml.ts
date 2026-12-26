import { createFileRoute } from "@tanstack/react-router";
import { BRAND } from "@/lib/brand";
import { sitemapPaths, sitemapXml } from "@/lib/sitemap";

/** Live sitemap: uses the same website listing rule as Shop and product pages. A failed catalogue read answers 503, never an empty or partial success. */
export const Route = createFileRoute("/sitemap.xml")({
  server: {
    handlers: {
      GET: async () => {
        try {
          const { shopProductRows, LISTING_COLUMNS } = await import("@/lib/shop.server");
          const { categoryCounts } = await import("@/lib/shop-listing");
          const { comparisonBrands } = await import("@/lib/brand-listings");
          const rows = await shopProductRows("website", undefined, LISTING_COLUMNS);
          const xml = sitemapXml(BRAND.site, sitemapPaths({ productIds: rows.map((p) => p.id), categories: categoryCounts(rows), brands: comparisonBrands(rows) }));
          return new Response(xml, { headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=600" } });
        } catch (error) {
          console.error("sitemap unavailable", error instanceof Error ? error.message : "unknown");
          return new Response("Sitemap temporarily unavailable", { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", "Retry-After": "300" } });
        }
      },
    },
  },
});
