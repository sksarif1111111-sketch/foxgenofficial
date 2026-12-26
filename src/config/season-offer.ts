/**
 * The seasonal campaign shown across the storefront.
 *
 * Everything seasonal (entry poster, top bar, hero, sale sections, banner badges, snowfall,
 * mascot greetings) only appears while the coupon named here is switched on and inside its
 * dates in Admin → Coupons; the percentage and end date shown always come from that coupon.
 * To change season, edit the wording and coupon code here. No other code change is needed.
 */
export const SEASON_OFFER = {
  name: "Winter Offer",
  couponCode: "FOXYWINTER10",
  /** Names the look in src/styles.css (html[data-season="winter"]). */
  theme: "winter",
  edition: "Winter Edition",
  headline: "Hot Winter Offer",
  /** Entry pop-up wording outside any special artwork period. */
  popupTitle: "Winter Sale",
  popupEyebrow: "Cold season, warm savings",
  tagline: "Cold Season. Hot Deals.",
  heroText: "Discover exclusive winter offers on Lovable, ChatGPT, Gemini, premium AI tools and professional software.",
  dealsCta: "Explore winter deals",
  saleTitle: "The Big Winter Sale",
  saleText: "Your favorite premium AI tools. Special seasonal savings.",
  /** The owner's advertised winter coupon range for the sale headline; each coupon is run from Admin → Coupons. Set to null to show only the live coupon's percentage. */
  saleRange: { from: 10, to: 20 } as { from: number; to: number } | null,
  saleCta: "Shop winter deals",
  barLines: ["Cold Season. Hot Deals.", "Winter special sale", "Unlock exclusive winter savings", "Your favorite AI tools at special winter prices"],
  bannerBadges: ["Hot winter offer", "Winter special deal", "Winter mega sale", "Exclusive winter offer", "Festive savings", "Winter software sale", "Limited time winter deals", "Premium AI winter offers", "Cold season. Hot deals."],
  footerGreeting: "Warm wishes and hot deals from Foxy AI Hub.",
  greetings: ["Happy winter! How can I help you? ❄️", "Looking for a hot winter deal?", "Let me help you find the best winter offers!", "Stay warm and enjoy exclusive savings!"],
} as const;

/**
 * Christmas artwork (snow globe hero and the matching sale pictures). Presentation only: it never
 * switches a coupon on or extends it. It shows only for the campaign named here, inside these dates,
 * and never past the coupon's own end; any other campaign keeps the regular artwork.
 */
export const CHRISTMAS_CREATIVE = {
  campaign: SEASON_OFFER.name,
  label: "Christmas Sale",
  /** Entry pop-up wording while this artwork shows; the regular campaign wording returns afterwards. */
  edition: "Christmas Edition",
  popupEyebrow: "A little Christmas magic",
  showFrom: "2026-12-24T00:00:00+05:30",
  showUntil: "2027-01-01T00:00:00+05:30",
} as const;
