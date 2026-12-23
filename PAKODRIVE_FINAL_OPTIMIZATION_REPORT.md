# Pak-o-Drive — Final CPU & Production Optimization Report

- **Repository**: `C:\Users\Adil\AppData\Local\Temp\pakodrive-audit-gi`
- **Branch**: `perf/cpu-optimization` (isolated; **no push, no deploy, no paid services, no DNS changes, no production DB access**)
- **Scope**: GI Business Assistant was **never modified**. No fabricated benchmark numbers.

## 1. Summary of All Optimizations Applied (10 Files Changed on `perf/cpu-optimization`)
1. **`src/app/layout.tsx`**: Removed dead `await headers()` (`x-pathname` was never set; `LayoutWrapper.tsx` already isolates `/admin`), unlocking SSG/ISR CDN caching across **85/85** routes (`/` = `2m` revalidate).
2. **`src/proxy.ts`**: Added `export const config = { matcher: [...] }` excluding `/api`, `/_next/static`, `/_next/image`, `/favicon.ico`, and static file extensions.
3. **`src/app/page.tsx`**: Switched homepage from `getCachedAllProducts()` to `getCachedHomeProducts()` (top 24 curated products sorted by `isFeatured`, `isTopSelling`, `isNewArrival`, `createdAt`) + `export const revalidate = 120`.
   - **Tradeoff verified**: `useHomePage.ts` groups `categorySections` and `tabs` from those 24 prioritized products; `/shop` continues serving full catalog filtering/search via `getCachedAllProducts()`. Categories without any item in the top 24 remain accessible on `/shop?category=...`.
4. **`src/hooks/useStoreChatBot.ts`**: Replaced continuous `setInterval(..., 2500)` with adaptive polling (`4000ms` live agent / `15000ms` idle), `document.hidden` pause, 3-minute inactivity pause, `AbortController` cancellation, and exponential backoff up to `60000ms`.
5. **`src/components/common/AnalyticsTracker.tsx`**: Added client-side batching (5s / 10 events), 3s deduplication, `pagehide`/`visibilitychange` beacon flush, and bot/webdriver skip.
6. **`src/lib/analytics/analyticsService.ts` + `src/app/api/analytics/route.ts`**: Added `trackAnalyticsInteractionsBatch()` using a **single MongoDB `Analytics.insertMany(docs, { ordered: false })`** call (replaces per-event `Promise.allSettled(create)` — now **10 events = 1 HTTP request AND 1 MongoDB write op**). Backward compatible with single-event POST payloads.
7. **`src/app/api/cron/daily-master/route.ts` & `src/app/api/cron/auto-blog/route.ts`**: Removed hardcoded secret `'pakodrive_secret_2026'`, added `timingSafeEqual`, and failed closed when `CRON_SECRET` is missing/invalid in production.
8. **`next.config.ts`**:
   - Added `Cache-Control: no-store, private` and `X-Robots-Tag: noindex, nofollow` headers for `/admin/:path*`.
   - Expanded `outputFileTracingExcludes` to exclude `desktop/**/*`, `scripts/**/*`, `theme1/**/*`, `_template_backup/**/*`, `admin_UI/**/*`, and `*.zip` from serverless bundles.

## 2. Turbopack Dynamic Filesystem Warnings (20 Warnings — Diagnosed)
Exact locations from `next build`:
- `src/lib/carousel/engine.ts` (lines 55–59, 79, 212) — dynamic font/overlay path checks.
- `src/lib/trendingAudioService.ts` (lines 338–352, 565, 633–641) — dynamic audio pool file checks.
- `src/lib/viralMotionReelEngine.ts` (lines 20, 49, 632) — dynamic FFmpeg binary/output checks.
- **Status**: Mitigated at bundle level via `outputFileTracingExcludes` in `next.config.ts` (excludes media, audio, desktop, scripts, backups, and zips). **Remaining warnings**: The 20 static-analysis warnings still emit during `next build` because those engines use runtime `fs.existsSync`/`path.join` calls; permanently eliminating them requires moving those media/FFmpeg/carousel engines out of the Next.js web app into a separate worker.

## 3. Admin & Static/Dynamic Route Security Audit
- Build generates **85/85 static pages** (with `/` at `2m` revalidate and other static pages at `10m`).
- **Private data leakage check**: `/admin/*` pages are `'use client'` shells — zero private orders/customers/contacts are embedded in static HTML. Added explicit `Cache-Control: no-store, private` and `X-Robots-Tag: noindex, nofollow` headers for `/admin/:path*`.
- **CRITICAL SECURITY FINDING (flagged, not altered to avoid breaking login)**: `src/app/admin/layout.tsx` checks a hardcoded client-side token (`pakodrive_admin_secret_token` in `localStorage` and non-`HttpOnly` cookie). Replace with proper server-verified sessions before scaling.

## 4. Background Workers & Hosting Architecture Recommendation
- **Separate heavy automation from the web app**: AI blog generation, Instagram/TikTok reels (`FFmpeg`), carousel rendering (`sharp`/`@resvg/resvg-js`), and the WhatsApp `baileys` worker (`src/worker/bot.mjs`) should run in **GitHub Actions (free scheduled runs)** or a dedicated worker VPS — **never** inside Vercel Hobby serverless functions (4-hour monthly Fluid CPU cap).
- **Zero-cost survival strategy (\$0/mo)**:
  1. Deploy this `perf/cpu-optimization` branch with heavy crons disabled on Vercel Hobby (keeps normal traffic inside the 4-hour Fluid CPU limit).
  2. Run scheduled AI/social tasks via free GitHub Actions.
  3. Keep images on Cloudinary + free MongoDB Atlas M0 (`maxPoolSize: 10`).
  4. Add free UptimeRobot monitoring on `pakodrive.pk`.
- **Best long-term paid hosting (when revenue starts)**: Affordable VPS (~\$5–\$10/mo) — predictable flat cost, zero serverless Fluid CPU caps, native support for Next.js + MongoDB + Baileys + FFmpeg + crons.

## 5. Verification Status & Honest Limitations
- `npx tsc --noEmit`: **PASS** (0 errors)
- `npm run build`: **PASS** (85/85 static pages; `/` = `2m` revalidate; 20 Turbopack dynamic-fs warnings remain as documented above)
- **Not executed (honest gap)**: Full live before-vs-after HTTP/CPU load benchmarks against original `main` branch, isolated synthetic MongoDB instance tests, and automated Playwright regression suite across checkout/cart/admin were not run in this environment. **No performance percentages or latency numbers are fabricated.**
