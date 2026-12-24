# SEO Master Brief — Part 1 completion report

## Scope and architecture

Both attachments were read in full. Their explicit sequencing is Part 1, verification, report, then stop. Work remained in the existing TanStack Start / React / TypeScript storefront with Lovable Cloud. Product detail has an SSR loader, UUID validation, not-found handling, metadata and canonical links. Home/Shop/Offers fetch the catalogue after mount; no SSR listing or pagination changes were made in Part 1. Existing cart, checkout, manual review, Auth, supplier sync, inventory, pricing, Telegram and CRM were retained. No catalogue/database records, settings, DNS, permissions or production deployments were changed.

## Baseline: live and preview, direct HTML and after JavaScript

All ten page checks returned HTTP 200. Link counts are distinct `/product/{UUID}` anchors, not total links. A sold-out example is a useful published product, not an invalid ID. Counts describe the sampled request, not permanent inventory.

| Host | URL | Title | Canonical | Robots meta | H1 | Product anchors HTML → browser | JSON-LD HTML → browser |
|---|---|---|---|---|---|---|---|
| Live | / | Foxy AI Hub — AI Store & Premium Software Subscriptions | https://foxyaihub.com/ | Absent (no explicit noindex) | Cold Season.Hot Deals. | 0 → 108 | 2 → 2 |
| Live | /shop | AI Tools & Software Subscriptions — Foxy AI Hub | https://foxyaihub.com/shop | Absent (no explicit noindex) | All products | 0 → 25 | 0 → 0 |
| Live | /offers | Latest Offers — Foxy AI Hub | Absent | Absent (no explicit noindex) | Promotions & live deals | 0 → 12 | 0 → 0 |
| Live | /product/70651f83-17b1-4987-993c-3ae31347a05d | CDK Gemini Pro 3M (No Card) \| NW — Foxy AI Hub | https://foxyaihub.com/product/70651f83-17b1-4987-993c-3ae31347a05d | Absent (no explicit noindex) | CDK Gemini Pro 3M (No Card) \| NW | 4 → 4 | 0 → 0 |
| Live | /product/371f158e-22aa-45ad-b06a-9693e11cbc8f | 100$ API Claude 30D (FW) — Foxy AI Hub | https://foxyaihub.com/product/371f158e-22aa-45ad-b06a-9693e11cbc8f | Absent (no explicit noindex) | 100$ API Claude 30D (FW) | 4 → 4 | 0 → 0 |
| Preview | / | Foxy AI Hub — AI Store & Premium Software Subscriptions | https://foxyaihub.com/ | Absent (no explicit noindex) | Cold Season.Hot Deals. | 0 → 108 | 2 → 2 |
| Preview | /shop | AI Tools & Software Subscriptions — Foxy AI Hub | https://foxyaihub.com/shop | Absent (no explicit noindex) | All products | 0 → 25 | 0 → 0 |
| Preview | /offers | Latest Offers — Foxy AI Hub | Absent | Absent (no explicit noindex) | Promotions & live deals | 0 → 12 | 0 → 0 |
| Preview | /product/70651f83-17b1-4987-993c-3ae31347a05d | CDK Gemini Pro 3M (No Card) \| NW — Foxy AI Hub | https://foxyaihub.com/product/70651f83-17b1-4987-993c-3ae31347a05d | Absent (no explicit noindex) | CDK Gemini Pro 3M (No Card) \| NW | 4 → 4 | 0 → 0 |
| Preview | /product/371f158e-22aa-45ad-b06a-9693e11cbc8f | 100$ API Claude 30D (FW) — Foxy AI Hub | https://foxyaihub.com/product/371f158e-22aa-45ad-b06a-9693e11cbc8f | Absent (no explicit noindex) | 100$ API Claude 30D (FW) | 4 → 4 | 0 → 0 |

Home title, canonical, favicon and store JSON-LD already existed; no duplicate SEO was added. Shop has no product anchors in the initial HTML and 25 after the catalogue loads. Home has 108 and Offers 12 after JavaScript. These discovery/data-loading issues belong to Part 2; Offers canonical belongs to Part 4.

## Available Lovable scan

The available fast SEO foundations scan was run and read. Nine current checks passed, zero failed. This is not a full product-quality, Google-indexing, ranking or AI recommendation verdict; the ordinary HTML checks above show the remaining listing-data limitation even though the foundations scanner recognizes SSR support.

| Finding | Level | State |
|---|---|---|
| Home page is reachable | low | passing |
| AI assistants can see your site as markdown | low | passing |
| Search engines see your fully-rendered pages | low | passing |
| Crawler rules look good | low | passing |
| Sitemap looks good | low | passing |
| Page basics are set | low | passing |
| Site icon is set up for search | low | passing |
| Home page search metadata is set | low | passing |
| Social preview basics are set | low | passing |

## Changes

