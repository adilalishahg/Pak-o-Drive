# Dynamic Product SEO System — Architecture

## Core Modules
- **`src/lib/seo/config.ts`** — Canonical site URL (`https://www.pakodrive.pk`), brand display name (`Pakodrive`), policy helpers, Google product category classifier, safe URL normalization.
- **`src/lib/seo/productEngine.ts`** — Deterministic, template-based Product SEO generator (zero paid API requirement):
  - Clean URL slugs (`generateSeoSlug`)
  - Concise SEO title (~50–65 chars, no double brand suffix, includes actual brand/name/category + `| Pakodrive`)
  - Natural meta description (~130–160 chars using verified product details, PKR price, real COD availability — zero keyword stuffing, zero fabricated claims)
  - Descriptive image alt text per image (`[Product Name] — product view`, `[Product Name] — view 2`, etc.)
  - Primary keyword & related phrase suggestions derived from product name, brand, and category
  - Transparent SEO completeness evaluator (internal checklist — NOT a Google score or ranking prediction)
  - Manual override protection: never overwrites fields listed in `seoManualOverrides`
- **`src/lib/seo/structuredData.ts`** — Pure JSON-LD builders for `Organization`/`OnlineStore`, `WebSite`, `BreadcrumbList`, `Product`, `ProductGroup` (variants), `Offer`, `MerchantReturnPolicy`, `OfferShippingDetails`, `ItemList`, `CollectionPage`, and `BlogPosting`.
- **`src/lib/seo/merchantFeed.ts`** — Shared Google Merchant Center RSS 2.0 XML builder used by `/feeds/google-shopping.xml` and legacy `/api/feeds/google-merchant.xml` alias.

## Backward-Compatible `Product` Schema Extensions
Added as optional fields with safe defaults (no destructive migrations):
- `status`: `'published' | 'draft' | 'archived'` (default `'published'` so all existing 17 products remain live)
- `brand`: `string` (falls back to `specifications.Brand`)
- `sku`: `string` (optional explicit SKU; falls back to deterministic `PAK-...` only for display/feed ID)
- `gtin`: `string` (only emitted when genuinely provided)
- `mpn`: `string` (only emitted when genuinely provided)
- `primaryKeyword`: `string`
- `relatedKeywords`: `string[]`
- `canonicalUrl`: `string`
- `seoNoIndex`: `boolean` (default `false`)
- `ogTitle`: `string`
- `ogDescription`: `string`
- `ogImage`: `string`
- `imageAlts`: `string[]` (aligned with `[image, ...images]`)
- `seoManualOverrides`: `string[]` (tracks fields manually edited by admin)
- `previousSlugs`: `string[]` (powers permanent HTTP 308/301 redirects when slug changes)
- `features`: `string[]`
- `compatibility`: `string`
- `usageInstructions`: `string`
- `benefits`: `string[]`
- `faqs`: `Array<{ question: string; answer: string }>`

## Slug Change & Redirect Lifecycle
1. Admin updates a product's slug via `PUT /api/products/[id]`.
2. Backend checks uniqueness against other products' `slug` fields.
3. Previous slug is appended to `previousSlugs` (deduplicated).
4. Visiting `/product/[old-slug]` matches `previousSlugs` and emits a permanent redirect (`permanentRedirect` → HTTP 308) to `/product/[new-slug]`.
5. Sitemap, Merchant Feed, and cache tags are immediately invalidated.
