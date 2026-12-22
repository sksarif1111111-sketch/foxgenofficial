- Mobile product management uses compact cards and a Sheet editor with fixed save controls; editing preserves list scroll position.
- Product saves are pre-checked by `buildProductPayload` (`src/lib/product-form.ts`, same schema the save function parses); problems are listed inside the editor and Admin messages float above open editors, so a rejected save is never silent.

- Reseller addition, margins and match-correction dialogs live in `reseller-controls.tsx`; RPC mutations invalidate catalogue and integration reads, and API key inputs clear after save so saved secrets never render.
- Product text is stripped of lone surrogates/NULs in `product-form.ts` (editor pre-check and save parse) and emoji regexes use the `u` flag; PostgREST rejects such bodies with PGRST102. Product slugs are automatic (no editor field; duplicate retried server-side).
- Publishing an archived product sets it active (`publishedStatus` in `product-form.ts`, used by editor, save and the publish toggle); the storefront and bot hide archived rows, so "published" must never stay hidden.
- Connections: every reseller card (the first custom feed too) has "Remove API & products"; a removed one has "Delete from list", which only sets `supplier_hidden_<id>` so ids are never reused and order history stays.
- Control dashboard installs from `public/dashboard.webmanifest`, linked only by management routes (`src/lib/dashboard-app.ts`); no service worker, so admin pages are never served stale and the store is not offered as the app.
