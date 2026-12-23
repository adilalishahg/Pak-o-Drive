# Pak-o-Drive — Vercel Fluid CPU Optimization & Security Report

- **Repository**: `C:\Users\Adil\AppData\Local\Temp\pakodrive-audit-gi`
- **Branch**: `perf/cpu-optimization` (isolated from `main`; **no push, no deploy, no production DB access**)
- **Framework**: `next@16.3.0-preview.5`, React `19.2.4`, MongoDB/Mongoose `9.7.1`
- **Baseline problem**: Vercel Hobby account exceeded its 4-hour Fluid CPU allowance (`~4.0115 CPU hours`).
- **Scope note**: `GI Business Assistant` was not touched. No credentials exposed. No benchmark numbers fabricated.

## 1. Root Causes Found & Implemented Fixes (8 Files Changed)

| # | Root Cause (CPU / Security Impact) | File Modified | Fix Applied |
| --- | --- | --- | --- |
| 1 | **`await headers()` in `RootLayout` forced 100% of routes dynamic**, completely disabling SSG/ISR CDN caching across the entire site. Moreover, `x-pathname` is never set by `src/proxy.ts`, so `isAdmin` was dead code (already handled client-side in `LayoutWrapper.tsx`). | `src/app/layout.tsx` | Removed `headers()` import and dead `x-pathname`/`isAdmin` branch. Public pages can now be statically generated or ISR-cached. |
| 2 | **Missing `config.matcher` in `src/proxy.ts`** executed the proxy on every static asset, image, font, CSS/JS chunk, and API call. | `src/proxy.ts` | Added `export const config = { matcher: [...] }` excluding `/api`, `/_next/static`, `/_next/image`, `/favicon.ico`, and static file extensions. |
| 3 | **Homepage fetched full product catalog** (`getCachedAllProducts()`) with no route-level `revalidate`. | `src/app/page.tsx` | Switched to existing `getCachedHomeProducts()` (curated 24 products) and added `export const revalidate = 120`. |
| 4 | **Continuous `setInterval(..., 2500)` polling** in chat hook hammered `/api/chat/sync` even when tab was hidden, user was idle, or no live agent was active, with no abort or backoff. | `src/hooks/useStoreChatBot.ts` | Replaced with adaptive polling: `4000ms` only when `isAgentLive`, `15000ms` without live agent, pauses when `document.hidden` or idle > 3 min, `AbortController` cancellation, exponential backoff up to `60000ms`. |
| 5 | **Unbatched `/api/analytics` POST** fired a serverless invocation + DB write on every pageview and interaction (including bots/webdriver). | `src/components/common/AnalyticsTracker.tsx`, `src/app/api/analytics/route.ts` | Added client-side batching (5s / 10 events), 3s deduplication, `pagehide`/`visibilitychange` beacon flush, bot skip, and backward-compatible `{ batch: [...] }` API handling (max 25/request). |
| 6 | **Critical cron auth vulnerability & CPU abuse vector**: `daily-master` had hardcoded fallback secret `'pakodrive_secret_2026'` and both `daily-master` & `auto-blog` failed open when `CRON_SECRET` was unset (`maxDuration = 300` / `120`). | `src/app/api/cron/daily-master/route.ts`, `src/app/api/cron/auto-blog/route.ts` | Removed hardcoded secret, enforced `timingSafeEqual` comparison, and failed closed in production when `CRON_SECRET` is missing/invalid. |

## 2. Next.js Preview → Stable Migration Evaluation
- Currently pinned to `next@16.3.0-preview.5` and `eslint-config-next@16.3.0-preview.5`.
- **Recommendation**: Do **not** upgrade blindly before installing dependencies and running full regression checks. Test moving to a stable `next@16.x` release on this branch once `node_modules` is installed, specifically verifying:
  - `src/proxy.ts` convention compatibility
  - `revalidateTag(tag, 'default')` signature in `src/lib/cache.ts`
  - `sharp@0.35.4`, `@resvg/resvg-js`, and `babel-plugin-react-compiler@1.0.0` compatibility.

## 3. Hosting Compatibility Analysis (No Paid Services Purchased)
| Platform | Fit for Pak-o-Drive | Key Constraint |
| --- | --- | --- |
| **Vercel Hobby** | Viable **after** these fixes if traffic stays modest | 4 hr Fluid CPU/mo cap; heavy `maxDuration=300` cron/AI/reel jobs burn budget fast. Move crons/reels off Hobby! |
| **Vercel Pro** | Easiest migration | Paid monthly seat; still best to keep heavy FFmpeg/AI video scripts on GitHub Actions or worker VPS. |
| **Netlify** | Good for static/ISR storefront | Check Next.js adapter compatibility with `16.3.0-preview.5` and `proxy.ts`; avoid heavy long-running video generation in serverless functions. |
| **Cloudflare Workers** | Low cost for edge caching | Poor fit for native Node deps (`sharp`, `@resvg/resvg-js`, `ffmpeg`, `baileys`, full `mongoose` TCP pooling). |
| **Affordable VPS (Recommended for full stack)** | **Best overall cost/reliability fit** | Predictable flat monthly price, no 4-hour Fluid CPU cap, native support for `next start`, MongoDB pooling, WhatsApp `baileys` bot (`src/worker/bot.mjs`), FFmpeg reels, and cron jobs. |

## 4. Monitoring Recommendations
- Track **Fluid CPU seconds/route** in Vercel Observability (verify `/`, `/shop`, `/product/*`, `/blog/*` serve from CDN as `HIT`/`PRERENDER`).
- Monitor **MongoDB Atlas** ops/sec, active connections (`maxPoolSize: 10` already set in `src/lib/mongodb.ts`), and slow queries (>100ms).
- Alert on `/api/cron/*` unexpected invocations or `401` spikes.
- Watch `/api/chat/sync` and `/api/analytics` request counts per active visitor after rollout.

## 5. Verification Status & Remaining Blockers
- **Git state**: Branch `perf/cpu-optimization` created; `git diff --stat` shows **8 files changed (`+202 / -63`)**. Not committed or pushed.
- **Unverified locally (blocker)**: This isolated checkout (`C:\Users\Adil\AppData\Local\Temp\pakodrive-audit-gi`) has **no `node_modules` installed**, so `tsc --noEmit`, `eslint`, `next build`, Playwright workflows, and before/after HTTP/CPU benchmarks could **not** be executed here. **No performance numbers are fabricated.**
- **Next step before merge**: Run `npm ci` (or `pnpm install --frozen-lockfile`) in an environment with registry access, run `npx tsc --noEmit`, `npm run lint`, and `npm run build`, verify the build output shows static/ISR (`○`/`●`) routes for `/` and public pages, and benchmark `/`, `/api/chat/sync`, and `/api/analytics` locally with synthetic data.
