# Category & Subcategory SEO System — Architecture

## Route Structure
- Permanent indexable URL: `/category/[slug]` (e.g., `/category/car-accessories`, `/category/perfumes`, `/category/car-care-polish`, `/category/car-lights`, `/category/exterior-mirrors`, `/category/mobile-accessories`, `/category/earbuds-audio`).
- Legacy/filter URLs: `/shop?category=...` remains functional for storefront browsing, while internal navigation links (home strips, breadcrumbs, product badges, category cross-links) point directly to `/category/[slug]`.

## Hierarchy & Query Logic
- `src/app/category/[slug]/page.tsx` resolves:
  1. The `Category` document (by `slug` or `previousSlugs` → permanent redirect to canonical slug).
  2. All descendant category slugs via `getAllDescendantSlugs()`.
  3. All published products matching **any** of: `category`, `subcategory`, normalized category name, or descendant slugs (excluding `status: 'draft'` / `'archived'`).
  4. Parent & sibling categories for crawlable navigation and breadcrumbs.
  5. Related buying guides (`BlogPost` records matching category/keywords).
- Paginated cleanly (`?page=2`, crawlable `<Link>` pagination) with self-referencing canonicals (`?page=2` canonicals to `/category/[slug]?page=2`, never collapsed to page 1).
- Sort/filter query params (`?sort=`, `?minPrice=`, `?maxPrice=`) emit `robots: { index: false, follow: true }` while keeping pagination crawlable.
- Empty categories (`products.length === 0`) automatically emit `noindex, follow` and are excluded from the XML sitemap to prevent thin-page indexing.

## Backward-Compatible `Category` Schema Extensions
- `description`: `string`
- `primaryKeyword`: `string`
- `relatedKeywords`: `string[]`
- `seoTitle`: `string`
- `seoDescription`: `string`
- `imageAlt`: `string`
- `canonicalUrl`: `string`
- `seoNoIndex`: `boolean` (default `false`)
- `previousSlugs`: `string[]`
- `faqs`: `Array<{ question: string; answer: string }>`
- `seoManualOverrides`: `string[]`
- `isActive`: `boolean` (default `true`)
