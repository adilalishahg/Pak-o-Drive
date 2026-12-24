# Master SEO Transformation Plan — Pakodrive

**Brand:** Pakodrive / Pak-o-Drive  
**Canonical Domain:** `https://www.pakodrive.pk`  
**Target Market:** Pakistan (General multi-category e-commerce: Automotive, Bike, Mobile, Electronics, Home & Lifestyle, Daily-Use Gadgets)

> **Commitment:** Never guarantee rankings or indexing. Build the cleanest, strongest legitimate technical, structured data, content, and feed architecture aligned with Google Search Essentials.

---

## Phased Implementation Roadmap

| Phase | Title | Scope | Status |
| --- | --- | --- | --- |
| **SEO-01** | Technical Audit & Baseline | Repository audit, live HTTP/HTML inspection, MongoDB catalog audit, prioritized findings | Completed |
| **SEO-02** | Database & SEO Architecture | Backward-compatible Mongoose schema extensions (`Product`, `Category`, `BlogPost`, `SiteInfo`), shared `src/lib/seo/` engine, canonical helper, policy-synced return/shipping resolvers | In Progress |
| **SEO-03** | Dynamic Product SEO Engine | Deterministic template-based SEO generator (no paid API required), manual override locks, preview & regenerate flow, clean titles/descriptions/alt text, `previousSlugs` 301 redirects | Pending |
| **SEO-04** | Category & Subcategory SEO | Dynamic category/subcategory pages querying both `category`, `subcategory`, and descendants; parent/child breadcrumbs; category FAQs; buying guide links; unique meta | Pending |
| **SEO-05** | Homepage & Public Route SEO | Multi-category brand positioning (remove `"#1"` claims), visible `<h1>`, clean `title.template` (no double brand suffix), remove global canonical & global FAQPage schema, `/blog/[slug]` 308 redirect | Pending |
| **SEO-06** | Admin SEO Management | Dedicated SEO tab in Product Add/Edit, SEO fields in Category Add/Edit, centralized `/admin/seo` dashboard with completeness rules, duplicate detection, bulk actions (preview + confirm + error report), CSV export, GSC status hook | Pending |
| **SEO-07** | Structured Data & Rich Results | Valid JSON-LD (`Organization`/`OnlineStore`, `WebSite`, `BreadcrumbList`, `Product`, `Offer`, `ProductGroup`, `ItemList`, `BlogPosting`, `MerchantReturnPolicy`, `OfferShippingDetails`). Zero fake ratings or GTINs | Pending |
| **SEO-08** | Sitemap, Robots, Canonical & Indexing | Segmented sitemaps (`/sitemap.xml` index + `sitemap-products.xml`, `sitemap-categories.xml`, `sitemap-pages.xml`, `sitemap-blog.xml` with image entries & true `lastmod`), clean `robots.txt`, non-www → www 308 redirect, filter/search `noindex` | Pending |
| **SEO-09** | Google Merchant Center & Product Feed | Unified `/feeds/google-shopping.xml` (plus `/api/feeds/google-merchant.xml` aliasing the same builder), policy-derived shipping, real brand/SKU/GTIN/MPN, proper Google product category mapping, variant support, diagnostics | Pending |
| **SEO-10** | Image SEO & Performance | Clean alt text generation & management, dual-layer uncropped presentation, responsive `sizes`, WebP/AVIF, explicit dimensions, `priority` on hero/LCP images, lazy loading below fold | Pending |
| **SEO-11** | Content & Internal Linking | Multi-category internal linking (`/category/[slug]` everywhere), related products/categories, buying guide links, internal search synonym mapping, blog canonicalization | Pending |
| **SEO-12** | Existing Product Optimization | Safe, non-destructive enrichment script for all 17 existing products (SEO title/desc/alt text/category normalization/keyword mapping) preserving prices, stock, orders, and reviews | Pending |
| **SEO-13** | Testing, Deployment Readiness & Monitoring | Automated Vitest SEO suite covering metadata, JSON-LD, sitemap, robots, feed, redirects, lifecycle; TypeScript check, lint, production build, HTML/browser inspection | Pending |

---

## Non-Negotiable Safety Principles

1. **Zero fabrication:** No fake ratings, review counts, GTINs, stock, search volumes, delivery guarantees, or `"#1"` claims.
2. **Preserve business-critical data:** Prices, inventory, orders, reviews, auth, checkout, COD, and images remain intact.
3. **Preserve indexed URLs:** Use `previousSlugs` + HTTP 308/301 permanent redirects whenever a slug changes.
4. **Protect manual SEO:** Auto-generation never overwrites manually edited SEO fields unless explicitly confirmed in preview.
5. **No destructive migrations:** All new Mongoose fields are optional with safe defaults.
