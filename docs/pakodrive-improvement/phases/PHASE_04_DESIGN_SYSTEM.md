# Phase 04 — Professional Design System

## Status
**NOT STARTED**

## Objective
Unify styling onto Tailwind v4 + centralized CSS design tokens + `lucide-react`, gradually retiring the 232 KB Bootstrap CSS & legacy template styles, and deliver accessible (WCAG 2.2 AA) automotive retail UI primitives.

## Current Verified Problems
- `src/app/bootstrap.min.css` (232 KB) + `globals.css` (36 KB) + `style.css` (20 KB) + 3 icon libraries (`fontawesome`, `bootstrap-icons`, `lucide-react`) collide globally.
- Scattered hardcoded hex colors and inline style objects across components.
- Leftover Electronics template aesthetic and non-automotive fallback visuals.
- Deceptive urgency/scarcity styling (`live-pulse-dot`, orange countdown bars).

## Scope
- Preserve brand identity (inspect `pakodrive_logo.svg` & `src/lib/themeConstants.ts`).
- Define centralized CSS tokens (`src/styles/tokens.css`).
- Build reusable UI primitives (`src/components/ui/`): Button, Input, Select, Checkbox, Radio, Badge, Card, ProductCard, Dialog, ConfirmDialog, Drawer, Tabs, Table, Pagination, Breadcrumb, Dropdown, Tooltip, Toast, Skeleton, EmptyState, ErrorState.
- Maintain uncropped dual-layer product image standard & Urdu/English `leading-normal py-0.5` clipping prevention.
- Target WCAG 2.2 AA contrast, focus rings, keyboard traps/navigation, reduced motion.

## Out of Scope
- Deleting Bootstrap globally before all components migrate.

## Dependencies
- Phase 3 complete (or parallel token prep).

## Implementation Tasks
- [ ] Audit `pakodrive_logo.svg` & `themeConstants.ts`; lock refined automotive palette in `DESIGN_SYSTEM.md`.
- [ ] Create `src/styles/tokens.css` (colors, spacing, radii, typography, focus, z-index, motion).
- [ ] Implement accessible UI primitives under `src/components/ui/`.
- [ ] Document usage rules & anti-pattern prohibitions in `DESIGN_SYSTEM.md`.
- [ ] Verify contrast ratios and keyboard navigation across primitives at mobile/tablet/desktop sizes.

## Acceptance Criteria
- Tokens documented and consumed by all new primitives.
- Zero horizontal overflow, visible focus states, WCAG AA contrast checked.
- `tsc`, `lint`, and `build` pass.

## Rollback Strategy
Keep Bootstrap loaded until Phase 5–6 migrations confirm zero remaining references.
