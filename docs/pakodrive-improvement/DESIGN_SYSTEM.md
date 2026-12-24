# Design System — Pak-o-Drive

## 1. Current Verified Styling Audit (Phase 0)

Pak-o-Drive currently mixes **multiple conflicting CSS & icon systems**:

| Layer / File | Size | Problem |
| --- | ---: | --- |
| `src/app/bootstrap.min.css` | `232,808` bytes | Heavy full Bootstrap stylesheet loaded globally in `src/app/layout.tsx` |
| `src/app/globals.css` | `36,285` bytes | Tailwind CSS v4 + custom overrides |
| `src/app/style.css` | `20,581` bytes | Legacy template CSS (Electro Bootstrap template remnants) |
| `src/components/admin/trending/trends.module.css` | `10,514` bytes | Page-specific CSS module |
| `@fortawesome/fontawesome-free/css/all.min.css` | Global CSS + fonts | Full FontAwesome bundle loaded globally |
| `bootstrap-icons/font/bootstrap-icons.css` | Global CSS + fonts | Second icon font bundle loaded globally |
| `lucide-react` | Tree-shakable SVG | Third icon library in `package.json` |
| `public/lib/animate/`, `lightbox/`, `owlcarousel/` | ~58 KB CSS + JS | Legacy vendor CSS/JS sitting in `public/` (audit usage before removal) |

### Anti-Patterns Found in Current Code
- **Deceptive urgency / fake social proof:**
  - `src/components/product/StockUrgencyBanner.tsx:69`: `⚡ 14 people are viewing this product right now`
  - `src/components/product/ProductActions.tsx:110`: `14 shoppers are viewing this item right now. High demand!`
  - `src/components/common/LiveSalesNotification.tsx` + `src/hooks/useRecentSales.ts` + `RECENT_SALES_NOTIFICATIONS`: fabricated "Verified COD Order" popups.
  - `src/components/blog/ViralProductSpotlight.tsx:148`: hardcoded `140+ Twin Cities orders`.
- **Excessive inline styles & scattered hardcoded hex colors** across components (e.g., `ProductActions.tsx`, `StockUrgencyBanner.tsx`, `AdminLayout.tsx`).
- **Bootstrap + Tailwind utility collisions** (e.g., `d-flex`, `rounded-3`, `fw-bold`, `text-muted` mixed with Tailwind classes).
- **One remaining native `confirm()` dialog:** `src/hooks/useAdminCategories.ts:232`.
- **Leftover Electronics template visual:** `src/app/page.tsx` fallback hero image is an Unsplash smart speaker (`photo-1543512214-318c7553f230`).

## 2. Target Visual Direction (Phase 4 — Updated for Multi-Category Brand)

A **grounded, realistic, trustworthy multi-category online retail brand** for Pakistan (with strong automotive roots — never a generic AI SaaS template):
- Preserve brand recognition (`Pak-o-Drive` name, `pakodrive.pk`, inspect `pakodrive_logo.svg` & `src/lib/themeConstants.ts`).
- Ensure navigation, category tiles, badges, and product cards adapt gracefully across automotive accessories, car care, lighting, fragrances, electronics/gadgets, home, and future verticals — without hardcoding automotive-only copy globally.
- Crisp neutral surfaces, strong product photography with **uncropped dual-layer presentation** (`object-contain` + subtle ambient blur backdrop for non-square parts), purposeful automotive accent, emerald reserved strictly for genuine in-stock/COD/verified trust states.
- Clear typography hierarchy using `Inter` (loaded via `next/font/google`) + safe Urdu fallback with `leading-normal py-0.5` on all clamped/truncated strings so ascenders/descenders never clip.
- **No** excessive gradients, neon accents, glassmorphism overload, fake urgency timers, fake view counts, or cluttered floating bars.

## 3. Centralized Design Tokens (CSS Variables — Target)

Standardize under `src/styles/tokens.css` (imported by `globals.css`):
- **Brand:** `--pd-brand-primary`, `--pd-brand-primary-hover`, `--pd-brand-accent`, `--pd-brand-accent-hover`
- **Semantic:** `--pd-success`, `--pd-warning`, `--pd-danger`, `--pd-info`, `--pd-whatsapp` (`#25d366`)
- **Surfaces:** `--pd-bg-page`, `--pd-bg-surface`, `--pd-bg-muted`, `--pd-bg-dark` (admin chrome)
- **Text:** `--pd-text-primary`, `--pd-text-secondary`, `--pd-text-muted`, `--pd-text-inverse`
- **Borders & Focus:** `--pd-border-subtle`, `--pd-border-strong`, `--pd-focus-ring`
- **Typography:** `--pd-font-sans`, `--pd-font-urdu`, type scale (`xs`–`3xl`), tabular numerals (`font-variant-numeric: tabular-nums`) for PKR prices
- **Spacing, Radii, Shadows, Z-Index, Motion** (respecting `prefers-reduced-motion: reduce`)

## 4. Consolidation Strategy (Gradual, Non-Destructive)

1. Audit every `bootstrap.min.css`, `style.css`, FontAwesome, and Bootstrap Icons usage.
2. Standardize new/updated primitives on **Tailwind v4 + CSS tokens + `lucide-react`**.
3. Migrate storefront components first (ProductCard, PDP, Cart, Checkout, Header, Footer), then Admin screens.
4. Remove global `bootstrap.min.css` and duplicate icon fonts only after 0 remaining class references are verified across 7 viewports.

## 5. Component Library Inventory (Phase 4)

`Button`, `Input`, `Select`, `Checkbox`, `Radio`, `Badge`, `Card`, `ProductCard`, `Dialog`, `ConfirmDialog`, `Drawer`, `Tabs`, `Table`, `Pagination`, `Breadcrumb`, `Dropdown`, `Tooltip`, `Toast`, `Skeleton`, `EmptyState`, `ErrorState`.

## 6. Accessibility Target: WCAG 2.2 AA
- Full keyboard navigation and visible focus rings.
- Explicit `<label>` associations and ARIA error descriptions on forms.
- ≥ 4.5:1 contrast on body text, ≥ 3:1 on large text and UI boundaries.
- Semantic landmarks (`<header>`, `<nav>`, `<main>`, `<footer>`), real `<h1>` hierarchy (replace `visually-hidden` stuffed `<h1>`).
- Reduced-motion media query support.
- Meaningful `alt` text on product/guide photography.
