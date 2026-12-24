# Current State Audit — Pak-o-Drive (Verified Phase 0)

> **Audit Date:** 2026-12-24  
> **Branch / Commit:** `codex/pakodrive-appwrite` (`863b8b6`)  
> **Rule:** Every finding below is backed by actual source code inspection or executed command output. Legacy claims contradicting source code are explicitly called out.

---

## 1. Executive Summary

Pak-o-Drive is a **functional, actively developed Next.js 16 + React 19 + MongoDB/Mongoose 9 e-commerce monolith** with strong recent performance and admin-auth hardening commits (`eec6ab7` → `863b8b6`). However, it is **NOT ready to be declared "100% production-ready"** (contradicting `PAKODRIVE_COMPREHENSIVE_AUDIT_REPORT.md`). Four critical problem clusters require immediate Phase 1–2 action before any visual redesign:

1. **Customer Trust & SEO Integrity Crisis:** Fabricated JSON-LD ratings (`4.9`, min `18` reviews), hardcoded "14 viewers" / "14 shoppers", fabricated "Verified COD Order" popups, random review counts on bulk import, hardcoded `|| 14` / `|| 15` / `|| 140+` fallbacks, and auto-verified/auto-approved reviews with a `reviewCount` typo.
2. **Commerce & Inventory Consistency Defects:** Bundles bypass component stock decrements and expiry checks; no MongoDB transactions or `InventoryMovement` ledger; flawed 20s phone-only duplicate-order check; broken order state transitions with no cancel/return restock; 4 conflicting shipping policies + 3-day vs 7-day return policy conflict; silent **fake courier tracking numbers**.
3. **Security & Dependency Vulnerabilities:** `npm audit --omit=dev` found **19 vulnerabilities (2 Critical, 13 High, 4 Moderate)** including `mongoose`, `mongodb`, preview `next@16.3.0-preview.5`, `sharp`, `postcss`, `dompurify`, `mammoth`, and unused `critters`. Source audit also caught reflected XSS + missing OAuth CSRF `state` + missing admin guard in LinkedIn callback, mass assignment in `PUT /api/products/[id]`, unvalidated local-fallback uploads, and historical `MONGODB_URI` rotation dependency.
4. **Operational & Quality Gaps:** Zero automated test suite (`package.json` has no `test` script); dual lockfiles; CSS framework collision (232 KB Bootstrap + Tailwind v4 + `style.css` + 3 icon libraries); 17 `pakodrive.com` domain drift refs; root clutter (`%USERPROFILE%/`, `python.zip`, `python_installer.exe`, `Electro-Bootstrap-1.0.0.zip`).

---

## 2. Independent Verification of Legacy Audit Reports

| Legacy Claim (Source Doc) | Actual Source Code Reality | Verdict |
| --- | --- | --- |
| "Appwrite migration" implied by branch name `codex/pakodrive-appwrite` | **0 Appwrite SDK deps** in `package.json`, **0 imports** in `src/`. `FREE_HOSTING_RECOVERY.md` uses `pak-o-drive.appwrite.network` purely as hosting. DB is **MongoDB + Mongoose `^9.7.1`**. | **CORRECTED** |
| "100% production-ready / 98/100 Best-in-Class" (`PAKODRIVE_COMPREHENSIVE_AUDIT_REPORT.md`) | Critical trust, inventory, review, fake-CN, and CVE issues exist in live code. | **REJECTED** |
| "5 remaining legacy hooks reference `localStorage.getItem('admin_token')`" (`PAKODRIVE_RELEASE_READINESS.md`) | `0` occurrences of `admin_token` remain in `src/` (removed in `f2d475b`). | **STALE (FIXED)** |
| "Storefront 100% clean of `alert`/`confirm`; several in admin" (`PAKODRIVE_COMPREHENSIVE_AUDIT_REPORT.md`) | Only **1** `confirm()` remains: `src/hooks/useAdminCategories.ts:232`. | **MOSTLY FIXED (1 left)** |
| "2-Step OTP Verification for COD > PKR 10,000 is live" (`PRD.md` / `phases.md`) | Not enforced in `src/app/api/orders/route.ts`. | **UNVERIFIED / ABSENT** |
| "Automated PostEx/Trax/Leopards/TCS booking live" (`PAKODRIVE_COMPREHENSIVE_AUDIT_REPORT.md`) | PostEx/Trax HTTP calls exist, but missing keys or failures silently return `success: true` with a **random fake CN** (`src/lib/couriers/index.ts:112-135`). Leopards/TCS/CallCourier have **no API calls** at all. | **MISLEADING** |
| "Partial stock decrement fixed via `finally` rollback" (commit `1af9c06`) | Improved vs before, **but** no DB transaction (crash loses stock), no ledger, bundles skip stock completely, `stockLimit < 0` skips checks, and cancel/return never restores stock. | **PARTIAL** |
| "All 62 API routes protected" (commit `8f7ad3d` / `70997bd`) | All 10 `[id]` routes & checked admin routes enforce `isAdminAuthenticated()`; cron routes enforce `CRON_SECRET`. **Gap:** `src/app/api/auth/linkedin/callback/route.ts` lacks admin auth & CSRF `state`; `POST /api/reviews` lacks rate limit/verification. | **MOSTLY TRUE (gaps remain)** |
| "20 Turbopack dynamic-fs warnings" (`PAKODRIVE_FINAL_OPTIMIZATION_REPORT.md`) | Commit `3745f8b` silenced the earlier 20 warnings. Isolated Phase 0 `next build` emitted **1 warning**: `src/lib/instagramReelPostService.ts:214:33`. | **STALE (1 left)** |
| "Electron POS strictly isolated" (`PRD.md` / `rules.md`) | `desktop/src/main/window.ts` sets `nodeIntegration: false`, `contextIsolation: true`, `sandbox: true`, `webSecurity: true`. | **VERIFIED** |

