# SEO Master Prompt — Part 2 completion report

## কাজের সীমা

শুধু Part 2: পণ্যের তালিকা প্রথম HTML-এ দেখানো, স্থায়ী পরের/আগের পেজের লিংক, তথ্যের অনুরোধ ব্যর্থ হলে পুনরায় চেষ্টা এবং আগের কেনাকাটার পথ অক্ষত রাখা। দুই সংযুক্ত নথির Part 2 ও সাধারণ নিয়ম অনুসরণ করা হয়েছে। কাজ একই TanStack Start / React / TypeScript storefront-এ। Lovable Cloud, সাইন-ইন, ম্যানুয়াল পেমেন্ট যাচাই, দাম, স্টক, অর্ডার, কুপন, ডেলিভারি, Telegram ও CRM-এর কোনো রেকর্ড বা সেটিংস পরিবর্তন করা হয়নি। কিছু প্রকাশ করা হয়নি।

## কী পাওয়া গিয়েছিল

- Shop পণ্য শুরুতে `null` রেখে `useEffect`-এ পুরো `shopCatalog` আনত। আগের যাচাইয়ে সরাসরি Shop HTML-এ শূন্য পণ্যের লিংক ছিল; JavaScript চলার পরে তালিকা আসত।
- Home ও Offers-ও প্রথম পণ্যের তালিকা পরে আনত।
- product detail-এর loader, UUID যাচাই, not-found এবং metadata আগে থেকেই ছিল; সেগুলো রাখা হয়েছে। Root-এর QueryClient প্রতি অনুরোধে তৈরি হয় এবং router-এর scroll restoration আগে থেকেই চালু; সেগুলো বদলানো হয়নি।
- `shopProductRows` একটি ব্যর্থ পড়াকে খালি তালিকা করে ফেলতে পারত; প্রথম ফলাফলের সীমার পরে পণ্য পড়ার ব্যবস্থা ছিল না। Shop তালিকায় mutable module-level “কতদূর দেখানো হয়েছে” state ছিল।
- বর্তমান পড়ায় 351টি website-visible product ও 137টি purchasable product পাওয়া গেছে। প্রকাশিত কিন্তু supplier-removed পণ্য ছিল 0। এটি পরীক্ষার সময়কার সংখ্যা, স্থায়ী স্টক-প্রতিশ্রুতি নয়।

## পরিবর্তন

- Shop, Home ও Offers এখন প্রথম দরকারি তথ্য loader-এ অপেক্ষা করে আনে; একই তথ্য প্রথম render এবং hydration-এ ব্যবহার হয়। Query refresh প্রতি 30 সেকেন্ডে; ছোট freshness window 20 সেকেন্ড। আলাদা Refresh products বোতামও থাকে।
- তালিকার জন্য ছোট public card projection: নাম, ছবি/লোগো, প্রকৃত দাম, availability, stock label, duration ও cart-এর quantity bounds। দীর্ঘ description, supplier configuration এবং payment-recipient objects তালিকার HTML-এ পাঠানো হয় না।
- Home-এর পরিচিত category filter, orbit, চারটি logo row, banner এবং section order রাখা হয়েছে। এদের জন্য compact public in-stock pool থাকে; দৃশ্যমান grid-এ আগের মতো 20/24টি card। পুরো payment-bearing `shopCatalog` serialize করা হয় না। শুধুমাত্র payment-method-এর প্রকাশ্য নাম Home footer-এ যায়।
- Offers-এ একই অনুরোধের product read ব্যবহার করে live promotion-এর linked product যাচাই করা হয়; supplier deals-এ in-stock পণ্যই থাকে। যাচাই ব্যর্থ হওয়া “কোনো অফার নেই” বা “স্টক নেই” নয়; retry দেখায়। Refresh ব্যর্থ হলে আগের stock/promotion placement লুকানো হয়।
- Shop-এ 24টি card-এর server slice এবং বাস্তব `/shop?page=2` ইত্যাদি URL। নিয়ম: shop order → created time → stable ID; recommended-এ purchasable আগে। Search/category/sort সার্ভারে একই নিয়মে প্রয়োগ হয়, totals নির্বাচিত category/search অনুযায়ী।
- আগের স্বয়ংক্রিয় অসীম append-এর বদলে একটি পেজে 24টি card ও স্পষ্ট Previous page / Next page anchors। ফলে পরে পেজ সরাসরি খোলা যায়, পণ্য আবার/বাদ পড়ে না এবং প্রতি পেজের DOM ছোট থাকে। Native scrolling ও router Back restoration রাখা হয়েছে।
- Search টাইপ করলেই অল্প বিরতির পরে URL-এ যায়; Enter-ও কাজ করে। Search, category বা sort বদলালে page 1; পরের/আগের লিংক একই filter/sort রাখে। Explicit/invalid page-one values base listing-এ normalize হয়। তালিকার শেষের বাইরে genuine 404; সফল empty inventory আলাদা empty state।
- দ্বিতীয় পেজের canonical নিজস্ব `/shop?page=2`, page-one canonical নয়। Search/checkout/order-view ও unavailable listing-এ noindex। বিস্তৃত SEO metadata policy Part 4-এর জন্য রাখা হয়েছে।
- ProductCard-এর প্রকৃত `/product/{UUID}` anchor অপরিবর্তিত; Buy আলাদা action। Checkout-এর জন্য সম্পূর্ণ product/payment তথ্য শুধু প্রয়োজন হলে আনা হয়; চূড়ান্ত price/stock যাচাই আগের server-side checkout-এ থাকে।
- Shared product read supplier-removed ও unpublished/archived/unpriced rows বাদ দেয়, সত্যিকারের temporarily unavailable product রাখে, error ছোড়ে এবং database response cap পার হয়ে deterministic order-এ পড়ে। Listing/detail/suggestions/offers একই read ব্যবহার করে। বর্তমান static sitemap-এ কোনো product URL নেই, তাই নতুন আলাদা eligibility rule যোগ করা হয়নি; dynamic product sitemap Part 5।

