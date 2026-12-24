# AI & Developer Handoff Context — Pak-o-Drive

> Read this file alongside `MASTER_ROADMAP.md`, `PROJECT_CONTEXT.md`, `BUSINESS_DECISIONS.md`, `PROGRESS_TRACKER.md`, and the active phase document at the start of every session.

- **Project Purpose:** Pak-o-Drive (https://www.pakodrive.pk/) — Pakistani **multi-category online shopping brand** (expanding beyond automotive-only while retaining automotive accessories, car care, lighting, fragrances & gadgets catalog). Currency: PKR, primary payment: Cash on Delivery (COD), WhatsApp-assisted. Completely isolated from GI Karobar.
- **Current Architecture:** Modular monolith in transition — Next.js **`16.5.3`** (App Router, stable), React `19.2.4`, TypeScript (`strict: true`), Tailwind v4 + Bootstrap CSS (`232 KB`) + `style.css`, MongoDB + Mongoose **`9.13.6`** (`mongodb 7.9.1`, **no Appwrite DB**), Cloudinary, Resend, separate Electron POS (`desktop/`), separate Baileys WhatsApp worker (`src/worker/bot.mjs`, 1,587 lines).
- **Current Branch & Commit:** `codex/pakodrive-appwrite` at HEAD `863b8b6` (tracks `origin/codex/pakodrive-appwrite`). Local `main` is at `ab59b41`.
- **Completed Phases:** **Phase 0** (`11/11`), **Phase 1** (`8/8`), **Phase 2** (`10/10` — **VERIFIED**).
- **Current Phase:** **Paused after Phase 2** — awaiting explicit owner approval to begin **Phase 3 — Architecture, Code Quality & Maintainability**.
- **Verified Tasks:** Phase 2 upgraded `next`→`16.5.3`, removed `critters`, achieved **`0` prod npm vulnerabilities**; hardened all 6 cron routes (`src/lib/cronAuth.ts`, removed `pakodrive_secret_2026`), remaining 5 `[id]` APIs, DOCX parser, 4 public rate-limited routes, headers/HSTS/Permissions-Policy, `deploy-alwaysdata.yml`, `.env.example`, and `src/config/env.ts`; updated roadmap docs for **multi-category expansion**.
- **Pending Tasks:** Owner credential rotation confirmation, optional activation of draft `CommercePolicy`, owner approval to start **Phase 3**.
- **Modified Application Files:** **NONE** (Phase 0 created `docs/pakodrive-improvement/**` only).
- **Important Business Decisions:** See [BUSINESS_DECISIONS.md](./BUSINESS_DECISIONS.md) — retain Next.js & MongoDB, no rewrite, remove ALL fake ratings/reviews/viewers/sales popups, server-authoritative pricing, atomic/auditable inventory, approval-based AI, commercial-eligible low-cost hosting, no deploy without owner approval.
- **Test Results:** Vitest `5.1.2` + `MongoMemoryReplSet` — **`29 / 29` PASS** (`14` unit + `7` API security + `8` ACID transaction integration). `tsc --noEmit` = **PASS** (`0` errors, `61.2s`); `npm audit --omit=dev` = **`0` vulnerabilities (exit `0`)**; offline `next@16.5.3` build = **PASS** (`0`, `244.8s`, `83/83` static pages, `1` Turbopack warning).
- **Top Known Issues:** Fake JSON-LD `aggregateRating` (`productSeo.ts:223-224`), fake `14 viewers` / `14 shoppers`, fake `RECENT_SALES_NOTIFICATIONS` popup, fake courier CNs (`couriers/index.ts:112-135`), auto-verified/auto-approved reviews + `reviewCount` typo (`reviews/route.ts`), bundle stock bypass & missing expiry check (`orders/route.ts:138-163`), no order restock on cancel (`orders/[id]/route.ts`), LinkedIn callback XSS/CSRF (`auth/linkedin/callback/route.ts:15-17`), product `PUT` mass assignment, 4 conflicting shipping policies, 3- vs 7-day return policy conflict.
- **Blockers / Owner Decisions Needed:**
  1. Confirm authoritative shipping rates & free-delivery threshold.
  2. Confirm whether Rs. 150 online payment discount (`orders/route.ts:277`) is intended.
  3. Confirm return/replacement window (`3` vs `7` days).
  4. Confirm MongoDB/Admin/Cron credential rotation status (`MONGODB_CREDENTIAL_ROTATION_CHECKLIST.md`).
  5. Confirm primary hosting target & package manager (`pnpm` vs `npm`).
- **Required Environment Variables (Names Only):**
  - Core: `MONGODB_URI`, `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_WHATSAPP_NUMBER`, `ADMIN_USERNAME`, `ADMIN_PASSWORD`, `ADMIN_SESSION_SECRET`, `CRON_SECRET`, `DISABLE_CRON_JOBS`.
  - Media/Email/Couriers: `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, `POSTEX_API_TOKEN`, `TRAX_API_KEY`.
  - AI/Social/Analytics: `GEMINI_API_KEY`, `GROQ_API_KEY`, `HUGGINGFACE_API_KEY`, `LINKEDIN_*`, `INSTAGRAM_*`, `BUFFER_*`, `TWITTER_*`, `META_PIXEL_ID`, `META_CAPI_ACCESS_TOKEN`, `TIKTOK_PIXEL_ID`, `TIKTOK_CAPI_ACCESS_TOKEN`, `WHATSAPP_EXCLUDED_NUMBERS`.
- **Migration Status:** None executed. Appwrite DB migration NOT started / NOT approved.
- **Next Recommended Action:** Wait for owner approval of Phase 2 report, then start **Phase 3 — Architecture, Code Quality & Maintainability** (`phases/PHASE_03_ARCHITECTURE.md`) covering multi-category architecture readiness, modular extraction, Node/lockfile alignment (`npm` primary), enum cleanup, repo clutter cleanup, and ESLint debt reduction.
