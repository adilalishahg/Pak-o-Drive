# SEO Strategy — Pak-o-Drive

## 1. Verified Technical SEO Audit Findings (Phase 0)

| Item | Current State | Risk | Target Fix (Phase 7) |
| --- | --- | --- | --- |
| Product JSON-LD `aggregateRating` | `src/lib/productSeo.ts:221-227` outputs `ratingValue: product.rating || 4.9` and `reviewCount: Math.max(product.reviewsCount || 0, 18)` | **Critical — Google Rich Results spam / manual action risk** | Omit `aggregateRating` entirely when verified approved `reviewsCount === 0` |
| Product Return Policy Schema | `src/lib/productSeo.ts:217` declares `merchantReturnDays: 3` | High — contradicts legacy docs claiming 7 days | Sync from centralized policy config once owner confirms |
| Google Merchant Feed URLs | `src/app/api/feeds/google-merchant.xml/route.ts:35` outputs `/product/${id}` instead of `/product/${p.slug || id}` | High — canonical URL mismatch vs sitemap | Use canonical slug URL + zone/free shipping logic + variant-aware stock |
| Google Merchant Shipping | Hardcoded `200.00 PKR` flat rate | Medium — inaccurate pricing for Twin Cities / Sindh / Remote / >threshold | Derive from centralized shipping policy |
| Canonical Domain Drift | **17 references** to `pakodrive.com` in `src/` (incl. `layout.tsx`, `newsletter/route.ts`, `conversionApi.ts`, `couriers/index.ts`, `whatsappNotification.ts`, `SiteInfo.ts`) + `bot.mjs` uses bare `pakodrive.pk` | Medium — split brand signals & broken links | Centralize canonical URL helper (`https://www.pakodrive.pk`) & standardize `NEXT_PUBLIC_SITE_URL` |
| Homepage `<h1>` | `src/app/page.tsx:59` renders a `visually-hidden` keyword-stuffed `<h1>` | Medium — poor accessibility & dated SEO pattern | Render a clean, visible, natural automotive hero `<h1>` |
| Metadata Keywords | `src/app/layout.tsx:54-72` includes typo-stuffed keywords (`pakdriv`, `pakdrv`, `pakdrives`) | Low — meta keywords ignored by Google | Clean concise brand/category metadata |
| Sitemap (`src/app/sitemap.ts`) | Dynamic products, categories, blogs + static policy pages | Good base — verify `/blog` vs `/auto`/`/general`, filter unpublished/draft items | Ensure `slug` uniqueness & accurate `lastModified` |
| Robots (`src/app/robots.ts`) | Correctly disallows `/admin`, `/api`, `/checkout`, `/cart`, `/order-confirmation` | Good — also verify `/track-order` indexing preference | Review query-param/filter crawl hygiene |
| Duplicate `/api/feeds/` routes | Both `google-merchant.xml/route.ts` and `google-merchant/route.ts` exist | Low — risk of drift | Consolidate or share one builder helper |

## 2. Pakistan-Focused Organic Growth Plan (Phase 7 — Multi-Category Brand)

Focus ONLY on topics backed by genuine stocked inventory and helpful buying expertise:
- **Brand & multi-category hubs:** Position Pak-o-Drive as a trusted multi-category Pakistan COD shopping destination while keeping strong automotive category authority (car accessories, detailing, perfumes, LED lighting, Rawalpindi / Islamabad dispatch hub).
- **Vertical expansion rule:** Add dedicated category/collection landing pages only when genuine in-stock products exist (avoid thin or empty category pages).
- **Vehicle-specific landing pages** (only when compatible products exist): Suzuki Alto, Mehran, Cultus, Toyota Corolla, Honda Civic.
- **Anti-spam rule:** No doorway pages, no keyword stuffing, no mass-generated duplicate city pages.

## 3. Blog Automation Quality Gate
- Duplicate topic detection & keyword cannibalization check before drafting.
- Human approval workflow (default `isPublished: false`).
- Fact-check specs against real product catalog data.
- Natural writing style + relevant internal links to real in-stock products/categories.

## 4. Analytics & Merchant Verification
- Audit GA4, Google Search Console, Google Merchant Center, Meta Pixel/CAPI, TikTok Pixel, PostHog.
- Remove duplicate event firing; track server-authoritative order IDs for deduplication.
- Never claim ranking gains without real Search Console data.
