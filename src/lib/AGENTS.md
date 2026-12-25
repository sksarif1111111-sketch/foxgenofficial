- Validate Telegram updates through the shared schema before claiming webhook work; durable update IDs prevent duplicate payment handling.
- Order expiry uses the service-only row-locking helper, scoped to a verified buyer, so a concurrent payment cannot expire.
- Read bot catalogue publication and stock on each visit; settings/member-count caches remain separate from sale availability.
- Customer email addresses are contact/search data, never authorization or an account-linking mechanism.
- Email fulfillment shares the order delivery lock and persists provider idempotency keys; uncertain Telegram sends block replay until verified.
- Use the shared order policy for funding inactivity and customer validation; member aggregates and operational statistics keep currencies separate.
- Student voucher = coupon chosen in Admin (`student_coupon_id`); display only, pricing stays server-side.
- Website display currency: detected country, then account country; no manual switch. Telegram always shows INR and USD.
- Member totals use `totalMemberCount` (Telegram profiles + unlinked website accounts) everywhere.
- Telegram bot orders never use the email step (whatever the product's email flag); delivery goes only to the order's bot chat, followed by one thank-you message. Website orders keep email.
- Order rejection (Admin and CRM) shares `shopRejectOrder`: unconfirmed payments only (`canRejectOrder`), bot orders notified in their chat, website orders by the `order-rejected` app email plus an account notice; a repeat reject replays success without re-notifying.
- Home/Shop rotating banner slides come from `bannerSlides`: live admin offers first, then purchasable products only, with the real price; no invented discounts.
- Channel isolation lives in `order-channel.ts`: bot orders use Telegram only, website orders email + account only, and CRM responses carry only that side's keys; prevents cross-channel leaks and stray errors.
- Store emails go through `sendStoreEmail` (managed app email, fixed templates); a failed website delivery email still completes via My orders because credentials are saved first.
- CRM `broadcast_announcement` and Admin announcements share `queueAnnouncement`; dry runs only count and skip request-key storage, while real requests begin bounded request-owned sending from a durable alert queue.

- Scheduled promotions keep their existing broadcast policy; operational announcements and product alerts use `bot_alerts`/`bot_alert_deliveries`, atomic claims, paced sends and the existing minute marketplace job, so alerts are independent of promotional caps and survive page closure.
- Product stock transitions are queued by `products_bot_stock_events`; coalesce reverted changes and suppress repeated identical stock events to avoid supplier flapping spam.
- Admin/CRM announcements share `queueAnnouncement`; start bounded request-owned sending immediately, never retain shared promises or replay unknown Telegram outcomes.

- Reseller controls live in `reseller-feeds.server.ts` behind password-guarded RPCs; keys are AES-GCM encrypted and never returned. Shared sync locks and paged projections prevent racing imports and truncated margins.
- `product-match.ts` selects the cheapest available supplier with owner join/solo overrides; `hidden_as_duplicate` distinguishes automatic hiding from manual unpublishing, so sync restores only its own hidden listings.
- Reseller arrival/price notices use durable `reseller_notice_events` and the atomic service-only `complete_reseller_notice`; the existing marketplace job drains batches without dropping excess or re-enqueueing a completed event.
- Bot product notices are built only by `productNotice` (short heading/table form; price changes read "NEW UPDATE"); the full card with the supplier's own description lives in `botProductCard`, so alert wording has one home.
- Reseller price rule per product, first match wins: `products.markup_fixed` (owner price stored as USD difference above cost), `margin_override`, then `supplier_margin_<id>`; "apply to all" clears percentage overrides but keeps `markup_fixed`, so a typed price is never lost silently.
- Admin product list order and boxes come from `admin-product-order.ts` (`adminProductGroup`: published, unpublished, new, archived; in stock first inside each; brand families contiguous); display only. New reseller imports are saved hidden with `review_pending` and leave the box only through `shopReviewNewProducts` or a publish toggle, so nothing new goes live without the owner.
- The buy gate in `marketplaceBot` blocks ordering actions for unverified profiles while tasks exist; browsing and alerts stay open, so reach is never tied to verification.
- Foxy sounds are synthesised in `foxy-sound.ts` and played only from touch handlers (tap, pick up, hand drop, `registerTap` hit), never from act or bubble state, so roaming stays silent; no audio assets.
- Supplier sync compares before writing (`rowDiffers`) and books CRM currency through `crmCurrency` (three letters); frequent checks stay cheap and one odd supplier currency cannot stop every price update.
- Bot alert sending claims small groups inside a time budget and cron routes hand it to `scheduleRequestWork`; a cut-off run can strand only the few messages it held.
- The seasonal campaign is config (`src/config/season-offer.ts`) plus `liveSeasonOffer`; every seasonal element reads `useSeasonOffer` (`components/site/season.tsx`, one cached query) and the look hangs on `html[data-season]`, so it all vanishes together when the coupon stops working and never advertises a dead code. Product slides get seasonal wording only via `seasonBannerBadge` (coupon covers every product).

- Seasonal sale range is display-only in `SEASON_OFFER.saleRange`; individual coupon values always come from `useSeasonOffer`, and checkout remains the sole discount authority, so changing a campaign headline cannot change prices.
- `products.own_stock` = owner sells a reseller product himself: supplier sync, duplicate hiding, the removed-supplier guard and `shop_remove_supplier` skip its stock/listing (price still follows); the guard trigger clears it when counted stock sells out on a connected reseller or the product is removed by hand.
- Bot brand grid comes from `store-brands.ts` (name rules, ids ≤10 chars); product buttons carry a list token from `telegram-back.ts` (`prod:<id>:<token>`, also on qty/buy/coupon/notify) so Back reopens the same list page within Telegram's 64-byte button data.
- A listing needs a price above zero (`hasSellingPrice`, used by the website list, product read and bot list); sync never inserts a supplier product whose feed gave no cost, so nothing appears at zero.
- Supplier sync saves products one by one: a failed row is counted (run recorded "partial") instead of aborting, and supplier text is cleaned of broken emoji halves after every cut.
- Bot notices are sent in groups of `ALERT_BATCH`, at most one group a second, by up to two senders side by side (the minute job and the supplier check); non-announcement notices due for more than `ALERT_MAX_AGE_HOURS` are expired by `bot_alert_expire_stale` instead of sent late.
- Request-owned background work takes its lifetime extension from the request (`request.waitUntil`, how the hosting runtime provides it) before `ctx`; without it cron replies are held until cut off and the sender lock is stranded.
- UPI scanners come only from `upi-qr.ts` (link + SVG for the site, PNG via `/api/public/upi-qr` for Telegram); the recipient is read from `payment_methods`, never from the request, so the picture cannot point at another account. Buyer-facing proof wording comes from `paymentReferenceLabel`.

- Website cart uses service-only `shop_checkout_cart`: UUID-ordered product locks, buyer-scoped retry identity, one order/multiple items; existing proof, cancellation, delivery and CRM handlers remain shared.
- Telegram carts live in `shop_bot_carts` and are mutated/checked out only by service-only locking RPCs behind the verified webhook profile; callback request IDs fence Add retries, cart revisions fence payment retries, and multi-item orders reuse payment/proof/delivery handlers to preserve channel isolation.
- Admin list downloads are CSV from `/api/admin/export/$kind` (Admin session checked in the handler, all rows paged, cells formula-safe via `toCsv`); product supplier/order-source fields come only from `productSources`, so the list and the files agree.
- A price typed in the Products editor on a live reseller product is saved through `ownerTypedPrice` as `markup_fixed` (+ `markup_fixed_inr` when INR was typed too), the same rule as "My price"; otherwise the next supplier check restores the percentage price.

- Public website product content is projected through `publicProductContent` before serialization, including nested sections; keep raw `shapeProduct` data for Telegram/Admin/CRM contracts so SEO cleanup cannot alter fulfilment.

- Search metadata is decided in pure helpers (`shop-seo.ts`, `product-seo.ts`, `sitemap.ts`); `/sitemap.xml` is a server route reusing `shopProductRows`, and a view is either canonical or noindex, never both; keeps crawler output tied to the live listing rule.
- Campaign artwork (Christmas pictures) is gated only by `seasonCreativeLive` + `CHRISTMAS_CREATIVE` via `useSeasonOfferState` (same cached offer, no extra request or timer); it never validates a coupon, and unknown campaigns keep regular artwork.
- List pages (Home, Shop, Offers) read products with `LISTING_COLUMNS`; only the product page and chat read full rows, so long text never slows a list. The root loader carries display preferences and the season offer, and components seed their queries from it, so the first page neither refetches them nor swaps its top section.
