# Master Roadmap — Pak-o-Drive (Phases 0–11)

> **Execution rule:** Do NOT begin storefront redesign (Phases 4–5) until critical commerce integrity (Phase 1) and security (Phase 2) issues are resolved and verified.  
> **Deployment rule:** Do NOT deploy to production or modify production MongoDB without explicit owner approval.

## Prioritized Implementation Order

| Phase | Name | Business Priority | Core Outcome | Dependencies |
| --- | --- | --- | --- | --- |
| **0** | Repository Audit, Baseline & Planning | P0 (Immediate) | Verified repo truth, baseline builds/checks, full documentation suite | None |
| **1** | Critical Commerce & Data Integrity | P0 (Highest Business Risk) | Atomic stock/bundle decrements, server-authoritative checkout, idempotency, real reviews/ratings, remove fake urgency & sales popups, central shipping/return policy | Phase 0 + owner policy confirmation |
| **2** | Application Security & Data Protection | P0 (Security Critical) | Upgrade vulnerable deps (`mongoose`, `mongodb`, `next` stable, `sharp`), fix LinkedIn OAuth XSS/CSRF, harden upload/mass-assignment/ReDoS/CSP/HSTS, rotate exposed secrets | Phase 0 (can start planning alongside Phase 1) |
| **3** | Architecture, Code Quality & Maintainability | P1 | Thin routes, extracted commerce services, shared validation schemas, enum alignment, remove unused `critters`/stray artifacts, reduce `any` (572 occurrences), index optimization | Phases 1–2 |
| **4** | Professional Design System | P1 | Consolidate Bootstrap + Tailwind v4 + `style.css` + `globals.css` safely, central CSS tokens, WCAG 2.2 AA primitives, multi-category retail tone (flexible across automotive + lifestyle/tech/home) | Phase 3 |
| **5** | Premium Storefront & CRO | P1 | Homepage, PLP, PDP, Cart, Guest Checkout, Order Tracking & Policy pages built for a multi-category Pakistan store using honest data and design tokens | Phase 4 |
| **6** | Admin Dashboard & Business Intelligence | P2 | Real P&L metrics (`costPrice`, expenses, COD RTO), multi-category catalog management, order lifecycle UI, inventory ledger UI, marketing/settings hub, eliminate remaining `confirm()` | Phases 1, 3, 4 |
| **7** | Technical SEO & Organic Growth | P1/P2 | Honest JSON-LD, Merchant Center canonical slug & shipping fix, `pakodrive.com`→`www.pakodrive.pk`, sitemap/robots hygiene, multi-category + automotive/vehicle hubs, approval-based blog | Phases 1, 5 |
| **8** | Performance & Low-Cost Hosting | P2 | Core Web Vitals targets, remove unused CSS/icon bundles, offload FFmpeg/carousel/bot workers, hosting tier validation | Phases 3, 4, 5 |
| **9** | Reliable AI, WhatsApp & Marketing Automation | P2 | Centralized AI gateway + budget cap, fix `gemini-3.5-flash` fallback, isolate Baileys `bot.mjs`, reliable job queue, remove fake courier CN fallback | Phases 2, 3, 8 |
| **10** | Business Growth & Profitability | P3 | Shop by Vehicle, smart compatible bundles, true contribution profit reporting, COD confirmation/RTO workflow, deduped conversion tracking | Phases 1, 6, 7 |
| **11** | Production Readiness, Testing & Release | P0 (Release Gate) | Automated unit/integration/Playwright E2E suites, 7-viewport visual audit, backup restore test, security & SEO gates, release checklist | Phases 1–10 + owner sign-off |

## Key Phase Gates

Every phase must pass these gates before being marked complete:
1. Code changes reviewed and scoped (no unrelated rewrites).
2. `npx tsc --noEmit`, `npm run lint`, and relevant tests/build run with **actual recorded outputs**.
3. Security, SEO, performance, and migration impacts documented.
4. Phase doc, `PROGRESS_TRACKER.md`, `CHANGELOG.md`, and `HANDOFF.md` synchronized.
5. Rollback plan verified.

## Estimated Effort Ordering Note

This roadmap deliberately orders by **risk reduction and business trust** rather than visual excitement:
1. Stop stock leaks, fake reviews/ratings, fake "14 viewers" / fake "Verified COD Order" popups, fake courier tracking IDs, and broken order state transitions first (**Phase 1**).
2. Patch Critical CVEs (`mongoose`, `mongodb`), preview Next.js (`16.3.0-preview.5` → stable), reflected XSS in LinkedIn callback, mass-assignment in product updates, and unvalidated uploads (**Phase 2**).
3. Clean architecture and styling collisions before touching storefront visuals (**Phases 3–5**).
4. Keep automation & heavy media isolated from storefront request paths (**Phases 8–9**).
