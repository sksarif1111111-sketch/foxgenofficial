# Christmas presentation — Part 2

Preview only. Part 1 remains intact, including removal of the Home robot scene during Christmas. No publication, package, API, database, coupon, inventory, checkout, authentication, payment or SEO metadata changes.

## Changed files
- `public/images/foxy/christmas-sale.webp`: owner's gifts picture, converted without generating replacement art.
- `src/components/site/season.tsx`: shared Christmas sale panel on Home and Offers; cached seasonal loading/error/retry status; full selectable coupon code; 44px Copy control with success/failure feedback. Other campaigns retain existing presentation. The navigation announcement has no photo.
- `src/components/site/season-offer-poster.tsx`: same existing poster, 90dvh cap. Original decorative scenery remains because christmas-popup was not supplied, as agreed.
- `src/routes/offers.tsx`: plain introduction, correct empty messaging, seasonal retry and preservation of working deal cards during a seasonal failure.
- `src/styles.css`: scoped sale layout, coupon wrapping, popup safe-area and short-height styles.
- `src/lib/season-offer.ts` and its test: presentation-only empty-state selector and tests.
- `roadmap.md`: Part 2 status.

The owner confirmed 10%, not the previous 10%–20% range. Display remains driven by the live coupon, never a fixed replacement value.

## Checks actually run
- Latest platform build entry: build OK.
- `bun test src/lib/season-offer.test.js src/lib/festive-offer.test.js`: 17 pass, 50 assertions.
- Browser: 320, 390, 768, 1024 and 1440px in light and dark, zero page errors. Existing entry poster, exact clipboard contents, denied clipboard/manual-selection message, Escape dismissal, repeated navigation without reopening, Home and Offers panels, shopping CTA, no horizontal page overflow, and no Christmas Explore tools control.
- Isolated response fixtures: 84-character coupon fully readable in the poster and sale, selected-products wording, expired campaign absent, blocked artwork with readable content; seasonal pending/offline preserves live deal cards and retry recovers; expiry while the dialog is open removes dialog and Christmas panel. Fixtures do not write live data.
- CSS-emulated 200% zoom at 1280px: full code and no page overflow. Offers loads one christmas-sale image request, with no Home hero/studio artwork requests.
- Unit checks cover all four coupon/deal-present combinations and unconfirmed pending/error states. They are not four full browser catalogue fixtures.

## Screenshot evidence
Sandbox screenshots: `/tmp/browser/p2/sale-{width}-{theme}.png`, `poster-{width}-{theme}.png`, `fixture-long.png`, `fixture-selected.png`, `fixture-blocked-art.png`, `zoom200.png`. Desktop light and 320px dark sale screenshots were visually reviewed.

## Limits
No real checkout submitted. No new popup art: requires the owner's christmas-popup image. Native browser UI zoom, tab-resume timing, exhaustive focus restoration and every excluded route were not separately exercised this turn. Existing Dialog, exclusions, opening audio and dismissal storage remain unchanged. Production build/publish were not run; platform checks were used.

## Revert
Restore this request's presentation files to their preceding committed versions and remove the new sale WebP. No business data rollback is needed. Do not revert unrelated Phase 1 work.
