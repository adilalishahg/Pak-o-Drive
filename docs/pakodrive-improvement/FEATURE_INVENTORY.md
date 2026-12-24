# Feature Inventory — Pak-o-Drive (Verified Phase 0)

> Every status below is derived from **actual source code inspection**, NOT legacy audit claims.

| Module | Status | Verified Code Location(s) | Verified Issues / Notes |
| --- | --- | --- | --- |
| Products & Variants | Active — Needs Fixes | `src/models/Product.ts`, `src/app/api/products/route.ts`, `src/app/api/products/[id]/route.ts`, `src/app/product/[id]/page.tsx` | Missing `unique` slug, `rating` defaults to `5`, `PUT` allows mass assignment & calls AI SEO synchronously, missing `costPrice`/`sku`/`lowStockThreshold` |
| Bulk Product Import | Active — Broken Trust | `src/app/api/products/import/route.ts`, `src/app/api/products/parse-document/route.ts` | Line 185-186 fabricates random `reviewsCount` and `rating: 5` on import; `mammoth` dependency has High ReDoS CVE |
| Categories & Tree | Active | `src/models/Category.ts`, `src/lib/categoryTree.ts`, `src/app/api/categories/**` | `useAdminCategories.ts:232` still uses native `confirm()`; `DEFAULT_CATEGORIES` has non-automotive items |
| Inventory | Partial — High Risk | `src/app/api/orders/route.ts`, `src/models/Product.ts` | No DB transaction, no `InventoryMovement` ledger, no cancel/return restock, bundles bypass stock entirely, `stock < 0` bypasses check |
| Bundles & Campaign Offers | Active — Broken | `src/models/CampaignOffer.ts`, `src/app/api/orders/route.ts:138-163`, `src/app/api/campaign-offers/active/route.ts` | Bundles bypass individual stock decrements; order API doesn't check `isActive`, `startDate`, or `expiryDate` |
| Promotions / Coupons | Active — Unaudited Deeply | `src/models/Promotion.ts`, `src/app/api/promotions/**` | Admin auth present; checkout coupon application needs Phase 1 verification |
| Shopping Cart | Active | `src/context/CartContext.tsx`, `src/app/cart/page.tsx` | Uses hydration guard per prior audit (verify directly in Phase 5); needs server price reconciliation |
| Guest Checkout | Active — High Risk | `src/hooks/useCheckout.ts`, `src/app/checkout/page.tsx`, `src/app/api/orders/route.ts` | Hardcoded Rs. 150 online discount; flawed 20s raw-phone duplicate guard; missing E.164 normalization & schema validation |
| Orders & Lifecycle | Active — Broken | `src/models/Order.ts`, `src/app/api/orders/[id]/route.ts`, `src/app/api/orders/track/route.ts` | No transition enforcement, no `Returned`/`Confirmed`/`Packed` status, no restock on cancel, enum mismatch vs `constants.ts` |
| Shipping Rules | Conflicting | `src/lib/shippingRates.ts`, `src/lib/constants.ts`, `src/app/api/feeds/google-merchant.xml/route.ts` | **4 conflicting policies** (Rs. 199/2,500 vs. 2+ products vs. zone 5k/8k vs. Rs. 200 flat XML) |
| Reviews & Ratings | Active — Broken Trust | `src/models/Review.ts`, `src/app/api/reviews/route.ts`, `src/components/product/ProductReviewsSection.tsx` | Hardcodes `isVerifiedBuyer: true`, `isApproved: true`, `averageRating || 5`, updates typo `reviewCount` instead of `reviewsCount` |
| Fake Social Proof / Urgency | Active — Must Remove | `LiveSalesNotification.tsx`, `useRecentSales.ts`, `StockUrgencyBanner.tsx:69`, `ProductActions.tsx:110`, `ViralProductSpotlight.tsx:148` | Fabricates "Verified COD Order" popups, "14 people viewing", and "140+ Twin Cities orders" |
| Courier Integration | Active — Broken Fallback | `src/lib/couriers/index.ts`, `src/app/api/orders/[id]/courier/route.ts` | Silently returns `success: true` with **fake random tracking number** if API key missing or call fails; uses `pakodrive.com` |
| WhatsApp Store Links | Active | `src/lib/whatsapp.ts`, `src/lib/whatsappNotification.ts` | `whatsappNotification.ts` contains `pakodrive.com` references (lines 66, 95) |
| WhatsApp Auto-Bot (Baileys) | Active (Separate Worker) | `src/worker/bot.mjs` (1,587 lines), `src/models/WhatsAppRule.ts`, `src/models/WhatsAppBotStatus.ts` | Fails closed without `MONGODB_URI`; uses `@whiskeysockets/baileys@7.0.0-rc14`; `gemini-3.5-flash` typo; unofficial socket ban risk |
| Web Store Chatbot | Active | `src/hooks/useStoreChatBot.ts`, `src/app/api/chat/route.ts`, `src/app/api/chat/sync/route.ts` | Adaptive polling & `no-store` hardened in recent commits |
| Admin Dashboard | Active — Needs BI Upgrade | `src/app/admin/**` (19 pages) | Protected by HttpOnly HMAC session cookie; lacks real P&L (`costPrice`, expenses, COD RTO rate), RBAC, revocation |
| AI Content & Copilot | Active — Heavy | `src/lib/multiAiEngine.ts`, `src/lib/gemini*.ts`, `src/lib/adminAiEngine.ts`, `src/app/api/admin/ai-copilot/route.ts` | Needs centralized budget limits, timeouts, approval workflow, removal from synchronous product `PUT` |
| Social / Video / Carousel Automation | Active — Heavy | `src/lib/carousel/**`, `src/lib/cinematicVideo/**`, `src/lib/viralMotionReelEngine.ts`, `scripts/*`, `.github/workflows/*` | Emits 20 Turbopack dynamic-FS warnings; FFmpeg/resvg/sharp bundled in `package.json`; workflows manual-only |
| Auto Blog Generation | Active — Needs QA | `src/lib/autoBlogService.ts`, `src/lib/geminiBlogGenerator.ts`, `src/app/api/cron/auto-blog/route.ts` | Kill-switch `DISABLE_CRON_JOBS=true` present; needs fact-check/approval/anti-cannibalization |
| SEO / Sitemap / Robots / JSON-LD | Active — Needs Fixes | `src/app/sitemap.ts`, `src/app/robots.ts`, `src/lib/productSeo.ts` | JSON-LD fabricates `4.9` stars & min `18` reviews; `merchantReturnDays: 3` conflicts with 7-day claims; `visually-hidden` stuffed `<h1>` |
| Google Merchant Feed | Active — Needs Fixes | `src/app/api/feeds/google-merchant.xml/route.ts`, `src/app/api/feeds/google-merchant/route.ts` | Uses `/product/${id}` instead of canonical slug; hardcodes `200.00 PKR` shipping |
| Analytics & Pixels | Active — Needs Dedupe Audit | `AnalyticsTracker.tsx`, `src/utils/conversionApi.ts`, `src/app/api/analytics/**` | Batched `/api/analytics` implemented; `conversionApi.ts:13` has `pakodrive.com`; Pixel env vars absent locally |
| Desktop POS (Electron) | Present (Separate Sub-App) | `desktop/` | Good isolation flags verified (`contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`); excluded from root TS check |
| Automated Tests | **MISSING** | None (`scripts/test-*.ts` are manual media scripts) | Zero unit/integration/E2E framework configured; no `test` script in `package.json` |
| Appwrite DB Migration | **NOT PRESENT** | None | Zero SDK/code references; branch name refers to Appwrite Sites hosting |
| OTP High-Value COD Gate | **UNVERIFIED / ABSENT** | Claimed in `PRD.md` / `phases.md` | Not found in `src/app/api/orders/route.ts` checkout flow |
