# Business & Architectural Decisions — Pak-o-Drive

This ledger records approved default decisions governing all phases. Any change requires documenting reason, alternatives, cost, risk, and migration impact — plus owner approval where indicated.

| # | Decision Area | Approved Direction | Status | Notes / Verification |
| --- | --- | --- | --- | --- |
| 1 | Complete rewrite | **Not permitted** | Locked | Incremental hardening & refactoring only |
| 2 | Framework | **Retain Next.js + TypeScript** | Locked | Already in use (`src/app/`, strict TS) |
| 3 | Framework version | **Prefer compatible stable release** | Pending Phase 2 | Currently `next@16.3.0-preview.5`; npm audit recommends `16.5.3` |
| 4 | Database | **Retain MongoDB + Mongoose** | Locked | 19 models, indexes, Atlas M0 compatible; patch Critical CVEs in Phase 2 |
| 5 | Appwrite migration (DB) | **Requires separate evaluation & owner approval** | Locked | No Appwrite DB code exists; branch name reflects Appwrite Sites hosting |
| 6 | Architecture | **Modular monolith + isolated workers where justified** | Locked | Move FFmpeg/reels/carousel/Baileys out of storefront request paths |
| 7 | Microservices | **Avoid unnecessary complexity** | Locked | Keep small-business operational footprint |
| 8 | Storefront | **Premium multi-category online shopping brand** (automotive heritage retained) | Updated (2026-12-24) | Owner expanded Pak-o-Drive beyond automotive-only. Keep brand `Pak-o-Drive`, domain `pakodrive.pk`, Pakistan/PKR/COD. Preserve existing automotive catalog & URLs while enabling clean multi-category navigation & merchandising. |
| 9 | Admin dashboard | **Professional business management interface** | Locked | Real DB metrics only; distinguish revenue, gross, contribution & net profit |
| 10 | Customer checkout | **Guest checkout supported** | Locked | Do not force account creation |
| 11 | Primary payment method | **Cash on Delivery (COD)** | Locked | Centralize any online-payment discount (currently hardcoded `150` PKR in `orders/route.ts:277`) |
| 12 | Online payments | **Optional, provider-dependent** | Locked | JazzCash / Easypaisa / Bank Transfer enum must be normalized |
| 13 | WhatsApp | **Retain as customer support & commerce channel** | Locked | Isolate Baileys worker; keep manual `wa.me` fallback always working |
| 14 | Reviews | **Genuine and verifiable** | Locked | Delivered-order verification, moderation queue (`isApproved: false` default), no auto-verified badges |
| 15 | Product ratings | **Calculated from actual eligible reviews** | Locked | Zero-review products show NO fabricated rating/count on UI or JSON-LD |
| 16 | Fake live shoppers | **Remove** | Locked | Remove `14 people viewing` (`StockUrgencyBanner.tsx:69`) and `14 shoppers` (`ProductActions.tsx:110`) |
| 17 | Fake customer statistics | **Remove or replace with verified data** | Locked | Remove `RECENT_SALES_NOTIFICATIONS`, `140+ Twin Cities orders`, `|| 14`, `|| 15`, random import review counts, JSON-LD `Math.max(..., 18)` |
| 18 | Inventory | **Atomic, consistent, and auditable** | Locked | Prevent negative stock, add movement ledger, idempotent cancel/return restock |
| 19 | Shipping | **Centralized and configurable** | Needs owner confirmation | **CONFLICT FOUND:** `constants.ts` (Rs. 199 / free >= 2,500), Trust badges (`Free Delivery on 2+ Products`), `shippingRates.ts` (Twin Cities Free, Punjab/KPK 200, Sindh 300, Remote 350, free @ 5k/8k), `google-merchant.xml` (Rs. 200 flat). **Owner must confirm authoritative policy before Phase 1 changes.** |
| 20 | Return policy | **Single authoritative policy** | Needs owner confirmation | **CONFLICT FOUND:** `productSeo.ts:217` says `3` days; legacy docs say `7` days. **Owner must confirm before Phase 1/7.** |
| 21 | Product bundles | **Inventory-aware** | Locked | Validate active/start/expiry dates and decrement/restore component SKU stock atomically |
| 22 | Pricing | **Server-authoritative** | Locked | Never trust client-submitted prices, discounts, shipping, or totals |
| 23 | AI content | **Approval-based and fact-checked** | Locked | Draft status by default; human approval before publishing |
| 24 | AI automation | **Budget-controlled** | Locked | Centralized gateway, timeouts, usage logs, daily/monthly caps |
| 25 | Blog strategy | **Quality over quantity** | Locked | Search intent mapping, dedup, anti-cannibalization, approval workflow |
| 26 | Heavy processing | **Background jobs where necessary** | Locked | FFmpeg/reels/carousel/Baileys isolated from storefront serverless functions |
| 27 | Hosting | **Free or affordable commercial-use-compatible** | Locked | Do NOT use Vercel Hobby commercially. Keep GI Karobar 100% isolated |
| 28 | Production deployment | **Explicit owner approval required** | Locked | Never deploy or touch prod DB without written approval |

## Owner-Approved Decisions Recorded (Phase 1 Start — 2026-12-24)

1. **Shipping Policy (Decision 1):** Centralized admin-configurable `CommercePolicy` (`active` vs `draft`). Draft defaults prepared for dev/testing: RWP/ISB PKR 150, Punjab/KPK PKR 200, Sindh/Balochistan PKR 250, Remote PKR 350, free threshold PKR 5,000. **Existing production checkout rules remain preserved via `legacy_fallback` until owner explicitly activates draft.** Immutable shipping snapshot stored on every new order.
2. **Online Payment Discount (Decision 2):** Hardcoded PKR 150 removed from checkout & `useCheckout.ts`. Replaced with configurable payment-method discount rules (**disabled by default**). Never applies to COD. Orders never marked paid without verified payment evidence note.
3. **Return & Replacement Policy (Decision 3):** Proposed 7-day request window stored in draft/configurable `CommercePolicy` + `ReturnRequest` model supporting inspection status & inventory disposition. Damaged/defective/unsellable items are **NEVER** auto-restocked. Final activation awaits owner approval.
4. **Credential Rotation (Decision 4):** Pending owner verification — NOT marked rotated. Safe rotation checklist recorded in [SECURITY_PLAN.md](./SECURITY_PLAN.md#3-safe-credential-rotation-checklist-decision-4--pending-owner-verification).
5. **Hosting & Package Manager (Decision 5):** Retain **Appwrite Sites** hosting target and **MongoDB/Mongoose**. Standardize on **npm** (new packages installed via `npm`; `pnpm-lock.yaml` retained until CI/workflow usage is fully migrated/confirmed). Node.js version standardization queued in Phase 3.
6. **High-Value COD Confirmation (Decision 6):** Automated SMS/WhatsApp OTP deferred to **Phase 10**. Manual confirmation workflow implemented (`requiresManualConfirmation`, `confirmationStatus: 'pending'`) with configurable PKR **10,000** threshold — never auto-cancels legitimate orders.
7. **Business Scope Expansion (2026-12-24 — Owner Decision):** Pak-o-Drive is expanding from automotive-only into a **multi-category online shopping brand for Pakistan**. Retain brand name `Pak-o-Drive`, domain `pakodrive.pk`, currency `PKR`, and primary payment method `Cash on Delivery`. All future design system, storefront, admin catalog, SEO, and growth phases must support multiple product verticals cleanly without breaking existing automotive URLs or SEO equity.
