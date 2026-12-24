# Changelog — Pak-o-Drive Improvement Initiative

All notable audit, documentation, and implementation milestones are recorded here with date and supporting evidence.

## 2026-12-24 — Phase 2: Application Security & Multi-Category Scope Expansion

- **Business Scope Expansion (Owner Decision):** Updated `PROJECT_CONTEXT.md`, `BUSINESS_DECISIONS.md`, `MASTER_ROADMAP.md`, `DESIGN_SYSTEM.md`, and `SEO_STRATEGY.md` — Pak-o-Drive is now expanding into a **multi-category online shopping brand for Pakistan** (retaining `Pak-o-Drive`, `pakodrive.pk`, `PKR`, and Cash on Delivery).
- **Dependency Vulnerabilities → `0`:** Upgraded `next` `16.3.0-preview.5`→**`16.5.3`**, `eslint-config-next`→**`16.5.3`**, `sharp`→**`0.35.6`**, `mammoth`→**`1.13.1`**, `posthog-js`→**`1.467.13`**, `recharts`→**`3.11.3`**; removed unused `critters`; added 4 compatible overrides (`@xmldom/xmldom`, `baseline-browser-mapping`, `es-toolkit`, `fflate`). `npm audit --omit=dev` = **`0` vulnerabilities (exit `0`)**.
- **Cron Security:** Added `src/lib/cronAuth.ts` (header-only Bearer token, `timingSafeEqual`, fail-closed, `DISABLE_CRON_JOBS`) across all 6 cron routes and removed the remaining hardcoded `pakodrive_secret_2026` backdoor in `auto-instagram-reel/route.ts`.
- **API & Upload Hardening:** Hardened remaining 5 `[id]` API routes (`admin/blogs/[id]`, `admin/campaign-offers/[id]`, `contacts/[id]`, `promotions/[id]`, `whatsapp-bot/rules/[id]`), added DOCX extension/10 MB/ZIP magic-byte validation in `parse-document/route.ts`, and added rate limiting + safe errors/regex escaping to `chat/sync`, `search/suggestions`, `locations/autocomplete`, and `locations/reverse`.
- **Headers, CI & Env:** Unified `X-Frame-Options: DENY`, `Permissions-Policy`, and `Strict-Transport-Security` across `next.config.ts` and `netlify.toml`; hardened `.github/workflows/deploy-alwaysdata.yml`; sanitized `.env.example`; added `src/config/env.ts`.
- **Verification:** `npm audit --omit=dev` **`0` vulns**; `typecheck` PASS (`61.2s`); `test:unit` **`21/21`** PASS; `test:integration` **`8/8`** PASS; offline `next@16.5.3` build PASS (`244.8s`, `83/83` static pages).

## 2026-12-24 — Phase 1: Critical Commerce & Data Integrity (Subphases 1A–1G)