## আগে → পরে: এক নির্দিষ্ট উদাহরণ

`/shop`: আগের Part 1 পরীক্ষায় প্রথম HTML-এ **0** distinct product anchor, JavaScript-এর পরে **25**। এখন প্রথম HTML-এ **24** card ও **24** distinct product destination। `/shop?page=2`-এ আরও **24** আলাদা card; প্রথম পেজের সঙ্গে কোনো duplicate নেই। JavaScript বন্ধ রেখে সেই anchor অনুসরণ করে `ChatGPT Plus 1 Month | 25DW`-এর প্রকৃত product detail খোলা হয়েছে। 25DW-এর অর্থ অনুমান করা হয়নি।

## যাচাই

| পরীক্ষা | ফল |
|---|---|
| শেষ application edit-এর platform typecheck | build OK |
| Focused product/listing/cart/checkout/currency/offer tests | 54 passed, 0 failed, 196 assertions |
| স্বাধীন code review | clean; 0 critical, 0 high |
| JavaScript বন্ধ: `/shop` | HTTP 200, 24 card |
| JavaScript বন্ধ: `/shop?page=2` | HTTP 200, 24 অন্য card; self-canonical |
| JavaScript বন্ধ: `/shop?category=ai&page=2` | HTTP 200, category অনুযায়ী 24 card |
| JavaScript বন্ধ: Home / Offers | HTTP 200; 1280px-এ 20 / 12 দৃশ্যমান product card |
| Explicit page 1 / invalid value | base `/shop`-এ normalize; final HTTP 200 |
| `/shop?page=999999` | HTTP 404, product card নেই |
| `/shop?page=15` | HTTP 200, শেষ 15 card |
| 360px hydrated Shop | একই page-2 IDs/order; refresh, category page, sort, URL search ও Back পাস |
| Back scroll | আগের ও ফিরে আসার অবস্থানের পার্থক্য 100px-এর কম |
| Buy | signed-out visitor-এর shared sign-in dialog; কোনো order তৈরি নয় |
| সাময়িক listing request failure | retryable error; false empty-stock screen নয়; Try again একই requested page-এর 24 card ফেরায় |
| 1280px hydrated Home / Offers | প্রথম HTML-এর একই card IDs |
| পাবলিক listing HTML | private delivery fields, supplier identifiers এবং payment-recipient objects পাওয়া যায়নি |

Focused tests: `shop-listing.test.js`, `shop-product-rows.test.js`, `public-product.test.js`, `product-content.test.js`, `product-banner.test.js`, `store-cart.test.js`, `currency.test.js`, `offers.test.js`, `store-order.policy.test.js`। ছোট database-cap, empty inventory, outage, unknown page, duplicate/gap এবং public projection fixture দিয়ে পরীক্ষা হয়েছে; live catalogue পরিবর্তন করা হয়নি।

