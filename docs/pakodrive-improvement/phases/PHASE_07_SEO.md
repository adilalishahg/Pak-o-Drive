# Phase 07 — Technical SEO & Organic Growth

## Status
**NOT STARTED**

## Objective
Fix all verified SEO integrity issues, unify canonical URLs on `https://www.pakodrive.pk`, align Google Merchant Center feed with live PDP pricing/availability/slugs, and establish high-quality Pakistan automotive SEO & blog standards.

## Current Verified Problems
- `src/lib/productSeo.ts:223-224` — Fabricated `aggregateRating` (`4.9`, min `18` reviews). *(Also addressed in Phase 1.)*
- `src/lib/productSeo.ts:217` — `merchantReturnDays: 3` vs 7-day claims.
- **17 references** to `pakodrive.com` in `src/`; `bot.mjs` uses bare `pakodrive.pk`; `NEXT_SITE_URL` duplicates `NEXT_PUBLIC_SITE_URL`.
- `src/app/api/feeds/google-merchant.xml/route.ts` — Uses `/product/${id}` instead of slug; hardcodes `200.00 PKR` shipping; checks `stock === 0` only.
- Duplicate feed route (`/api/feeds/google-merchant` + `/api/feeds/google-merchant.xml`).
- `src/app/page.tsx` `visually-hidden` stuffed `<h1>`; typo-stuffed meta keywords in `layout.tsx`.
- Duplicate & off-topic blog slugs observed in offline SSG build output (`generative-ai-autonomous-agents-remote-work-*`, multiple `diy-car-interior-deep-cleaning-*`).

## Scope
- Centralize `getCanonicalSiteUrl()` returning `https://www.pakodrive.pk` and eliminate `pakodrive.com` refs.
- Fix Google Merchant XML feed (canonical slug, dynamic shipping policy, variant-aware stock, dedupe route).
- Audit all dynamic metadata, canonical tags, OpenGraph, BreadcrumbList, Organization, Product/Offer JSON-LD.
- Verify `sitemap.ts` (exclude drafts/private pages) and `robots.ts` (check `/track-order`, filter params).
- Improve blog automation with duplicate detection, cannibalization guard, draft/approval workflow.
- Audit GA4, Search Console, Merchant Center, Meta Pixel/CAPI, TikTok Pixel, PostHog (no duplicate firing).

## Out of Scope
- Doorway pages, keyword stuffing, mass-generated duplicate city pages.
- Fake review schema.

## Dependencies
- Phases 1 & 5 complete.

## Implementation Tasks
- [ ] Replace all 17 `pakodrive.com` references & unify on `NEXT_PUBLIC_SITE_URL`.
- [ ] Verify JSON-LD validity across Home, Category, Product (0-review & multi-review), and Blog pages.
- [ ] Fix Google Merchant XML feed URLs, shipping rules, stock check, and consolidate duplicate endpoint.
- [ ] Replace typo-stuffed meta keywords and hidden `<h1>`.
- [ ] Audit `sitemap.ts` & `robots.ts` outputs against production-like fixtures.
- [ ] Add duplicate/cannibalization checks & approval gate to auto-blog service.
- [ ] Audit analytics/pixel events for deduplication and consent cleanliness.

## Acceptance Criteria
- 0 `pakodrive.com` references remain in `src/`.
- 0 fabricated ratings in JSON-LD.
- Merchant feed items match live PDP URLs, prices, and stock 100%.

## Rollback Strategy
Add 301 redirects for any changed URLs; keep existing product/category/blog slugs untouched.
