# Technical SEO Audit — Pakodrive (`https://www.pakodrive.pk`)

**Audit Date:** 2026-12-24  
**Scope:** Full repository audit (`src/`), live production HTTP/HTML audit (`https://www.pakodrive.pk` & `https://pakodrive.pk`), and read-only MongoDB catalog audit (17 products, 7 categories, 216 published blog posts, 5 approved reviews).

> **Note:** This audit reports only verified findings from the codebase, live HTTP responses, and database records. No search volumes, rankings, or competitor traffic figures are invented.

---

## Executive Summary of Critical Issues

| Priority | Finding | Evidence | Impact |
| --- | --- | --- | --- |
| **P0 — Critical** | **Fake `aggregateRating` in Product JSON-LD** | `src/lib/productSeo.ts:220-226` outputs `ratingValue: product.rating \|\| 4.9` and `reviewCount: Math.max(product.reviewsCount \|\| 0, 18)`. Only **5** genuine `Review` documents exist in MongoDB; product #15 (`BUSHIN Solar Motorcycle`) has `reviewsCount: 0` yet emits `reviewCount: 18`. | Violates Google review snippet policies; risks manual action / loss of rich results. |
| **P0 — Critical** | **Subcategory pages empty / missing products** | Live MongoDB shows `catPerfumes: 0, subPerfumes: 2`. `src/app/category/[slug]/page.tsx` queried only `{ category }`, never `{ subcategory }`. Furthermore, products #14 (`LED Lights & Bulbs`) and #15 (`Car Perfumes & Fresheners`) store un-slugified names instead of category slugs (`car-lights`, `perfumes`). | Target commercial pages like `/category/perfumes` fail to show matching inventory for queries like `"car perfume"`. |
| **P0 — Critical** | **Non-www serves HTTP 200 duplicate instead of 301/308** | Live check: `https://www.pakodrive.pk/` → `200 OK` (294,184 bytes) AND `https://pakodrive.pk/` → `200 OK` (294,184 bytes) with no redirect. | Splits indexing signals and crawl equity between www and apex domain. |
| **P0 — Critical** | **Placeholder Google verification meta tag in production** | Live HTML on all pages emits `<meta name="google-site-verification" content="google-site-verification-token">`. | Broken Search Console verification fallback. |
| **P1 — High** | **Double brand suffix in `<title>` on every page** | `src/app/layout.tsx` sets `title.template: '%s \| ${siteName}'` where MongoDB `siteName` is `"Pak-o-Drive (Pak Drive)"`, while subpages also append `\| Pak-o-Drive`. Live `/shop` title is 107 chars; `/about` is 98 chars; `/category/mobile-accessories` is 93 chars; product page is 85 chars. | Truncated, noisy SERP titles; weakens keyword focus. |
| **P1 — High** | **Homepage canonical inherited globally from `RootLayout`** | `src/app/layout.tsx` defines `alternates: { canonical: activeSiteUrl }`. Any route without an explicit canonical inherits `https://www.pakodrive.pk`. | Risk of pages collapsing onto homepage canonical. |
| **P1 — High** | **Duplicate blog URLs across `/blog/[slug]` vs `/auto/[slug]` & `/general/[slug]`** | `src/app/blog/[slug]/page.tsx` renders identical content as `/auto/[slug]` (108 posts) and `/general/[slug]` (108 posts) with competing self-canonicals. | Duplicate content and split internal link equity. |
| **P1 — High** | **Conflicting Merchant Center feeds & ID-based links** | `/api/feeds/google-merchant.xml` uses `/product/${id}`, shipping `200.00 PKR`, and hardcodes `Vehicles & Parts` category for ALL products (even earbuds). `/api/feeds/google-merchant` uses `/product/${id}` and shipping `0 PKR`. `/feeds/google-shopping.xml` does not exist. | Feed disapprovals, price/shipping mismatch, canonical URL mismatch. |
| **P1 — High** | **Internal links point to `?category=` instead of `/category/[slug]`** | `HomeCleanCategoryStrip.tsx` and `ProductDetailInteractive.tsx` link to `/shop?category=...` instead of canonical `/category/[slug]`. | Starves indexable category pages of internal PageRank. |
| **P1 — High** | **Homepage `visually-hidden` `<h1>` & empty `/shop` `<h1>`** | Live `/` has `className="visually-hidden"` `<h1>` containing `"Pakistan's #1 Car Accessories"`; live `/shop` returns empty `<h1>`. | Weak accessibility & unclear primary topic heading. |
| **P1 — High** | **Hardcoded automotive-only positioning** | Homepage, `/shop`, `/about`, `SiteInfo`, `ProductSeoGenerator`, and JSON-LD (`AutoPartsStore`) assume automotive-only products despite general e-commerce expansion. | Blocks ranking for bike, mobile, electronics, home & daily-use categories. |
| **P2 — Medium** | **Contradictory return policy signals** | `SiteInfo` says **30 days**; `ProductDetailInteractive.tsx` says **7 days**; `productSeo.ts` schema says **3 days**; `CommercePolicy` fallback says **7 days**. | Trust and Merchant Center policy mismatch risk. |
| **P2 — Medium** | **Hardcoded fake WhatsApp number on category page** | `src/app/category/[slug]/page.tsx` uses `https://wa.me/923000000000` and hardcoded earbuds FAQ on non-earbud categories. | Broken customer orders and irrelevant content. |
| **P2 — Medium** | **Artificial `lastmod` on static routes in `sitemap.xml`** | `src/app/sitemap.ts` assigns `new Date()` on every request for static pages; does not filter draft/`noindex` products; single flat sitemap instead of segmented sitemaps. | Reduces crawler trust in `<lastmod>`. |
| **P2 — Medium** | **No slug history / 301 redirect tracking** | `Product` and `Category` models have no `previousSlugs` array; renaming a slug breaks indexed URLs. | 404s and lost equity on slug changes. |
| **P2 — Medium** | **Keyword-stuffed `meta keywords`, `alternateName`, & descriptions** | `productSeoGenerator.ts` injects typos (`pakdriv`, `pakdrv`), Urdu/Roman aliases, and `(keyword, list)` suffixes directly into meta descriptions. | Spammy snippets; Google ignores `meta keywords`. |
| **P2 — Medium** | **Global `FAQPage` schema injected on every route** | `src/app/layout.tsx` emits identical `FAQPage` JSON-LD on cart, checkout, product, and policy pages. | Inappropriate structured data outside FAQ page. |
| **P2 — Medium** | **Unsupported marketing claims** | `"Pakistan's #1"`, `"Guaranteed best prices"`, `"25,000+ Satisfied Drivers Nationwide"` appear in metadata/defaults without verified evidence. | Trust & Merchant Center editorial risk. |
| **P2 — Medium** | **Missing admin SEO fields & centralized dashboard** | Product model lacks `brand`, `sku`, `gtin`, `mpn`, `primaryKeyword`, `relatedKeywords`, `canonicalUrl`, `seoNoIndex`, `ogTitle`, `ogDescription`, `ogImage`, `imageAlts`, `seoManualOverrides`, `isActive`, `previousSlugs`, `faqs`. Category model lacks SEO fields. | Admins cannot manage SEO cleanly or protect manual edits. |
| **P3 — Low** | **Native `confirm()` in `useAdminCategories.ts`** | Line 233 calls `window.confirm()`, violating workspace Rule #7. | Poor UX & rule violation. |
| **P3 — Low** | **Legacy `pakodrive.com` / `support@pakodrive.com` default references** | Found in `SiteInfo.ts` privacy policy default. | Brand/contact drift. |