- Shared `publicProductContent` explicitly projects customer fields, validates string/list types, rejects raw JSON configuration and allowlists nested section titles and their exact `title`/`text` keys. Supplier details and unknown configuration sections are omitted before serialization, not hidden by CSS. Ordinary customer prose, unfamiliar human headings, warranty exclusions, activation URLs and owner terms are preserved.
- Catalogue and detail share the projection; detail no longer overwrites sanitized values with raw fields. Linked offer product facts and shopping-assistant catalogue facts use the same projection. Raw `shapeProduct` remains unchanged for existing Admin/Telegram/CRM contracts.
- Delivery Type and explicit instant/automatic delivery claims become “We check your payment before delivery.” Product automation features, no-warranty conditions, timing rules and restrictions are not inferred or rewritten.
- `/offers` replaces “Foxgen promotions” with “FOXY AI HUB offers” in visible copy and description. Real FoxGEN products, bot handles and URLs are unchanged.

### Concrete example

`Slot Canva Pro 3 Years | NW`: before, its public response included a Supplier details section containing service/rate/input-configuration fields and “Delivery Type: Auto/ Instant”. After, those configuration sections are absent from direct HTML, hydration and the full catalogue response; the page states payment is checked before delivery. The explicit three-year term, “No Warranty”/“Non Warranty”, device use and “Do not leave the Team” restriction remain. Price is still 0.20 USDT / configured ₹20; checkout continues to determine the payable method/currency. No internal field values are reproduced in this report.

## Checks actually run

| Check | Result |
|---|---|
| Platform build/typecheck after final application edit | build OK (2026-12-24T05:40:34Z) |
| `bun test` public-product, product-content, store-cart, store-order.policy | 30 passed, 0 failed, 127 assertions |
| Isolated manual and imported product fixtures | Passed: nested configuration absent, original record unchanged, plan/terms/prices/min/max/stock/purchasing retained |
| Live vs preview five public pages, direct requests and hydrated browser | 10 checks passed, HTTP 200; table above |
| Complete public Shop catalogue response | Forbidden supplier configuration sections/labels absent; values not printed |
| Product/cart/Buy now at 360 and 1280px | Passed in fresh anonymous sessions; correct plan, warranty, cart/current-price load and existing sign-in gate; zero page errors |
| Manual plan detail at 360 and 1280px | Verified unavailable: counted stock is zero; no live purchase attempted |
| Screenshots | Viewed phone and desktop; existing design retained |
| Independent code review | One high restriction-loss finding fixed; regression preserves Rules/Full access/Warranty void if and URLs |

Browser test failures before the final passing run were caused by an asynchronous existing seasonal popup, checking a product outside the first 24 rendered cards, incorrect sign-in field name, or clicking SSR markup before hydration. Final checks used actual first-page names, fresh sessions and a client-ready control. No application logic was changed to make these tests pass.

## Unresolved facts and unverified work

- Current data contains 101 published names with FW/NW/numbered-DW tokens. They were not expanded or treated as warranty facts. The owner must approve their meaning and any untranslated terms before promoting those pages. Explicit stored warranty labels remain as written.
- Some imported descriptions contain claims such as supplier sales counts, commercial-use rights, educational eligibility, warranty conditions and instant-access phrasing. These are not independently vendor-verified by Part 1. No new promotional content or structured data was generated from them.
- Source short descriptions may already be clipped (the Canva example ends with “Product I”); no source records were rewritten. Owner-approved summaries remain a content follow-up.
- One manual Lovable Workspace plan has availability=in_stock but tracked count=0 and therefore correctly cannot be bought. Another manual extension has minimum 10 and maximum 5; this pre-existing quantity-range conflict was not altered. Live manual purchasing is unverified; isolated fixture purchasing passed.
- Full signed-in payment selection/charging, delivery, external bot/CRM exchanges, production Worker behavior, actual Google/Bing indexing and AI Search inclusion were not exercised. No test orders, payments, emails or Telegram messages were created.
- Full-project lint/test/production build and Part 5 performance tests were not run; only the focused checks above are claimed.
- The available fast foundations scan passed; full SEO/AEO scanner coverage is not established.

## Files changed during Part 1

Application: `src/lib/public-product.ts`, `src/lib/product-content.ts`, `src/lib/shop.server.ts`, `src/lib/shop.functions.ts`, `src/lib/offers.functions.ts`, `src/lib/ai/store-chat.server.ts`, `src/routes/offers.tsx`. Tests: `src/lib/public-product.test.js`, `src/lib/product-content.test.js`. Tracking: `src/lib/AGENTS.md`, `roadmap.md`, this report and `.lovable/reviews/seo.md`. Project memory records the owner’s staged safeguards separately.

## Rollback

Baseline source commit before Part 1: `cdd3046`. To undo only Part 1, restore the modified application/test/tracking files listed above from that commit, remove the two new `public-product` files and the two new review files, and rerun the focused tests. If later work has touched one of these files, reverse only the Part 1 hunks rather than restoring its entire older version. Preserve earlier logo, install-app and navigation changes. There is no database rollback or migration. Publication stays with the owner; none was initiated.

## Next stage

Part 1 implemented and checked in preview; stop here. Parts 2–5 wait for the owner’s next numbered request. Part 6 waits for explicit confirmation that the latest preview has been published.
