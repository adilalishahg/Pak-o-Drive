# Phase 06 — Admin Dashboard & Business Intelligence

## Status
**NOT STARTED**

## Objective
Upgrade `/admin` into a practical, real-data business management console with accurate profitability metrics (distinguishing revenue, gross profit, contribution profit, net profit), full order lifecycle & inventory movement tooling, centralized store policy settings, and zero native browser dialogs.

## Current Verified Problems
- `Product` model lacks `costPrice`, `sku`, `lowStockThreshold`, `vehicleCompatibility`, `draft`/`published` state.
- `Order` model lacks item `costPrice` snapshots, shipping/packaging expense tracking, `Returned` / `Confirmed` / `Packed` statuses.
- `src/hooks/useAdminCategories.ts:232` still uses native `confirm()`.
- No UI for `InventoryMovement` audit trail or review moderation queue.
- Admin sidebar mixes 15 flat items without logical grouping.

## Scope
- Dashboard: real DB-derived KPIs (orders by status, delivered revenue, AOV, COD return rate, product cost, shipping/packaging/ad expenses, gross margin, contribution profit, low stock, best-sellers). Never label estimates as actuals.
- Products: SKU, costPrice vs sellingPrice, variants, stock, low-stock threshold, SEO, compatibility, draft/published.
- Orders: search/filters, detail view, status history, courier/tracking, manual CN entry, cancel/return restock workflows, notes, invoice, CSV export, audit trail.
- Inventory: stock levels, movement ledger, adjustments with required reason, damaged/returned stock.
- Reviews: moderation queue (approve/reject/delete, verified-buyer flag).
- Marketing & Settings Hub: coupons, bundles, AI drafts/approvals, centralized shipping/return/policy/WhatsApp/theme/SEO/AI budget config.
- Replace `useAdminCategories.ts:232` `confirm()` with `<DeleteConfirmDialog />`.

## Out of Scope
- Decorative charts without business decisions tied to them.
- Exposing sensitive API secrets in client-readable settings.

## Dependencies
- Phases 1, 3, 4 complete.

## Implementation Tasks
- [ ] Add `costPrice`, `sku`, `lowStockThreshold`, `status` (`draft`/`published`) to `Product` & snapshot `costPrice` into `Order.items`.
- [ ] Group Admin sidebar logically (Operations, Catalog, Marketing, Analytics, Settings) and migrate to design-system primitives.
- [ ] Build real-data BI Dashboard API & UI with explicit Revenue / Gross / Contribution definitions.
- [ ] Build Inventory Movement ledger & manual adjustment UI (reason required).
- [ ] Build Review Moderation queue UI.
- [ ] Enhance Order detail screen with valid state transition controls, cancel/return restock confirmation, and manual CN booking.
- [ ] Centralize Store Policy / Shipping / Return settings UI.
- [ ] Remove remaining native `confirm()` in `useAdminCategories.ts:232`.

## Acceptance Criteria
- Every dashboard figure matches MongoDB query totals on synthetic test fixtures.
- Zero `alert()`/`confirm()`/`prompt()` calls remain in `src/`.
- All admin endpoints enforce server-side auth & validation.

## Rollback Strategy
Additive schema fields (`costPrice` optional, defaults `0` / flagged "Cost not set" — never fake margins!).
