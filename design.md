# Pak-o-Drive design system
Canonical design contract for the existing Next.js storefront and its admin UI. Use with AGENTS.md. The repository intentionally uses lowercase `design.md` for Windows compatibility. This is a living contract: migrate incrementally rather than changing every legacy screen at once.

## Foundations
- Preserve the orange/navy Pak-o-Drive identity, white product surfaces, real photography, and Pakistani PKR/COD shopping context. Green signals success/delivery, red error/out-of-stock, blue links/focus. Do not use color alone to communicate status.
- **Single token source:** `src/styles/design-tokens.css` imported by `src/app/globals.css`. Legacy --pd and Bootstrap variable names are maintained; the existing theme generator may override legacy decorative colors. Shared white-surface text/action tokens retain their contrast-safe defaults. Validate any intentional theme override separately. Prefer semantic --pd-action, --pd-text, --pd-surface, --pd-border etc. over literals. Use the darker action color for text on white or white on the action background; decorative orange is not automatically an accessible text color.
- Typography: existing Inter/system stack; 16px body, 14px supporting copy, 20–24px mobile section heading, 24–32px mobile page heading. Use readable line heights (1.4–1.6); no clipped Urdu/English descenders. Input size >=16px on mobile. Allow long names, Urdu, formatted PKR and validation errors to wrap. Never add a blocking webfont.
- Spacing: 4, 8, 12, 16, 24px token steps; 32/48px for larger sections. Radius 8px controls, 12px panels, existing 16px larger cards. Keep surfaces lightweight; avoid excessive shadows, gradients, glass and all-caps.
- Every essential button/link target >=44x44 CSS px on mobile; focus visible, keyboard usable, meaningful accessible names, native controls where possible. WCAG 2.2 AA target: text contrast 4.5:1 (3:1 large), non-text contrast 3:1. Do not claim full compliance without audit.

## Reusable patterns
| Pattern | Use existing source | Contract |
|---|---|---|
| Action button | src/components/ui/ActionButton.tsx | Primary = one clear action; outline secondary; disabled/loading accessible; do not repeat/submit twice. Preserve handlers, form semantics and focus. |
| Badge | src/components/ui/Badge.tsx | Only factual status/discount/stock/COD; readable, no fake reviews or urgency. |
| Product card | src/components/product/ProductCardAuto.tsx + ProductCardModern.tsx | Same square media area, intact product via object-contain, natural title, price, truthful approved review count, consistent buy action; no duplicate CTA. |
| Product detail | existing pd-product-page / pd-mobile-buy-bar | Gallery, title/price/stock first, purchase actions, delivery, expandable details/specs, actual reviews, related items. Keep buy bar clear of content; no competing floating chat/cart. |
| Category / shop | existing ShopToolbar, ShopActiveFilters, CategoryProductsBlock, shop/loading.tsx | Category label not slug, page heading and one count, filters searchable, controls visible, two cards per row on phones, no whole-page horizontal overflow. Related rail scroll only when needed. |
| Forms and checkout | existing checkout components | Explicit labels, accessible errors next to fields and summary, no forced optional add-ons, clear final prices and delivery, actual payment options, explicit save-address consent. Never submit a real order during QA. |
| Loading/empty/error | shop/loading.tsx and existing page boundaries | Reserve final layout, status announcement, reduced-motion support; genuine empty message, retry for failures, no indefinite spinner. |
| Dashboard (admin/CRM) | existing admin components | Densely readable tables, responsive summary, meaningful permissions and real metrics; mobile cards for rows only when appropriate. No made-up metrics. |

## Motion and responsive rules
- 150–200ms transitions for color/opacity and short affordances; never animate initial product visibility or block navigation. Respect prefers-reduced-motion; no autoplay or costly background blur on mobile by default. Real product media is uncropped; no AI or stock substitution for actual inventory. Use existing OptimizedImage with appropriate sizes/aspect ratio, first visible product/hero priority only, lazy below fold.
- Mobile-first widths 320, 360, 390, 430; tablet 768; desktop 1280. No unintended horizontal scroll; intentionally scrollable related rails must be labeled and independently bounded. Header opaque over text and only one sticky action surface. Safe-area padding on sticky bottom controls. Do not hide a problem with overflow-x:hidden.
- First navigation from homepage View All must use correct server-seeded category, not generic catalog then redundant hydration request. Use actual bounded cache/measurement; never trade inventory correctness for speed.
- Performance targets on representative mobile conditions: LCP <=2.5s, CLS <=0.1, INP <=200ms. Report measured results and conditions; targets aren't results. Preserve SEO URLs/canonical, semantic headings, meaningful alt text, and actual policy/price/stock/ratings.
- No guessed customer data, payment credentials, marketing claims, or external account settings changes.

## Reference-driven design
See `docs/UI_REFERENCE_WORKFLOW.md`. Learn from patterns, not copies of branding/screenshots/layouts. Use public examples or authorized Mobbin only. No runtime dependency, paid service, scraping, leaked credentials, or private screenshots. Document why a reference addresses a real Pak-o-Drive problem.

## Definition of done
1. Inspect the current screen and nearest shared component. Reuse tokens and components; update this contract only when the system intentionally changes.
2. Test 320/360/390/430/768/1280 viewport sizes and keyboard/reduced motion. Check loading, empty, error, long text, stock/price, no fake reviews, no overlapping fixed elements.
3. Run node --test tests/design-system.test.mjs, existing relevant regression tests, TypeScript and build. Run the synthetic browser QA workflow for UI changes; inspect screenshots, not just the pass flag. Baselines are review evidence, not a claim of pixel-matched regression. Never run screenshots with customer PII or production checkout submissions.
4. Review the exact deployment preview, compare actual links and metrics, then activate only with the release approval. Retain the last active release until new live routes pass.
