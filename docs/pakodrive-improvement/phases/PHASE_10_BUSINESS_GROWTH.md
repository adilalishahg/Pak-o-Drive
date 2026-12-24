# Phase 10 — Business Growth & Profitability

## Status
**NOT STARTED**

## Objective
Add high-ROI automotive e-commerce capabilities grounded in real business data: Shop by Vehicle, compatible product bundles, true contribution profitability tracking, COD RTO reduction workflows, and deduplicated conversion funnel tracking.

## Current Verified Problems
- No structured vehicle compatibility (`make`/`model`/`year`/`variant`/`universal`).
- Incomplete cost/expense data makes net/contribution profit impossible to report accurately.
- No structured COD confirmation & failed-delivery / RTO tracking workflow.
- High-value pixel/CAPI deduplication needs verification against live ad accounts.

## Scope
- **Shop by Vehicle:** Structured compatibility fields + storefront filter (only populate verified compatibility — never invent fitment!).
- **Smart Product Bundles:** Real compatible pairings, inventory-aware savings, valid campaign windows.
- **Profitability Engine:** Track product cost, selling price, discounts, courier cost, packaging, ad spend, payment fees, RTO return cost, damaged stock → report by product, category, campaign, and date range.
- **COD Optimization:** Order confirmation status, duplicate/anomaly flags for human review (never silently block legitimate customers), RTO reason tracking, courier reconciliation, WhatsApp follow-up.
- **Conversion Tracking:** Unified deduped events (`view_item`, `search`, `add_to_cart`, `begin_checkout`, `purchase`, `order_confirmed`, `order_delivered`, `order_cancelled`, `order_returned`).

## Out of Scope
- Speculative/trendy features without revenue impact.
- Unfair automated customer blocking or invented compatibility data.

## Dependencies
- Phases 1, 6, 7 complete.

## Implementation Tasks
- [ ] Add `vehicleCompatibility` schema & admin editor + storefront filter.
- [ ] Complete bundle builder & savings verification UI (inventory-aware).
- [ ] Build Profitability & COD RTO report views using real cost/expense inputs.
- [ ] Add COD confirmation & courier reconciliation workflow.
- [ ] Verify end-to-end event deduplication across GA4, Meta Pixel/CAPI, TikTok, and PostHog.

## Acceptance Criteria
- Reports clearly separate actual vs missing cost inputs (zero fabricated profits).
- Every vehicle filter returns genuinely compatible or universal items only.
- Order purchase events never double-count revenue.

## Rollback Strategy
Feature-flag Shop by Vehicle until owner verifies compatibility data coverage.
