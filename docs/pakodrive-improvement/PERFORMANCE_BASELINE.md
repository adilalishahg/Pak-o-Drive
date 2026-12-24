# Performance Baseline — Pak-o-Drive

> **Strict rule:** Only actual executed command outputs and verified historical reports are recorded below. No fabricated metrics.

## 1. Phase 0 Executed Baseline Checks (2026-12-24, Branch `codex/pakodrive-appwrite`, `863b8b6`)

| Check | Command | Exit Code | Duration | Result |
| --- | --- | ---: | ---: | --- |
| TypeScript | `npx tsc --noEmit` | `0` | `35.0s` | **PASS** (0 errors) |
| Prod Dependency Audit | `npm audit --omit=dev --json` | `1` | `<10s` | **FAIL** — 19 vulnerabilities: `2` critical, `13` high, `4` moderate |
| ESLint (full repo) | `npm run lint` | *Canceled (~4m)* | — | Config scans non-app dirs (`desktop/`, `_template_backup/`, `theme1/`, `admin_UI/`, `graft/`) |
| ESLint (`src/` scoped) | `npx eslint src` | `1` | `235.5s` | **FAIL** — **903 problems (723 errors, 180 warnings)**; 13 errors & 1 warning auto-fixable. Also falsely runs `react-hooks/rules-of-hooks` on `src/worker/bot.mjs` & `whatsapp-worker.ts` (`useMultiFileAuthState`) |
| Production Build (offline isolated DB) | `npm run build` (with `MONGODB_URI=mongodb://127.0.0.1:27099/phase0_offline?serverSelectionTimeoutMS=500`, `DISABLE_CRON_JOBS=true`) | `0` | `289.9s` | **PASS** — Compiled `2.1min`, TS `45s`, `179` static/SSG pages generated (`/shop` = `2m` revalidate, `/cart`/`/checkout`/`/admin/*` = `10m` static shells). **1** Turbopack dynamic-FS warning (`src/lib/instagramReelPostService.ts:214:33`). Note: duplicate/off-topic blog fallback slugs also surfaced in SSG output. |
| Automated Tests | None | — | — | **MISSING** (no `test` script in `package.json`) |

### Phase 1 Post-Implementation Checks (2026-12-24)

| Check | Command | Exit Code | Duration | Result |
| --- | --- | ---: | ---: | --- |
| TypeScript | `npm run typecheck` | `0` | `58.1s` | **PASS** (`0` errors) |
| Unit + API Security Tests | `npm run test:unit` | `0` | `24.0s` | **PASS** (`19 / 19` tests) |
| Integration Tests (`MongoMemoryReplSet`) | `npm run test:integration` | `0` | `13.8s` | **PASS** (`8 / 8` ACID transaction tests) |
| Prod Dependency Audit | `npm audit --omit=dev --json` | `1` | `<10s` | **`0` critical**, `13` high, `3` moderate (`16` total; down from `2` crit / `19` total) |
| ESLint (Phase 1 fixed files) | `npx eslint src/hooks/useAdminCommercePolicy.ts src/models/Product.ts src/components/common/RecentSalesNotification.tsx` | `0` | `26.6s` | **PASS** (`0` errors, `0` warnings) |
| Production Build (offline isolated DB) | `npm run build` (`127.0.0.1:27099`, `DISABLE_CRON_JOBS=true`) | `0` | `219.9s` | **PASS** — Compiled `82s`, TS `86s`, `88/88` static pages, `1` Turbopack warning (`instagramReelPostService.ts:214:33`). *Note: confirmed earlier `179`-page count came from pre-existing live DB cache, meaning off-topic/duplicate blog slugs live in MongoDB Atlas (Phase 7).* |

### Phase 2 Post-Security Checks (2026-12-24 — `next@16.5.3`)

| Check | Command | Exit Code | Duration | Result |
| --- | --- | ---: | ---: | --- |
| Prod Dependency Audit | `npm audit --omit=dev --json` | `0` | `<5s` | **PASS — `0` vulnerabilities** (`0` crit, `0` high, `0` mod, `0` low; down from `19` in Phase 0) |
| TypeScript | `npm run typecheck` | `0` | `61.2s` | **PASS** (`0` errors) |
| Unit + API Security Tests | `npm run test:unit` | `0` | `56.5s` | **PASS** (`21 / 21` tests) |
| Integration Tests (`MongoMemoryReplSet`) | `npm run test:integration` | `0` | `61.4s` | **PASS** (`8 / 8` ACID transaction tests) |
| Production Build (offline isolated DB) | `npm run build` (`next@16.5.3`, `127.0.0.1:27099`, `DISABLE_CRON_JOBS=true`) | `0` | `244.8s` | **PASS** — Compiled `102s`, TS `44s`, `83/83` static pages, `1` Turbopack warning (`instagramReelPostService.ts:214:33`) |

## 2. Asset & Codebase Weight Snapshot (Measured Directly)

| Metric | Value |
| --- | --- |
| Files in `src/` | `511` |
| API route handlers | `62` |
| Mongoose models | `19` |
| Custom hooks | `51` |
| Components | `192` |
| App Router `page.tsx` routes | `41` |
| `src/app/bootstrap.min.css` | `232,808` bytes |
| `src/app/globals.css` | `36,285` bytes |
| `src/app/style.css` | `20,581` bytes |
| `src/components/admin/trending/trends.module.css` | `10,514` bytes |
| `public/lib/` CSS (animate, lightbox, owlcarousel) | `~58,000` bytes |
| `: any` / `as any` occurrences in `src/` | `572` |
| `src/worker/bot.mjs` | `1,587` lines |

## 3. Prior Recorded Benchmark (Historical Reference — NOT Re-Run in Phase 0)

From root [`PAKODRIVE_BENCHMARK_REPORT.md`](../../PAKODRIVE_BENCHMARK_REPORT.md) (`main` `ab59b41` → `perf/cpu-optimization` `a927f30`, 500 synthetic products in `MongoMemoryServer`, 3,600 requests):
- Total CPU: `87.407s` → `6.437s` (**-92.6%**)
- Peak Memory: `502.8 MB` → `354.6 MB` (**-29.5%**)
- `/` Avg Latency: `499.96 ms` → `39.96 ms` (**-92.0%**), Gzip: `347 KB` → `29.7 KB`
- `/shop` Avg Latency: `761.49 ms` → `21.59 ms` (**-97.2%**), Gzip: `348 KB` → `23.9 KB`
- Note: `/api/categories` P95 regressed `19.69 ms` → `21.52 ms` (**+9.3%**).
- **Gap:** No benchmark has been re-run on current HEAD `863b8b6`, and no Lighthouse mobile Core Web Vitals (LCP/INP/CLS) measurement has been captured yet. Both are queued for Phase 8.

## 4. Core Web Vitals Targets (Unmeasured Baseline)

| Metric | Target | Current Phase 0 Status |
| --- | --- | --- |
| LCP | `≤ 2.5s` | **NOT MEASURED** (scheduled Phase 8) |
| INP | `≤ 200ms` | **NOT MEASURED** (scheduled Phase 8) |
| CLS | `≤ 0.1` | **NOT MEASURED** (scheduled Phase 8) |
