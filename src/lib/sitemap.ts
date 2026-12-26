import { brandListing } from "./brand-listings";
import { MORE_CATEGORY, STORE_CATEGORIES } from "./store-categories";

/** Sitemap content: the fixed public pages, populated category listings and every website-listed product. Private, account, admin and API paths are never listed. */
export const SITEMAP_STATIC_PATHS = ["/", "/shop", "/offers", "/extension", "/tutorials", "/support", "/terms", "/privacy"] as const;
export const SITEMAP_MAX_URLS = 50_000;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CATEGORIES = new Set<string>([...STORE_CATEGORIES, MORE_CATEGORY].map((c) => c.id));

export function sitemapPaths(input: { productIds: readonly string[]; brands?: ReadonlyArray<{ id: string }>; categories: ReadonlyArray<{ id: string; count: number }> }): string[] {
  const paths = new Set<string>(SITEMAP_STATIC_PATHS);
  for (const c of input.categories) if (c.count > 0 && CATEGORIES.has(c.id)) paths.add(`/shop?category=${c.id}`);
  for (const { id } of input.brands ?? []) if (brandListing(id)) paths.add(`/shop?brand=${id}`);
  for (const id of input.productIds) if (UUID.test(id)) paths.add(`/product/${id.toLowerCase()}`);
  if (paths.size > SITEMAP_MAX_URLS) throw new Error("sitemap_requires_index");
  return [...paths];
}

const escapeXml = (value: string) => value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[c] ?? c);

export function sitemapXml(site: string, paths: readonly string[]): string {
  if (!/^https:\/\/[a-z0-9.-]+$/.test(site)) throw new Error("sitemap_site_invalid");
  if (!paths.length) throw new Error("sitemap_empty");
  const urls = paths.map((path) => {
    if (!path.startsWith("/") || path.startsWith("//")) throw new Error("sitemap_path_invalid");
    return `  <url><loc>${escapeXml(site + path)}</loc></url>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>\n`;
}
