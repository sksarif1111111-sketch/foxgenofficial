<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- Keep each downloadable reseller extension in its own source directory so branding changes never overwrite another edition.

- Admin sales CRM tables use the `crm_` prefix and are admin-only via `is_admin(auth.uid())` RLS, with an audit trigger on every table; keeps CRM bookkeeping separate from the live store `products`/`shop_orders` tables.
- CRM pages are removed from this storefront after a pre-removal source export; retain CRM tables, admin-only RLS, `crm_record_sale`, and paid-order bookkeeping for external CRM integrations without restoring storefront CRM navigation.
- Supplier APIs use per-provider adapters in `src/lib/reseller.server.ts`, called only from password-guarded functions in `src/lib/control.functions.ts` or the CRON_SECRET-protected `/api/public/cron/supplier-sync`; each run is logged to `integration_sync_runs`. Sync refreshes wholesale cost/stock on `crm_products` and name/stock on store `products` by `reseller_product_id`; existing store prices and store-only edits are never overwritten (new products start at the CRM selling price).
- Supplier removal uses an atomic database action and a product-write trigger, while individually removed supplier products retain tombstones; prevents concurrent sync from restoring removed listings without deleting financial history.
- Paid store/bot orders are copied into the CRM by the `shop_orders_log_crm_sale` database trigger (once per order via `crm_orders.external_order_id = 'shop:<id>'`), so every payment path is logged without app code changes.
- External CRM exports use a read-only bearer-protected `/api/public/shop/v1/$resource` route, narrow non-contact projections, and timestamp/UUID pagination; receiving CRMs upsert `shop:<id>` to avoid duplicate sales without granting payment or bot control.
- Operator CRM actions use a separate credential and shared server-only Admin action helpers; a private durable order outbox exports operator contact metadata (never fulfillment credentials) with UUID identities and persisted timestamps, keeping the older read-only API unchanged.
- CRM buyer UUIDs are assigned and frozen on orders by a database trigger (profile, website auth identity, normalized email, Telegram ID priority); the outbox sends customer upserts and matching order links together so retrying never splits history or changes order numbers.
- Store Admin uses a server-verified shared-password session with encrypted HttpOnly cookies; guard every Admin server function as well as page entry, and derive session encryption from the secrets so password rotation invalidates prior access. Licence functions additionally require the session's separate `extension` unlock (`requireExtensionPassword`; own secret `EXTENSION_ADMIN_PASSWORD` if set, else the admin password).
- Admin management summaries read retained CRM snapshots through password-guarded server functions, paginate financial sources, separate currencies, and use Kolkata day/month boundaries; prevents truncated totals and keeps bookkeeping private without restoring CRM routes.

- Storefront categories are derived from product names in `src/lib/store-categories.ts` (the category table is unused), so new supplier products sort without manual tagging.
- Storefront pages share `SiteNav`/`SiteFooter`; Admin pages share `AdminShell` (sidebar, logout, metric tiles) so navigation and session controls live in one place.
- Storefront promotions live in `store_offers` (server-only RLS, read via `publicOffers`); live = active + inside start/expiry (`src/lib/offers.ts`). With no live offers the Home banner falls back to real catalogue products — never invented offers, discounts or stock.
- Admin-uploaded images go to the private `store-media` bucket (public buckets are blocked) and are served read-only by `/api/public/media/$` for `offers/` and `products/` keys only.
- Brand name and logo come from `src/lib/brand.ts`; never hardcode the store name or logo path in components.
- Public pages use named text-style utilities in `src/styles.css` (`heading-*`, `title-*`, `body-*`, `button-*`, `caption-*`) and Phosphor icons from `@phosphor-icons/react/dist/ssr` (SSR-safe); admin screens keep lucide. Lighting, tiles and motion are CSS utilities in `src/styles.css` (`hero-aura`, `btn-glow`, `tile-*`, `animate-marquee`, `surface-violet`) so components never hardcode colours and reduced motion is handled in one place.
- Every primary "Buy now" on public pages uses `BuyNowLink` (Home `#offers`); product-level Buy now opens the existing checkout via `/shop?product=<id>&buy=true`, so there is one purchase flow.
- The landing-page festive offer is config only (`src/config/offers.ts`, rules in `src/lib/festive-offer.ts`): every offer element hides while any `{{placeholder}}` remains or outside startsAt/endsAt, and the countdown renders after mount; keeps switching festivals a config edit and avoids hydration mismatch.
- Orbit and four rows stay independent; featured cards need verified live stock, never snapshots.
- Home/Shop share `ProductCard`; `product-content.ts` formats text for display only, never rewriting catalogue data.
- Product logos resolve through `resolveProductLogo` in `src/lib/brand-logos.ts` (Admin custom logo wins, else official brand logo matched from the product name); new supplier products get real logos without manual setup.
- Foxgen AI chat lives only in the robot's pop-up (`assistant-robot.tsx` lazy-loads `assistant-chat-popup.tsx`, same `/api/chat` backend); other "Ask Foxgen AI" buttons call `openAssistant()` and `/chat` redirects Home, so there is one chat surface and pages stay light.
- Foxy: registered image pieces, distance-driven gait, `data-act`/`data-face` states; hop-mirror, never rotateY; keep payment paths clear.