---

## Live Production Verification Checklist

| Check | Status | Notes |
| --- | --- | --- |
| Product content in initial SSR HTML | **Pass** | Product name, price, description render server-side in HTML. |
| Google can crawl product detail pages | **Pass** | HTTP 200, `index, follow`, valid `<a href="/product/...">`. |
| Category pages have permanent URLs | **Partial** | `/category/[slug]` exists, but internal links use `/shop?category=`, and subcategory queries failed. |
| Accidental `noindex` on public pages | **Pass** | Public pages return `index, follow`; `/admin/*` returns `X-Robots-Tag: noindex, nofollow`. |
| `robots.txt` blocks critical resources | **Needs Fix** | `/api/*` blocks `/api/og/card` (used for OG images); must explicitly `Allow: /api/og/`. |
| Canonical tags accuracy | **Needs Fix** | Global canonical in `RootLayout`; non-www duplicate 200; `/blog/[slug]` duplicates `/auto/[slug]` & `/general/[slug]`. |
| Duplicate metadata across products | **Partial** | Unique product titles exist, but several exceed 80 chars due to double brand template; product #13 truncated with `...`. |
| Thin descriptions | **Needs Fix** | Products #16 (`258` chars) and #17 (`280` chars) are thin; others rely heavily on generic copy. |
| HTTP status codes | **Needs Fix** | Apex `pakodrive.pk` returns `200` instead of `301`/`308` to `www.pakodrive.pk`. |
| XML Sitemap coverage | **Partial** | Live `/sitemap.xml` returns 252 URLs (7 categories, 17 products, 108 auto, 108 general), but lacks `isPublished`/`seoNoIndex` filtering, image entries, and accurate static `lastmod`. |
| About page ranking ahead of Homepage | **Plausible Cause Found** | Likely influenced by: (1) non-www/www split, (2) `visually-hidden` keyword-stuffed homepage `<h1>`, (3) `title.template` duplication, (4) `AutoPartsStore` schema / automotive-only homepage metadata mismatching broader queries, (5) weak homepage internal linking hierarchy. *Note: Actual Google Search Console indexing/query data is required to confirm exact cause.* |
| Category filter URL duplicates | **Needs Fix** | `/shop?category=...&sort=...&minPrice=...` has no `noindex`/canonical hygiene for filter combinations. |
| Homepage HTML payload | **Monitor** | Live `/` HTML is ~294 KB (heavy inline JSON/payloads); optimize where safe without breaking design. |

---

## Verified MongoDB Catalog Snapshot (Read-Only)

- **Products:** 17 total
  - 15 under `car-accessories` (including misassigned `3M Tape` → `exterior-mirrors`), 1 under `mobile-accessories`, 1 under un-slugified `Car Perfumes & Fresheners` (BUSHIN Solar Motorcycle Perfume), 1 under un-slugified `LED Lights & Bulbs` (Safety & Style LED Combo).
  - Product #12 has typo `Freshner` in name, slug, and SEO title.
  - Product #13 has truncated `seoTitle` ending with `...`.
  - Product #15 has `reviewsCount: 0`.
  - Products #16 & #17 have thin descriptions (258 & 280 chars).
- **Categories:** 7 total (`mobile-accessories`, `car-accessories`, `perfumes`, `car-care-polish`, `car-lights`, `exterior-mirrors`, `earbuds-audio`).
- **Blog Posts:** 216 published (`108` auto, `108` general).
- **Verified `Review` Docs:** 5 approved reviews total in `reviews` collection.
