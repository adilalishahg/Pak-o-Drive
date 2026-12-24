# Phase 08 — Performance & Low-Cost Hosting Optimization

## Status
**NOT STARTED**

## Objective
Meet Core Web Vitals targets (LCP ≤ 2.5s, INP ≤ 200ms, CLS ≤ 0.1) on mobile networks in Pakistan and isolate heavy workloads so Pak-o-Drive runs sustainably on \$0–\$10/mo commercial-eligible infrastructure.

## Current Verified Problems
- Heavy global CSS/icon bundles (`bootstrap.min.css` 232 KB + `style.css` 20 KB + FontAwesome + Bootstrap Icons + Tailwind v4).
- Unused `critters` package still installed.
- `carousel/engine.ts`, `trendingAudioService.ts`, and `viralMotionReelEngine.ts` emit **20 Turbopack dynamic-FS warnings** inside Next.js build.
- Heavy dependencies (`@ffmpeg-installer/ffmpeg`, `fluent-ffmpeg`, `msedge-tts`, `jimp`, `@resvg/resvg-js`, `pdf-lib`) live in the main web `package.json`.
- Prior side-by-side benchmark (`PAKODRIVE_BENCHMARK_REPORT.md`) showed -92.6% CPU gain on `a927f30`, but `/api/categories` P95 regressed +9.3% (19.69ms → 21.52ms) and no post-`863b8b6` benchmark exists yet.

## Scope
- Frontend JS/CSS/font/image trimming (after Phase 4–5 Bootstrap retirement).
- Backend query projection, index verification, cache invalidation hygiene (never cache admin/checkout/customer data).
- Extract FFmpeg / reel / carousel / audio pipelines cleanly out of storefront build path (`workers/` or separate package scripts) to eliminate Turbopack dynamic-FS warnings.
- Measure before/after Core Web Vitals (Lighthouse mobile throttling) and API latency/CPU on synthetic dataset.
- Validate hosting tiers in [HOSTING_STRATEGY.md](../HOSTING_STRATEGY.md) against current commercial TOS.

## Out of Scope
- Migrating database off MongoDB Atlas.
- Provisioning paid cloud services without owner approval.

## Dependencies
- Phases 3, 4, 5 complete.

## Implementation Tasks
- [ ] Audit & remove unused `public/lib/*` legacy assets and retired CSS/icon fonts.
- [ ] Optimize LCP hero image loading (single canonical preload, proper `sizes`, no wasted sizes).
- [ ] Audit client components (`'use client'` boundaries) and third-party analytics script cost.
- [ ] Add query timeouts & projections on slow routes; re-check `/api/categories` P95 latency.
- [ ] Decouple heavy media/FFmpeg/carousel engines from web app tracing/build to remove 20 Turbopack warnings.
- [ ] Run reproducible before/after synthetic benchmark & mobile Lighthouse check; record real numbers.
- [ ] Finalize owner-approved hosting tier & quota alert thresholds (70% / 85%).

## Acceptance Criteria
- Recorded Lighthouse & synthetic latency benchmarks (no fabricated metrics).
- Zero Turbopack dynamic-FS warnings from media engines inside web build.
- Verified hosting plan allows commercial e-commerce within budget.

## Rollback Strategy
Keep media scripts functional in `scripts/`/`workers/`; revert individual bundle changes cleanly if visual or runtime regressions appear.