- Website buyers use verified Cloud Auth identities on customer_user_id with server-side ownership checks; Telegram profile tokens stay separate and cannot create customer website orders, so channels never merge by matching email. No customer profile table is needed.
- Numbered website identities live in a server-only account directory, not Telegram profiles; member/payment CRM snapshots use a separate durable entity outbox sharing the managed retry job. Wallet approvals lock the request and compute the configured currency conversion server-side, ignoring caller-supplied credit amounts; prevents incorrect wallet balances. CRM product imports use a locked reseller-ID upsert and leave new products unpublished.
- Customer display names and self-declared student preferences live in Auth user metadata (never authorization); account spending uses paginated owner-RLS website reads and separate currencies to avoid mixing Telegram identities or truncating totals. Student voucher display does not authorize a checkout discount.
- Telegram marketplace callbacks use durable profile sessions and claim-token-fenced webhook work; order creation, cancellation and wallet refunds lock database rows to prevent duplicate stock or money changes.
- All bot callback navigation shares the edit-first renderer in `telegram-navigation.ts`, including marketplace, wallet and legacy pages; one home action per button and retiring noneditable keyboards prevents duplicate active screens.
- Payment methods are channel-specific; Telegram proof photos retain file IDs and are served only behind the Admin session, including wallet top-up evidence, so neither credentials nor screenshots become public.
- Private non-extension inventory is assigned under order locks; licence products keep their existing separate manager, and marketplace jobs use the existing cron-secret boundary for delayed delivery notices.
- Theme: `.dark` on <html> via `src/lib/theme.ts`; colours only in `src/styles.css`.
- AI product pictures: Cloudflare Workers AI (`product-image.server.ts`) fills only imageless, never-attempted products.
- CRM write actions run once per request key (`shop_crm_action_requests`) and never echo credentials; member/top-up feeds come from DB triggers so every change re-syncs.
- Bot hot path: cache settled values only; await request-owned I/O or retain CRM work with request-scoped waitUntil, never shared pending promises; avoids stranded requests.
- Licence credits change only via locking `license_adjust_credits`; extension credit calls reroute to `/api/public/license/credits-*`, so balances never go negative.
- Customer sign-in uses one root-mounted dialog and shared form; `/login` retains public OAuth/email callbacks, signup waits for Auth verification, and names stay in non-authorizing Auth metadata so all entry points share one flow.

- CRM key goes only to https CRM_BASE_URL env or the default CRM, never a DB setting.
- Order status changes pass `shop_orders_guard`/`shop_transition_order`; only paid/proof orders enter the CRM outbox.
- CRM delivery to Telegram uses only the order's own telegram_user_id; never resolve a chat through customer_external_id, so credentials cannot reach another person.
- Bot catalogue order and photo captions come from `src/lib/telegram-catalogue.ts` (purchasable first, caption ≤1024 with long text behind Details) so the bot matches the website and never drops product images.
- Back-in-stock alerts: a products trigger marks `product_stock_alerts` pending and the marketplace cron sends them once; keeps restock messaging off the admin save path.
- Missing INR prices are derived from price_usdt × `inr_per_usd` inside `shop_create_order_atomic`; display code must use the same rate so the shown price equals the charged price.
- Coupons: `shop_coupons`/`shop_coupon_redemptions` are server-only; the discount is computed only inside `shop_create_order_atomic` via `shop_coupon_evaluate` (previews use the same function), and redemptions are deleted by trigger when an order is cancelled/rejected/expired; so a client can never set its own price.
- Broadcast queue: service-only tables + a 15-minute worker; policy helpers own caps/quiet hours and delivery rows own dedupe/retry. Currency context is display-only; charging stays server-side.
- Bot product cards: one message, picture link preview, expandable details (≤4096); sold/rating from delivered orders + `product_reviews`.

- The student voucher shown on My account is the coupon chosen in Admin Coupons (`student_coupon_id` setting, `liveStudentCoupon`); display only, so checkout pricing stays inside the coupon order function.
- Display currency follows the detected visitor country before the account country, so travellers and guests see their location's currency; a manual choice still wins.
