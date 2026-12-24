# Part 4 preview completion report

## Result
Supplied `product-stage.webp` appears only beneath the existing official logo/initial fallback when product artwork is absent or fails. Home and Shop use the shared card, product detail uses the same 4:3 stage, and the banner uses a bounded 4:3 slot rather than stretching the plate. Real artwork remains first, with the existing detail viewer, zoom and sharing.

Support and Tutorials have one small supplied guide accent each. Rewards has a year-round gift accent and the public heading “Foxy AI Hub Rewards Hub”; configured campaign names still win on the signed-in dashboard. Black backgrounds were removed locally only from edge-connected background pixels. No new imagery was generated.

Prices, stock, product content, quantities, filtering, SEO metadata, account logic, coupons, payment, reward values, backend data and Admin settings were not edited. Parts 1–3 remain in place. Nothing was published or installed.

## Changed files
- `public/images/foxy/{product-stage,support-guide,rewards-gift}.webp`
- `src/components/site/product-stage.tsx`: reusable fallback plate.
- `src/components/site/{product-card,product-media,product-banner}.tsx`: fallback-only integration, banner image failure tracking, protected prices/CTAs.
- `src/components/site/store-cart.tsx`: quantity/price avoidance marker only.
- `src/routes/{support,tutorials,hub}.tsx`: small decorative accents and public Rewards heading.
- `src/components/site/assistant-robot.tsx`, `src/lib/robot-motion.ts` and its test: reuse existing scan, include speech rectangle checks, dock compact control in clear space, stop roaming while clearance is required. Open dialogs hide both full and compact assistant; closed mobile navigation does not.
- `src/styles.css`: stage, accents, 4:3 card frame, open-dialog visibility.
- Roadmap and owner preference memory updated.

## Checks run and passed
- Support, Tutorials, public Hub and Shop at 320 / 390 / 768 / 1024 / 1440 px in light and dark themes. Correct single secondary accent, no cross-route illustration requests, no horizontal overflow.
- Shop search via Enter and existing low-price sort; live mixed product cards and fallback screenshots.
- CapCut detail fallback, share dialog with correct product URL, Add to cart, quantity 1→2, Continue shopping, Buy → existing signed-out account dialog. No order submitted.
- Network fixtures, not live data edits: real artwork → no detail plate and full-image zoom works; failed artwork → plate; unknown brand and very long name → initial U and no overflow; sold-out → disabled purchase; blocked artwork → usable detail.
- Assistant with a full-width protected bottom control → accessible compact 44px button docks above it. Normal assistant returns after removing the fixture.
- 200% CSS zoom on Support, Tutorials and public Hub; keyboard focus reaches controls.
- Previous account checks: six widths in both themes, one form and correct image, signup/recovery/password visibility; mocked account error/reset/verification; Shop sign-in entry, tab containment, simulated short mobile keyboard and blocked-image states.
- Previous seasonal fixtures: long coupon, selected product wording, expired offer, blocked art, pending/offline/retry with supplier cards preserved, expiry while popup is open. A stale hardcoded supplier product name in the temporary test was replaced with the current observed name; app behavior was unchanged.
- 50 tests / 259 assertions passed across robot-motion, product-banner, customer-auth.policy, season-offer, festive-offer, store-cart and shop-listing.
- Latest platform build entry after application changes: build OK. No independent full production build was run.

## Screenshots
Before: `/tmp/browser/p4/before-support.png`, `before-hub.png`.
After: `/tmp/browser/p4/support-1440-light.png`, `support-390-dark.png`, `tutorials-390-light.png`, `hub-390-light.png`, `stage-390-dark.png`, `detail-stage.png`, `fixture-real.png`, `fixture-failed.png`, `fixture-unknown.png`, `fixture-blocked.png`, `zoom-support.png`, `assistant-compact.png`.
These are session-local screenshots, not published assets.

## Limits and observations
- No real sign-in, signed-in Hub/rewards redemption, payment submission, physical phone keyboard, or full browser-native 200% zoom matrix was exercised.
- Intrinsic illustration dimensions reserve space, but cumulative layout shift and total production download cost were not measured. Secondary-route isolation was checked; a complete duplicate-download audit of all product images was not performed.
- Speech overlap detection was added; an actual timed speech-bubble overlap scenario was not separately exercised.
- The existing Lovable Unlimited Extension cart button is disabled by its current quantity bounds. This presentation phase did not change quantity rules; the successful cart check used CapCut instead.
- No changes were made to the earlier confirmed 10% sale headline or to the seasonal Home robot decision.

## Reverting presentation only
The pre-Part-4 baseline is commit `d552f9f`. Restore the listed presentation files and robot-motion helper/test from that baseline and remove the new product-stage component/three images, without touching any database, account, payment, SEO or earlier-phase files. Do not roll the entire project back, which would discard unrelated later work.
