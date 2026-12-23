import logoSmallAsset from "@/assets/foxy-bag-logo-256.webp.asset.json";
import logoAsset from "@/assets/foxy-bag-logo-1024.webp.asset.json";
import footerArtAsset from "@/assets/foxy-ai-hub-logo-1024.webp.asset.json";
import shareAsset from "@/assets/foxy-ai-hub-share.jpg.asset.json";

/**
 * One place for every brand asset. The logo is the owner's own picture, never redrawn.
 * - mark: the owner's logo in a small rendition, for icons up to about 120px.
 * - logo: the same logo in full detail, for large pictures and banners.
 * - footerArt: the owner's large round store picture preserved at the bottom of the site.
 * - shareImage: the wide picture shown when a store link is shared.
 */
export const BRAND = {
  name: "Foxy AI Hub",
  short: "Foxy",
  suffix: "AI Hub",
  tagline: "Premium AI tools & software, verified by a real owner.",
  site: "https://foxyaihub.com",
  mark: logoSmallAsset.url,
  logo: logoAsset.url,
  footerArt: footerArtAsset.url,
  shareImage: shareAsset.url,
} as const;

/** Absolute address of the share picture, as link previews require. */
export const BRAND_SHARE_IMAGE = `${BRAND.site}${BRAND.shareImage}`;
