# Database Strategy — Pak-o-Drive

## 1. Current Verified Database State

- **Provider:** MongoDB Atlas (free tier M0 referenced in hosting docs)
- **ODM:** `mongoose@^9.7.1` (Node.js driver vulnerable per `npm audit` — **CRITICAL**, upgrade in Phase 2)
- **Connection:** Singleton global cache in `src/lib/mongodb.ts` (`maxPoolSize: 10`, `minPoolSize: 1`, `serverSelectionTimeoutMS: 10_000`, `socketTimeoutMS: 45_000`, `family: 4`)
- **Appwrite Database Status:** **NOT implemented.** Branch name `codex/pakodrive-appwrite` refers to Appwrite Sites hosting, not Appwrite Databases. Retaining MongoDB is recommended because rewriting 19 models + aggregations adds high risk with zero immediate customer value.

## 2. Existing Mongoose Models (23 after Phase 1)

Existing (19): `Analytics`, `BlogPost`, `CampaignOffer`, `Category`, `Contact`, `InstagramPostLog`, `LinkedInPostLog`, `Order`, `Product`, `Promotion`, `Review`, `SiteInfo`, `SiteSettings`, `SocialAccount`, `Subscriber`, `TwitterPostLog`, `WebChatSession`, `WhatsAppBotStatus`, `WhatsAppRule`.

**Added in Phase 1 (4 backward-compatible models):**
- `InventoryMovement` — immutable stock ledger (`productId`, `variantId`, `orderId`, `offerId`, `movementType`, `quantity`, `previousStock`, `resultingStock`, `reason`, `actor`, unique sparse `idempotencyKey`).
- `CommercePolicy` — versioned `active` vs `draft` shipping zones, payment discounts, return policy, and COD verification threshold.
- `ReturnRequest` — structured 7-day return/replacement workflow with `inspectionStatus` & `inventoryDisposition`.
- `ReviewInvite` — SHA-256 hashed, expiring, single-use delivered-order review invitation tokens.

**Backward-compatible schema updates in Phase 1:**
- `Order.ts`: expanded `ALL_ORDER_STATUSES` (preserving legacy `On the Way`), added `phoneNormalized`, unique sparse `idempotencyKey`, `requestFingerprint`, `shippingSnapshot`, `stockAllocations`, `stockRestored`, `bookingStatus`, `bookingAttempts`, `requiresManualConfirmation`, `confirmationStatus`, `paymentStatus`, `isArchived`, line-item snapshots.
- `Product.ts`: `rating` default `5` → `0`, `min: 0` on stock/variant stock, added `sku`, `costPrice`, `lowStockThreshold`, `allowBackorder`, `isReturnable`, `shippingClass`, replaced CommonJS `require()` in `pre('save')` with ES import.
- `Review.ts`: `isVerifiedBuyer` & `isApproved` default `true` → `false`, added `moderationStatus`, unique sparse `{ productId, orderId }`.
- `CampaignOffer.ts`: added `startDate`, component `quantity` / `variantId` / `variantName`, index `{ isActive, startDate, expiryDate }`.
- `mongodb.ts`: enabled `sanitizeFilter: true` & `sanitizeProjection: true`.

**Dry-run scripts (read-only by default — never run writes on prod without owner approval):**
- `scripts/dry-run-check-migration.ts`
- `scripts/dry-run-reconcile-reviews.ts`

## 3. Verified Schema & Consistency Defects