শেষ focused browser checks-ও পাস করেছে: automatic search-এর 19টি ফল direct HTML ও hydrated browser-এ একই (title-এর পাশাপাশি short description-ও search-এর অংশ); Buy shared sign-in dialog খোলে, page error 0। আগে না-খোলা page 15-এর অনুরোধ ইচ্ছাকৃতভাবে ব্যর্থ করে retry screen দেখা হয়েছে; Try again-এর পরে একই page 15-এর 15টি আসল card ফেরত এসেছে। Full rerun-এর দুই থামা পরীক্ষার ভুল অনুমানের কারণে ছিল: সব matching title-এ search শব্দ থাকবে ধরে নেওয়া, এবং একটি আগেই cache/preload হওয়া পেজে request failure ধরে নেওয়া। এই দুই ক্ষেত্রে app-এর নিয়ম ও নতুন uncached page অনুযায়ী আলাদা focused checks পাস হয়েছে; কোনো timeout বাড়িয়ে বা app-এর search বদলে পরীক্ষাকে পাশ করানো হয়নি।

## যে ফাইলগুলো বদলেছে

### প্রথম পেজের তথ্য ও shared list rules
- `src/lib/storefront.functions.ts` (নতুন)
- `src/lib/storefront.queries.ts` (নতুন)
- `src/lib/shop-listing.ts` (নতুন)
- `src/lib/shop.server.ts`
- `src/lib/offers.server.ts` (নতুন)
- `src/lib/offers.functions.ts`

### পেজ
- `src/routes/shop.tsx`
- `src/routes/index.tsx`
- `src/routes/offers.tsx`

### আগের দৃশ্যমান অংশের data types ও retry
- `src/components/site/product-card.tsx`
- `src/components/site/product-banner.tsx`
- `src/components/site/store-cart.tsx`
- `src/components/site/storefront-error.tsx` (নতুন)
- `src/components/home/home-offer-card.tsx`
- `src/components/home/festive-offer.tsx`

### পরীক্ষা ও tracking
- `src/lib/shop-listing.test.js` (নতুন)
- `src/lib/shop-product-rows.test.js` (নতুন)
- `roadmap.md`
- `.lovable/reviews/seo-part2.md` (এই রিপোর্ট)

## যা যাচাই হয়নি / বাকি অংশ

- এই turn-এর direct live-domain পড়াগুলো HTTP 403 ফিরিয়েছে; তাই বর্তমান published HTML এখান থেকে পুনরায় পরীক্ষা করা যায়নি। এটি live website ভেঙে গেছে এমন প্রমাণ নয়। Part 1-এর live baseline historical evidence; আজকের live ফল হিসেবে বলা হচ্ছে না। Preview-তে সব উপরের পেজ পরীক্ষা করা হয়েছে।
- Hosted deployment, physical phone performance, real sign-in provider roundtrip, paid checkout বা fulfillment চালানো হয়নি। কোনো customer order, payment বা Telegram message পাঠানো হয়নি।
- নতুন category landing pages / query-to-URL mapping Part 3; বিস্তৃত canonical/structured-data/currency policy Part 4; dynamic sitemap/crawler work Part 5; published checks Part 6। এগুলো আগেভাগে করা হয়নি।
- Part 1-এর untranslated abbreviations/claims এবং quantity conflict-এর owner confirmation এখনও এই অংশের বাইরের বিষয়।
- Google/Bing/ChatGPT indexing বা ranking এই পরীক্ষায় প্রমাণ হয় না; শীর্ষস্থান নিশ্চিত নয়।

## শুধু Part 2 ফিরিয়ে নেওয়া

Part 2-এর আগের ভিত্তি: **559244e** (`Record verified Part 1 SEO safety and storefront baseline`)। এই রিপোর্টের তালিকায় থাকা আগে থেকে বিদ্যমান ফাইলগুলো শুধু ওই revision-এর অবস্থায় ফেরাতে হবে; Part 2-এ নতুন helper/query/error/test/report ফাইলগুলো সরাতে হবে। অন্য ফাইল, Lovable Cloud records বা Part 1-এর public-content policy ফেরানো যাবে না। সম্পূর্ণ repository reset নয়। এই turn-এ কোনো rollback চালানো হয়নি।

## Publication

কাজ preview-তে। প্রকাশ সম্পূর্ণ মালিকের সিদ্ধান্ত। Part 2 শেষে থামতে হবে; Part 3 নতুন অনুরোধের অপেক্ষায়।
