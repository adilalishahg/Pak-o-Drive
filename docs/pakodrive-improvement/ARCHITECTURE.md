# Architecture — Pak-o-Drive

## 1. Current Verified Architecture

```text
Pak-o-Drive (Monorepo on branch codex/pakodrive-appwrite)
├── src/
│   ├── app/              41 page.tsx routes (storefront + /admin) & 62 API route handlers
│   ├── components/       192 files (storefront, product, blog, admin, common, layout)
│   ├── context/          CartContext, AdminUploadContext, AdminErrorContext, etc.
│   ├── hooks/            51 custom hooks
│   ├── lib/              100+ mixed files: commerce, caching, auth, SEO, AI, video/FFmpeg,
│   │                     carousel PDF/SVG, audio, WhatsApp, couriers, social autoposting
│   ├── models/           19 Mongoose schemas
│   ├── types/            13 TypeScript definition files
│   ├── utils/            conversionApi.ts, imageOptimizer.ts
│   ├── scripts/          seed.ts, clear.ts
│   ├── worker/           bot.mjs (1,587 lines, Baileys), whatsapp-worker.ts
│   └── proxy.ts          Next.js 16 proxy (social crawler OG rewrite)
├── desktop/              Electron POS client (contextIsolation: true, nodeIntegration: false, sandbox: true)
├── scripts/              38 CLI scripts (reels, carousels, social posting, build-small, indexes)
├── .github/workflows/    5 workflows (4 manual dispatch + deploy-alwaysdata.yml on main)
└── public/               Static assets, legacy animate/lightbox/owlcarousel libs
```

### Architectural Strengths Already Present
- App Router with React Server Components, `unstable_cache` + tag invalidation (`src/lib/cache.ts`), `revalidate = 120` on `/` (since commit `863b8b6` / `eec6ab7`).
- `src/proxy.ts` has a tight `matcher` excluding `/api`, `/_next/*`, and static assets.
- `src/lib/adminAuth.ts` implements HMAC-SHA256 `HttpOnly`, `SameSite=Lax`, `Secure` (prod) session cookies with `timingSafeEqual` and fail-closed env validation.
- All 62 API routes checked: admin mutation routes enforce `isAdminAuthenticated()`, cron routes enforce `CRON_SECRET` + `DISABLE_CRON_JOBS`.
- `desktop/src/main/window.ts` enforces strict Electron isolation (`nodeIntegration: false`, `contextIsolation: true`, `sandbox: true`, `webSecurity: true`).
- `src/lib/mongodb.ts` reuses a global cached Mongoose connection with `maxPoolSize: 10`, `minPoolSize: 1`, `serverSelectionTimeoutMS: 10_000`.
- Side-by-side benchmark in `PAKODRIVE_BENCHMARK_REPORT.md` documented -92.6% CPU across 3,600 requests between `ab59b41` and `a927f30`.

### Structural Debt & Boundaries Violated
- **`src/lib/` is overloaded:** Storefront commerce logic sits side by side with FFmpeg video rendering, carousel PDF generation, trending audio synthesis, LinkedIn/Twitter/Instagram/TikTok posting, and AI engines.
- **20 Turbopack dynamic-FS warnings** (documented in `PAKODRIVE_FINAL_OPTIMIZATION_REPORT.md`) come from `carousel/engine.ts`, `trendingAudioService.ts`, and `viralMotionReelEngine.ts` using runtime `fs`/`path`.
- **Fat API routes:** `src/app/api/orders/route.ts` (383 lines) and `src/app/api/products/route.ts` (507 lines) mix validation, pricing, stock mutations, notifications, and HTTP responses.
- **AI call inside synchronous CRUD:** `PUT /api/products/[id]` invokes `generateAiProductSeo()` directly during product updates.
- **Dual lockfiles & version drift:** Both `package-lock.json` and `pnpm-lock.yaml` exist; Node versions differ across local (`24.13.0`), Dockerfile (`22`), and Netlify (`20`).
- **Missing automated test suite:** Zero `test` script in `package.json`; no Vitest/Jest/Playwright config committed.
- **In-memory rate limiter:** `src/lib/rateLimiter.ts` stores counters in a process-local `Map` with an unref'd `setInterval`, ineffective across serverless instances or restarts.
- **Repository bloat/clutter:** Root contains `%USERPROFILE%/`, `python.zip` (11 MB), `python_installer.exe` (26 MB), `Electro-Bootstrap-1.0.0.zip` (git-tracked), `_template_backup/`, `theme1/`, `temp_cinematic_reel/`, `temp_mindset_reel/`, `scratch/`.