- **1A (Test Harness & Urgent Security):** Upgraded `mongoose` `9.7.2`→`9.13.6` (`mongodb` `7.2.0`→`7.9.1`), cutting `npm audit --omit=dev` Critical CVEs from `2` → **`0`** (`19` → `16` total: `13` high, `3` moderate). Installed `zod`, `vitest`, `@vitest/coverage-v8`, `mongodb-memory-server` (`MongoMemoryReplSet`), `vite`. Added `test`, `test:unit`, `test:integration`, `test:coverage`, `typecheck` scripts. Enabled `sanitizeFilter`/`sanitizeProjection`. Fixed LinkedIn OAuth XSS/CSRF/auth, product/category `PUT` mass assignment, upload size/magic-bytes/no-prod-local-fallback, `ObjectId.isValid` & safe error responses. Scoped `eslint.config.mjs` ignores & worker `rules-of-hooks`.
- **1B (Atomic Inventory & Bundles):** Added `InventoryMovement` model + `src/lib/commerce/inventoryService.ts`. Enforced transactional deduction, variant stock, combined direct+bundle demand, active/start/expiry bundle validation, negative-stock prevention, and idempotent one-time restore.
- **1C (Checkout & Idempotency):** Added `money.ts` (minor integer units), `validation.ts` (Zod v4), `checkoutService.ts` (server-authoritative pricing, E.164 phone normalization, `idempotencyKey` + SHA-256 fingerprint, immutable snapshots, high-value COD manual confirmation flag ≥ PKR 10,000). Removed hardcoded PKR 150 online discount.
- **1D (Order Lifecycle, Returns & Couriers):** Added `orderStateMachine.ts` (legacy `On the Way` preserved), `ReturnRequest` model & `/api/orders/[id]/returns` (never auto-restocks damaged/defective/unsellable items), archival `DELETE`. Removed fake tracking-number generation in `src/lib/couriers/index.ts` and guarded duplicate bookings in `orders/[id]/courier/route.ts`.
- **1E (Reviews & Trust Cleanup):** Added `ReviewInvite` model & `reviewService.ts` (delivered-order single-use tokens, moderation queue default `isApproved: false`, `isVerifiedBuyer: false`, fixed `reviewCount`→`reviewsCount` typo). Removed fake JSON-LD `aggregateRating`, fake `14 viewers`/`14 shoppers`, fake `LiveSalesNotification`/`RecentSalesNotification`, fake fallback ratings/counts across 7 storefront/blog components, and random import counts. Added read-only `scripts/dry-run-reconcile-reviews.ts`.
- **1F (Centralized Shipping & Policy Config):** Added `CommercePolicy` model, `policyCalculator.ts`, `policyService.ts`, `/api/commerce-policy/active`, `/api/admin/commerce-policy`, and `/admin/commerce-policy` UI (draft vs active workflow preserving legacy production checkout rules). Synced `google-merchant.xml` to canonical slug & active policy shipping.
- **1G (Verification):** Added 27 automated tests (14 unit, 5 API security, 8 `MongoMemoryReplSet` transaction integration tests) + `scripts/dry-run-check-migration.ts`. Verified: `npm run typecheck` exit `0` (`58.1s`), `npm run test:unit` `19/19` pass, `npm run test:integration` `8/8` pass, fixed-file ESLint exit `0`, `npm audit --omit=dev` **`0` critical** (`16` total), isolated offline `npm run build` exit `0` (`219.9s`, `88/88` static pages, `1` Turbopack warning).

## 2026-12-24 — Phase 0: Repository Audit, Baseline & Planning

- Switched working tree cleanly to branch `codex/pakodrive-appwrite` (HEAD `863b8b6`).
- Completed full read-only audit of repository structure, configs, 62 API routes, 19 Mongoose models, security posture, styling/CSS stack, automation/workflows, and prior Markdown reports.
- Independently verified (and corrected) claims from legacy audit reports against live source code.
- Confirmed **zero Appwrite database SDK/code** exists in the repository; database remains MongoDB + Mongoose `^9.7.1`.
- Executed baseline `npx tsc --noEmit` (**PASS**, exit 0, `35.0s`), `npm audit --omit=dev` (**19 vulns: 2 critical, 13 high, 4 moderate**), `npx eslint src` (**FAIL**, exit 1, `235.5s`, **903 problems: 723 errors, 180 warnings**), and isolated offline `npm run build` (**PASS**, exit 0, `289.9s`, `179` static/SSG pages, `1` Turbopack warning at `src/lib/instagramReelPostService.ts:214:33`).
- Flagged duplicate/off-topic blog SSG slugs (`generative-ai-autonomous-agents-remote-work-*`, multiple `diy-car-interior-deep-cleaning-*`) for Phase 7 cleanup.
- Created full `docs/pakodrive-improvement/` documentation suite (31 files: 19 root files + 12 phase specs).
- **Zero application source code modified. Zero dependencies installed/upgraded. Zero production data touched.**
