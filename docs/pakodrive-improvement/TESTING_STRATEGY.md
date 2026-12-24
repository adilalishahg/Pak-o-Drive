# Testing Strategy — Pak-o-Drive

## 1. Current Verified Test Harness Status (Updated Phase 1)

- **Automated test runner:** **Vitest `5.1.2`** (`vitest.config.ts`, `tests/setup.ts` enforcing isolated offline env, clearing all external credentials).
- **Integration DB:** **`MongoMemoryReplSet`** (`mongodb-memory-server@12.1.0`, single-node WiredTiger replica set in `tests/helpers/mongoReplSet.ts`) supporting real multi-document ACID transactions.
- **Package scripts added:** `test`, `test:unit`, `test:integration`, `test:coverage`, `typecheck`.
- **Phase 1 test suites:**
  - `tests/unit/commerce.unit.test.ts` (14 tests — money math, E.164 phone, escaping, prototype stripping, magic bytes, state machine, shipping/discount precedence, Zod policy validation, fail-loud courier, honest JSON-LD).
  - `tests/unit/security.api.test.ts` (5 tests — `401` unauth, `400` bad ObjectId, mass-assignment rejection, OAuth `state` CSRF `403`, SVG/fake upload `400`).
  - `tests/integration/commerce.integration.test.ts` (8 tests — multi-product rollback, 10x concurrent flash-sale oversell prevention, variant stock + ledger, bundle expiry/inactive/combined stock, tampered price/discount + idempotency replay/conflict + high-value COD flag, single-restock cancel + damaged return write-off, delivered review invite + moderation + `reviewsCount`, historical order immutability).
- **Production DB isolation:** `tests/setup.ts` overrides `MONGODB_URI` to an unreachable port by default; integration tests connect strictly to ephemeral `MongoMemoryReplSet`. External API keys cleared.

## 2. Target Test Pyramid (Introduce Incrementally from Phase 1)

| Layer | Tooling (Minimal, Zero-Bloat) | Scope |
| --- | --- | --- |
| **Unit tests** | Node built-in test runner (`node --test`) or Vitest (approve before installing) | Phone E.164 normalization, shipping zone calculator, price/discount math, order transition state machine, regex escaping, HTML escaping |
| **Integration / DB tests** | Isolated `MongoMemoryServer` (replica set for transaction tests!) | Atomic stock decrement, concurrent flash-sale oversell prevention, bundle component deduction, cancel/return single-restock idempotency, verified-buyer review enforcement, zero-review rating aggregation |
| **API / Security tests** | Direct handler / HTTP tests against local test server | `401` on all protected endpoints, `400` on invalid ObjectIds, mass-assignment rejection on `PUT /api/products/[id]`, LinkedIn callback XSS/CSRF, upload size/magic bytes, rate limiting |
| **E2E Browser tests** | Playwright | 15 critical customer & admin journeys (homepage, search, category, PDP, variants, cart, checkout, confirmation, tracking, admin orders/inventory/cancel/return, review flow) |
| **Responsive visual QA** | Playwright screenshots | 7 viewports: `320`, `360`, `390`, `768`, `1024`, `1440`, `1920` px |

## 3. Mandatory Phase 1 Acceptance Tests

1. Multi-product order fails on item 2 → item 1 stock is completely preserved (no partial leak).
2. 10 concurrent orders for stock `= 3` → at most 3 succeed, stock is `0`, never negative.
3. Bundle order decrements every component SKU/variant atomically.
4. Expired or inactive campaign offer cannot be ordered at promotional price.
5. Exact duplicate checkout request (same idempotency key / fingerprint) returns original order without duplicating.
6. Two distinct legitimate orders by the same phone within 20 seconds BOTH succeed.
7. Cancelling or returning an order restores stock **exactly once** (repeated cancel call is a no-op).
8. Zero-review product displays NO fabricated rating/count in UI or JSON-LD.
9. Unverified customer cannot receive `isVerifiedBuyer: true` or auto-approval.
10. Client-submitted `price`, `totalAmount`, `shippingFee`, or `onlineDiscount` are completely ignored.

## 4. Safety Rule
- **NEVER** run automated tests, seeders (`src/scripts/seed.ts`), or `src/scripts/clear.ts` against production `MONGODB_URI`.
- Require an explicit `TEST_MONGODB_URI` or ephemeral `MongoMemoryServer` guard in all test suites.