### Phase 1 Commerce Architecture Additions (2026-12-24)
- `src/lib/security.ts` — shared escaping, E.164 phone normalization, recursive unsafe-key stripping, and binary magic-byte detection.
- `src/lib/commerce/money.ts` — integer minor-unit (paisa) arithmetic.
- `src/lib/commerce/orderStateMachine.ts` — valid lifecycle transitions (legacy `On the Way` preserved).
- `src/lib/commerce/policyCalculator.ts` & `policyService.ts` — single authoritative `CommercePolicy` precedence engine (browser-safe pure calculator + MongoDB active/draft loader).
- `src/lib/commerce/validation.ts` — centralized Zod v4 schemas for checkout, reviews, and policy configuration.
- `src/lib/commerce/inventoryService.ts` — atomic transactional deduction, combined direct+bundle demand aggregation, `InventoryMovement` ledger, one-time cancel/sellable-return restock, damaged-return write-off.
- `src/lib/commerce/checkoutService.ts` — server-authoritative `placeOrder()` with idempotency key + SHA-256 fingerprint + immutable order snapshots + high-value COD manual confirmation flag.
- `src/lib/commerce/reviewService.ts` — SHA-256 expiring single-use delivered-order review tokens + `reviewsCount` aggregation fix.
- `src/app/admin/commerce-policy/page.tsx` + `src/hooks/useAdminCommercePolicy.ts` — draft/activate policy management UI.

## 2. Target Modular Monolith Architecture (Phase 3 Goal)

Adapt incrementally without breaking public URLs or moving files blindly:

```text
src/
├── app/                     Thin pages & API controllers only
├── components/
│   ├── ui/                  Design-system primitives
│   ├── storefront/          Customer-facing views
│   ├── admin/               Admin suite views
│   └── shared/              Cross-surface components
├── modules/
│   ├── catalog/             Products, variants, categories, search
│   ├── inventory/           Atomic stock, bundle expansion, movement ledger
│   ├── checkout/            Server-authoritative pricing, idempotency, validation
│   ├── orders/              Lifecycle state machine, cancel/return restock, tracking
│   ├── promotions/          Campaign offers, bundles, coupons, expiry validation
│   ├── reviews/             Verified-purchase reviews, moderation, rating aggregation
│   ├── shipping/            Single authoritative Pakistan zone & policy config
│   ├── customers/           Customer insights & order-history lookup
│   ├── marketing/           Approval-based AI drafts, feeds, social job enqueue
│   └── analytics/           Batched events, profitability aggregations
├── infrastructure/
│   ├── database/            MongoDB connection, transaction helper, indexes
│   ├── auth/                Admin session, RBAC, throttling
│   ├── storage/             Cloudinary adapter (fail explicitly in prod, no local fallback)
│   ├── cache/               unstable_cache & tag purging
│   └── integrations/        Couriers (fail loudly), Resend, AI gateway, WhatsApp bridge
├── config/                  Validated env schema, site/store constants, policy defaults
├── hooks/                   Client UI hooks
├── types/                   Strict shared types (replacing `any`)
└── utils/                   Pure helpers (PKR formatting, phone E.164, escaping)

workers/                     Isolated Baileys WhatsApp bot + FFmpeg/carousel/AI job runners
tests/                       Unit, integration (MongoMemoryServer), and Playwright E2E
```

## 3. Non-Negotiable Boundary Rules
1. Heavy/persistent workloads (`baileys`, `ffmpeg`, `msedge-tts`, `sharp` reel pipelines, `@resvg/resvg-js` PDF decks) **never** execute inside customer storefront request paths.
2. Public URLs (`/product/[slug]`, `/category/[slug]`, `/auto/[slug]`, `/general/[slug]`, `/shop`, etc.) remain 100% preserved.
3. No direct business logic or fake fallback data in UI components.
4. No silent fallbacks for external integrations (especially courier booking & Cloudinary uploads).
