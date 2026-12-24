# Phase 01 — Critical Commerce & Data Integrity

## Status
**VERIFIED** (Subphases 1A–1G complete and verified in local dev; awaiting explicit owner approval before Phase 2 or any production activation)

## Subphase Completion Summary

| Subphase | Scope | Status | Evidence |
| --- | --- | --- | --- |
| **1A** | Test harness (`vitest` + `MongoMemoryReplSet` + `zod`) + urgent security (`mongoose`/`mongodb` Critical CVEs, LinkedIn OAuth XSS/CSRF/auth, mass assignment, upload magic bytes/limits, `ObjectId.isValid`, ESLint scoping) | **VERIFIED** | `npm audit --omit=dev`: `2` critical → **`0` critical**; `security.api.test.ts` `5/5` pass |
| **1B** | Atomic inventory & bundle engine (`InventoryMovement`, `inventoryService.ts`, variant & combined direct+bundle demand, active/start/expiry checks, negative-stock prevention) | **VERIFIED** | `commerce.integration.test.ts` rollback, 10x concurrency, variant & bundle tests pass |
| **1C** | Server-authoritative checkout (`money.ts`, `validation.ts`, `checkoutService.ts`, E.164 phone, idempotency key + SHA-256 fingerprint, immutable snapshots, high-value COD manual confirmation ≥ PKR 10,000, remove hardcoded PKR 150 discount) | **VERIFIED** | Unit + integration tampering/idempotency/high-value COD tests pass |
| **1D** | Order state machine (`orderStateMachine.ts`), archival `DELETE`, `ReturnRequest` + `/api/orders/[id]/returns` (damaged/defective never auto-restocked), fail-loud courier booking (`couriers/index.ts`, `orders/[id]/courier/route.ts`) | **VERIFIED** | State machine, single-restock cancel, damaged write-off & courier fail-loud tests pass |
| **1E** | Genuine reviews & trust cleanup (`Review.ts` default `false/false`, `ReviewInvite`, `reviewService.ts` fixing `reviewCount`→`reviewsCount`, `/api/admin/reviews`, removed fake JSON-LD/viewers/popups/import counts, dry-run reconciliation script) | **VERIFIED** | Review invite/moderation/JSON-LD tests pass; `dry-run-reconcile-reviews.ts` created |
| **1F** | Centralized `CommercePolicy` (`policyCalculator.ts`, `policyService.ts`, `/api/commerce-policy/active`, `/api/admin/commerce-policy`, `/admin/commerce-policy` UI with draft→activate flow, `google-merchant.xml` aligned, `useCheckout.ts` wired) | **VERIFIED** | Policy precedence, disabled-default discount, Zod rejection & historical immutability tests pass |
| **1G** | Acceptance tests (27 tests across 3 suites), migration dry-run check script, `typecheck`, scoped ESLint, `npm audit`, isolated offline `next build` | **VERIFIED** | `tsc` exit `0` (`58.1s`); `vitest` **`27/27`** pass; fixed-file ESLint exit `0`; `npm audit --omit=dev` **`0` critical**; offline `next build` exit `0` (`219.9s`, `88/88` static pages, `1` Turbopack warning) |

## Database Changes (All Backward-Compatible)
- **New models:** `InventoryMovement`, `CommercePolicy`, `ReturnRequest`, `ReviewInvite`.
- **Updated models:** `Order`, `Product`, `CampaignOffer`, `Review`.
- **Read-only dry-run scripts:** `scripts/dry-run-check-migration.ts`, `scripts/dry-run-reconcile-reviews.ts`.
- **Production DB touched?** **NO.**

## Business Decisions Preserved
- Legacy production shipping rules remain active via `legacy_fallback` until owner explicitly activates draft policy in `/admin/commerce-policy`.
- Proposed draft values: RWP/ISB PKR 150, Punjab/KPK PKR 200, Sindh/Balochistan PKR 250, Remote PKR 350, free threshold PKR 5,000.
- Online payment discounts disabled by default (hardcoded PKR 150 removed).
- Proposed 7-day return/replacement window configurable; damaged/defective/unsellable items never auto-restocked.
- High-value COD manual confirmation threshold PKR 10,000 (never auto-cancels).
- Credential rotation remains PENDING owner verification.

## Rollback Strategy
Revert Phase 1 commits; all new schema fields/models are additive and existing historical orders remain fully readable with preserved totals and statuses (`On the Way` retained).
