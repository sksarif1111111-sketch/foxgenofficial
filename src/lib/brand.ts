import markPngAsset from "@/assets/foxy-ai-hub-fox-mark.png.asset.json";
import markWinterPngAsset from "@/assets/foxy-ai-hub-fox-mark-winter.png.asset.json";
import artworkAsset from "@/assets/foxy-ai-hub-artwork.webp.asset.json";
import shareAsset from "@/assets/foxy-ai-hub-share.jpg.asset.json";

/**
 * One place for every brand asset.
 * - mark / markWinter: the standalone fox symbol (vector, transparent) for small sizes.
 * - markPng / markWinterPng: the same symbol as a transparent picture, for places that cannot show vectors.
 * - logo: the owner's detailed promotional artwork, for large banners and pictures only.
 * - shareImage: the wide picture shown when a store link is shared.
 */
export const BRAND = {
  name: "Foxy AI Hub",
  short: "Foxy",
  suffix: "AI Hub",
  tagline: "Premium AI tools & software, verified by a real owner.",
  site: "https://foxyaihub.com",
  mark: "/brand/foxy-mark.svg",
  markWinter: "/brand/foxy-mark-winter.svg",
  markPng: markPngAsset.url,
  markWinterPng: markWinterPngAsset.url,
  logo: artworkAsset.url,
  shareImage: shareAsset.url,
} as const;

/** Absolute address of the share picture, as link previews require. */
export const BRAND_SHARE_IMAGE = `${BRAND.site}${BRAND.shareImage}`;