---

## 3. Detailed Verified Findings (With File:Line Evidence)

### Critical
1. **Fake JSON-LD ratings & review count floor:** `src/lib/productSeo.ts:221-227` (`ratingValue: product.rating || 4.9`, `reviewCount: Math.max(product.reviewsCount || 0, 18)`).
2. **Fake live viewer / shopper urgency:** `src/components/product/StockUrgencyBanner.tsx:69` (`14 people are viewing this product right now`), `src/components/product/ProductActions.tsx:110` (`14 shoppers are viewing this item right now`).
3. **Fake "Verified COD Order" popups:** `src/components/common/LiveSalesNotification.tsx` → `src/hooks/useRecentSales.ts` → `src/lib/constants.ts:148-157` (`RECENT_SALES_NOTIFICATIONS`, includes leftover electronics items like `"Wireless Earbuds Pro"`, `"65W GaN Fast Charger"`).
4. **Fake fallback ratings / order counts across UI & import:**
   - `src/app/api/products/import/route.ts:185-186` (`rating: Number(item.rating || 5)`, `Math.floor(Math.random() * 20) + 5`).
   - `src/components/blog/ViralProductSpotlight.tsx:146-148` (`|| 4.9`, `|| 140+ Twin Cities orders`).
   - `src/components/blog/ArticleFeaturedProducts.tsx:132` (`|| 5`).
   - `src/components/product/ProductCardList.tsx:156,162` (`|| 5`, `|| 14`).
   - `src/components/product/ProductCardModern.tsx:246,251` (`|| 15`).
   - `src/components/product/ProductDetailInteractive.tsx:111,119,373` (`|| 5`, `'5.0'`).
   - `src/components/product/ProductReviewsSection.tsx:121` (`stats.totalReviews || allReviewsCount || 1`).
5. **Broken Review Trust & Sync Typo:** `src/app/api/reviews/route.ts:57,73,129,130,148` + `src/models/Review.ts:62-70` (defaults `isVerifiedBuyer: true`, `isApproved: true`, `averageRating || 5`, updates typo `reviewCount` instead of `reviewsCount`).
6. **Bundle Stock Bypass & Missing Expiry Check:** `src/app/api/orders/route.ts:138-163` (`continue; // Bundle items bypass individual single-product stock decrements`; never checks `isActive`/`startDate`/`expiryDate`).
7. **Non-transactional Stock + Flawed Duplicate Check + Hardcoded Discount:** `src/app/api/orders/route.ts:116-128,277` (20s raw-phone duplicate guard, `onlineDiscount = 150`, no ledger, `stockLimit < 0` bypass).
8. **Order Lifecycle & Missing Restock:** `src/app/api/orders/[id]/route.ts:44-63` (no transition guard, no `Confirmed`/`Packed`/`Returned`, no restock on cancel, permanent `DELETE`).
9. **Production Critical CVEs:** `npm audit --omit=dev` → `mongoose` (prototype pollution, missing `sanitizeFilter`), `mongodb` (SRV redirect, timeout leak).
10. **Historical `MONGODB_URI` Exposure:** Documented in `MONGODB_CREDENTIAL_ROTATION_CHECKLIST.md`; owner rotation must be verified.