| Model / File | Defect | Risk / Impact | Target Phase |
| --- | --- | --- | --- |
| `Order.ts` | Status enum lacks `Confirmed`, `Packed`, `Returned` (doesn't match `constants.ts` either!) | Broken lifecycle & COD RTO tracking | Phase 1 |
| `Order.ts` | No `idempotencyKey` + unique index | Duplicate submissions / flawed 20s phone-only check | Phase 1 |
| `Order.ts` | No `stockRestored` / `restoredAt` flag or movement link | Double-restock or missed-restock on cancel/return | Phase 1 |
| `Order.ts` | No unit `costPrice` snapshot per line item | Cannot compute true historical gross profit | Phase 6 |
| `Product.ts` | `rating` defaults to `5` even when `reviewsCount === 0` | Fabricated 5-star ratings | Phase 1 |
| `Product.ts` | `slug` indexed, NOT `unique: true` (sparse) | Duplicate slugs break canonical URLs | Phase 1 / 3 |
| `Product.ts` | No `costPrice`, `sku`, `lowStockThreshold`, `vehicleCompatibility`, `status` (`draft`/`published`) | Limits profitability, inventory alerts, and Shop by Vehicle | Phase 6 / 10 |
| `Product.ts` | `pre('save')` uses CommonJS `require('../lib/productSeoGenerator')` | Fragile bundler behavior; bypasses `findByIdAndUpdate` | Phase 3 |
| `Review.ts` | `isVerifiedBuyer` defaults `true`; `isApproved` defaults `true` | Unverified & unmoderated reviews auto-published | Phase 1 |
| `Review.ts` + `reviews/route.ts` | API updates typo field `reviewCount` instead of `reviewsCount`! | `Product.reviewsCount` stays permanently out of sync | Phase 1 |
| `CampaignOffer.ts` | No `startDate`, no component `quantity` / `variantId`, no `{ isActive, expiryDate }` index | Expired or unstarted offers purchasable; bundles bypass stock | Phase 1 |
| New needed | `InventoryMovement` collection | Zero audit trail for order deductions, cancels, returns, manual adjustments | Phase 1 |
| New needed | `BackgroundJob` collection (optional Phase 9) | No reliable retry/status queue for social/AI/WhatsApp tasks | Phase 9 |

## 4. Transaction & Concurrency Strategy (Phase 1)

MongoDB Atlas M0/replica sets support **multi-document ACID transactions**; standalone dev servers may not.
- **Primary strategy:** Wrap multi-item order creation + bundle component decrements + `InventoryMovement` writes + `Order` save inside a Mongoose ClientSession transaction (`session.withTransaction(...)`).
- **Fallback (if non-replica-set MongoDB encountered in local tests):** Atomic conditional `findOneAndUpdate({ _id, stock: { $gte: qty } }, { $inc: { stock: -qty } })` with compensation ledger entries written BEFORE returning, plus strict verification that compensation succeeded.
- **Cancel / Return restock:** Guard with atomic state transition `{ _id, status: { $nin: ['Cancelled', 'Returned'] }, stockRestored: { $ne: true } }` → set `stockRestored: true` and restore product/variant/bundle component stock exactly once.
- **Negative stock prevention:** Enforce `stock >= 0` in schema (`min: 0`) and atomic conditional filters.

## 5. Indexing & Query Hygiene

- Keep existing catalog pagination indexes (added in `863b8b6`).
- Add:
  - `Order`: unique sparse index on `idempotencyKey`, compound index on `{ 'customerDetails.phoneNormalized': 1, createdAt: -1 }`.
  - `CampaignOffer`: `{ isActive: 1, startDate: 1, expiryDate: 1 }`.
  - `Review`: `{ productId: 1, orderId: 1 }` unique sparse (prevent duplicate review per delivered order item).
  - `InventoryMovement`: `{ productId: 1, createdAt: -1 }`, `{ orderId: 1 }`.
- Ensure `mongoose.set('sanitizeFilter', true)` (defense-in-depth alongside Zod validation).
- Add query projections (`.select(...)`) on heavy list endpoints and escape regex input before building `$regex`.

## 6. Backup & Recovery Policy

- Never run destructive scripts (`src/scripts/clear.ts`, migrations, seeders) against production `MONGODB_URI`.
- Require verified MongoDB Atlas backup snapshot (or `mongodump` to encrypted private storage) **before** any schema migration or index change.
- Perform a test restore into an isolated staging/local database before production release (Phase 11).
- Check `MONGODB_CREDENTIAL_ROTATION_CHECKLIST.md`: old URI previously appeared in `src/worker/bot.mjs` git history — credential rotation must be confirmed by owner!
