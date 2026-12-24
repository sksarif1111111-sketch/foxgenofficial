import { normalizeCouponCode } from "@/lib/coupons";

export type SeasonCouponRow = {
  code: string; aliases: string[] | null; discount_type: string; value: number | string; active: boolean;
  starts_at: string | null; ends_at: string | null; product_ids: string[] | null; channels: string[] | null;
};
export type SeasonOffer = { name: string; code: string; percent: number; endsAt: string | null; allProducts: boolean };

/**
 * The seasonal poster may only advertise a discount that checkout will really give:
 * the named coupon must be on, inside its dates, a percentage, and usable on the website.
 */
export function liveSeasonOffer(rows: SeasonCouponRow[], name: string, couponCode: string, now = new Date()): SeasonOffer | null {
  const wanted = normalizeCouponCode(couponCode);
  const coupon = rows.find((row) => normalizeCouponCode(row.code) === wanted || (row.aliases ?? []).some((alias) => normalizeCouponCode(alias) === wanted));
  if (!coupon || !coupon.active || coupon.discount_type !== "percent") return null;
  if (!(coupon.channels ?? []).includes("website")) return null;
  if (coupon.starts_at && new Date(coupon.starts_at) > now) return null;
  if (coupon.ends_at && new Date(coupon.ends_at) <= now) return null;
  const percent = Number(coupon.value);
  if (!Number.isFinite(percent) || percent <= 0 || percent > 100) return null;
  return { name, code: coupon.code, percent, endsAt: coupon.ends_at, allProducts: (coupon.product_ids ?? []).length === 0 };
}

/** The poster interrupts a visitor once per browser session, on storefront pages only. */
export function seasonPosterPath(pathname: string): boolean {
  return !/^\/(admin|admin-access|hub|hub-admin|login|auth|reset-password|api|lovable)(\/|$)/.test(pathname);
}

/**
 * Seasonal wording on a product banner. Only an offer that covers every product may label a
 * product slide, so a product outside the coupon is never presented as discounted.
 */
export function seasonBannerBadge(offer: Pick<SeasonOffer, "allProducts"> | null, index: number, badges: readonly string[]): string | null {
  if (!offer || !offer.allProducts || badges.length === 0) return null;
  return badges[index % badges.length] ?? null;
}

/** Milliseconds left on the offer, or null when it has no end date or has already ended. */
export function seasonTimeLeft(endsAt: string | null, now: number): number | null {
  if (!endsAt) return null;
  const left = Date.parse(endsAt) - now;
  return Number.isFinite(left) && left > 0 ? left : null;
}

/** Sale headline figure: the owner's advertised coupon range, or the live coupon's percentage when no valid range is set. */
export function seasonSavingsLabel(percent: number, range: { from: number; to: number } | null): string {
  if (range && range.from > 0 && range.to > range.from && range.to <= 100) return `${range.from}% to ${range.to}% off`;
  return `${percent}% off`;
}

export type SeasonCreative = { campaign: string; showFrom: string; showUntil: string };

/**
 * Whether a campaign's special artwork may show: the live offer must be that campaign, the moment must be
 * inside the artwork's dates, and the coupon must not have ended. Display only; never validates a coupon.
 */
export function seasonCreativeLive(offer: Pick<SeasonOffer, "name" | "endsAt"> | null, creative: SeasonCreative, now: number): boolean {
  if (!offer || offer.name !== creative.campaign) return false;
  const from = Date.parse(creative.showFrom);
  const until = Date.parse(creative.showUntil);
  if (!Number.isFinite(from) || !Number.isFinite(until) || now < from || now >= until) return false;
  if (offer.endsAt) {
    const end = Date.parse(offer.endsAt);
    if (!Number.isFinite(end) || now >= end) return false;
  }
  return true;
}

/** Confirm a global empty state only after both promotion sources have succeeded. */
export function promotionEmptyState({ coupon, deals, pending, error }: { coupon: boolean; deals: number | null; pending: boolean; error: boolean }): "additional" | "unconfirmed" | "empty" {
  if (coupon || (deals !== null && deals > 0)) return "additional";
  return pending || error || deals === null ? "unconfirmed" : "empty";
}