### High
11. **Fake Courier CN Fallback:** `src/lib/couriers/index.ts:112-135` + `src/app/api/orders/[id]/courier/route.ts` silently generate fake tracking IDs and mark orders `Shipped`.
12. **LinkedIn OAuth Callback Reflected XSS + No CSRF `state` + No Admin Guard:** `src/app/api/auth/linkedin/callback/route.ts:15-17` interpolates raw `errorDescription || error` into HTML.
13. **Product Update Mass Assignment & Synchronous AI Call:** `src/app/api/products/[id]/route.ts:41-66` spreads raw `body` into `{ $set: body }` and runs `generateAiProductSeo()` inline.
14. **Upload Hardening Gaps:** `src/app/api/upload/route.ts:44-100` (no size limit before `arrayBuffer()`, trusts client MIME/ext, local disk fallback).
15. **13 High CVEs in prod deps:** `next@16.3.0-preview.5`, `sharp`, `postcss`, `dompurify`, `mammoth`, `es-toolkit`, `@xmldom/xmldom`, `critters` chain (5 packages, **unused**), `nanoid`, `source-map-js`.
16. **4 Conflicting Shipping Policies + Return Policy Conflict:**
    - `src/lib/constants.ts:103` (`FREE_SHIPPING_THRESHOLD: 2500`, `STANDARD_DELIVERY_FEE: 199`)
    - `src/lib/constants.ts:132` & `src/app/layout.tsx:37` (`Free Delivery on 2+ Products`)
    - `src/lib/shippingRates.ts` (Twin Cities Free, Punjab/KPK 200 / free @ 5k, Sindh 300 / 50% @ 5k / free @ 8k, Remote 350 / 50% @ 5k / free @ 8k, Default 250)
    - `src/app/api/feeds/google-merchant.xml/route.ts:57` (`200.00 PKR` flat)
    - `src/lib/productSeo.ts:217` (`merchantReturnDays: 3`) vs legacy docs (`7` days).
17. **Zero Automated Test Suite:** No `test` script in `package.json`; no Vitest/Jest/Playwright config.

### Medium / Low
18. **Canonical Domain & Env Var Drift:** 17 `pakodrive.com` refs in `src/`, bare `pakodrive.pk` in `bot.mjs`, `NEXT_SITE_URL` duplicating `NEXT_PUBLIC_SITE_URL`.
19. **Merchant Feed Canonical Mismatch:** `google-merchant.xml/route.ts:35` outputs `/product/${id}` instead of slug.
20. **Security Header Conflicts:** `next.config.ts` (`X-Frame-Options: SAMEORIGIN`, no HSTS/Permissions-Policy, `'unsafe-inline' 'unsafe-eval'` CSP) vs `netlify.toml` (`X-Frame-Options: DENY`).
21. **9/10 `[id]` API Routes Missing `ObjectId.isValid` & Raw `error.message` Leaks; Unescaped `$regex` in `GET /api/orders`; Cron `?secret=` query param leaks.**
22. **In-Memory Rate Limiter & 52/62 API Routes Unthrottled.**
23. **CSS & Template Bloat:** `bootstrap.min.css` (232 KB) + `globals.css` (36 KB) + `style.css` (20 KB) + 3 icon libs; Echo smart speaker hero fallback (`src/app/page.tsx:35`); `visually-hidden` stuffed `<h1>` (`src/app/page.tsx:59`).
24. **Bot & Workflow Hygiene:** `src/worker/bot.mjs` (1,587 lines, `gemini-3.5-flash` typo, unofficial Baileys RC); `deploy-alwaysdata.yml` (`continue-on-error: true`, `exit 0`, hardcoded host/user).
25. **Repository Hygiene:** `572` `any` occurrences, dual lockfiles (`package-lock.json` + `pnpm-lock.yaml`), Node drift (`20`/`22`/`24`), incomplete `.env.example`, stray root files (`%USERPROFILE%/`, `python.zip`, `python_installer.exe`, `Electro-Bootstrap-1.0.0.zip`), 1 remaining `confirm()` (`useAdminCategories.ts:232`).
