# Release Checklist — Pak-o-Drive

> **Gate rule:** Production deployment requires **explicit written owner approval** after every required item below has recorded evidence (never fabricated).

## Pre-Release Verification (Phase 11 Target)

- [ ] **Owner approval** recorded in writing for deployment target, DNS cutover (if any), and policy configs.
- [ ] **Backup verified:** Fresh MongoDB Atlas snapshot / `mongodump` taken and test-restored to an isolated staging DB.
- [ ] **Credentials rotated:** `MONGODB_URI` (least-privilege user), `ADMIN_USERNAME`, `ADMIN_PASSWORD`, `ADMIN_SESSION_SECRET`, `CRON_SECRET`.
- [ ] **Environment variables set** on hosting platform (no secrets committed to Git; `DISABLE_CRON_JOBS=true` on web storefront).
- [ ] **Static gates green:** `npx tsc --noEmit` (0 errors), `npm run lint` (0 errors), `npm run build` (clean exit 0).
- [ ] **Dependency audit clean:** `npm audit --omit=dev` shows 0 Critical vulnerabilities (any remaining documented).
- [ ] **Automated tests progress (Phase 1 complete; E2E pending Phase 11):** `27 / 27` Vitest unit/security/integration tests pass on `MongoMemoryReplSet`. Playwright E2E (15 journeys) remains queued for Phase 11.
- [ ] **Responsive audit complete:** Verified at `320`, `360`, `390`, `768`, `1024`, `1440`, `1920` px with screenshots.
- [x] **Fake trust / JSON-LD ratings removed in code (Phase 1E):** Zero fake `aggregateRating`, zero `14 viewers` / `14 shoppers`, zero fake `LiveSalesNotification` / `RecentSalesNotification`, zero random import review counts. *(Pending owner dry-run check of legacy prod DB data via `scripts/dry-run-reconcile-reviews.ts`.)*
- [ ] **SEO & Merchant feed full audit (Phase 7):** Canonical `/product/${slug}` and policy-driven shipping updated in `google-merchant.xml/route.ts`; 17 `pakodrive.com` refs & blog slug cleanup remain for Phase 7.
- [ ] **Security headers verified:** `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, HSTS, CSP checked in production headers.
- [ ] **Isolation verified:** GI Karobar (`karobar.pakodrive.pk`), MX records, and independent WhatsApp bot untouched.
- [ ] **Smoke tests on staging/preview:** `/`, `/shop`, `/product/[slug]`, `/cart`, `/checkout` (synthetic order), `/track-order`, `/admin/login`, unauthenticated `GET /api/orders` returns `401`.
- [ ] **Rollback plan tested:** Previous deployment pinned and DNS/hosting rollback procedure documented.
- [ ] **Monitoring enabled:** Uptime check, error alerts, Atlas connection/ops alerts, hosting quota alerts at 70% and 85%.
