# Project Context — Pak-o-Drive

## Business Identity (Updated — Multi-Category Expansion, 2026-12-24)

- **Project Name:** Pak-o-Drive
- **Production URL:** https://www.pakodrive.pk/
- **Target Market:** Pakistan
- **Primary Currency:** PKR (`Rs.` / `PKR`)
- **Business Model:** **Multi-category online shopping brand for Pakistan** (expanding beyond automotive-only while retaining existing automotive accessories, car care, lighting, fragrances & gadgets catalog, plus new lifestyle/general/electronics/home/tech categories approved by the owner). Cash on Delivery (COD) primary, WhatsApp-assisted commerce.
- **Isolation Rule:** Completely separate from GI Karobar (`karobar.pakodrive.pk`), GI Property, Vizz CRM, or any unrelated project. Never share hosting quotas, credentials, or codebases.

## Verified Repository Snapshot (Phase 0)

- **Workspace:** `d:\proj\Pak-o-Drive`
- **Active Branch:** `codex/pakodrive-appwrite` (tracks `origin/codex/pakodrive-appwrite`)
- **HEAD Commit:** `863b8b6` — *Reduce chat traffic and thumbnail weight, index stable catalog pagination and test scale*
- **Other Local Branch:** `main` (`ab59b41`, behind `origin/main` by 9 commits)
- **Working Tree:** Clean at Phase 0 start (before creating `docs/pakodrive-improvement/`)
- **Source Footprint:**
  - `511` files under `src/` (`.ts`, `.tsx`, `.mjs`, `.js`, `.css`)
  - `62` API route files under `src/app/api/`
  - `19` Mongoose models under `src/models/`
  - `51` hooks under `src/hooks/`
  - `192` component files under `src/components/`
  - `41` Next.js `page.tsx` routes under `src/app/`
  - `572` occurrences of `: any` / `as any` under `src/`
  - `38` scripts under `scripts/`
  - `5` GitHub Actions workflows under `.github/workflows/`
  - `1` Electron desktop POS sub-project under `desktop/` (excluded from root `tsconfig.json`)
  - `1` standalone Baileys WhatsApp worker (`src/worker/bot.mjs`, 1,587 lines) + `src/worker/whatsapp-worker.ts`

## Verified Runtime & Tooling Versions

| Component | Version (Actual) | Notes |
| --- | --- | --- |
| Node.js (local) | `v24.13.0` | Dockerfile/Netlify specify Node `22`/`20` — align versions! |
| npm | `11.6.2` | `package-lock.json` present |
| pnpm | `12.4.1` | `pnpm-lock.yaml` & `pnpm-workspace.yaml` ALSO present (dual lockfiles!) |
| Next.js | `16.3.0-preview.5` | **Preview release** (npm audit reports High severity; `16.5.3` available) |
| React / React-DOM | `19.2.4` | React Compiler enabled (`babel-plugin-react-compiler@1.0.0`) unless `PAK_LOW_MEMORY=1` |
| TypeScript | `^5` (`strict: true`) | `npx tsc --noEmit` passes cleanly |
| Tailwind CSS | `^4` | Coexists with Bootstrap CSS (232 KB) and `style.css` (20 KB) |
| Database / ODM | MongoDB + `mongoose@^9.7.1` | **NO Appwrite database SDK or code exists** |
| WhatsApp Library | `@whiskeysockets/baileys@7.0.0-rc14` | Unofficial multi-device socket RC release |

## Appwrite Status Verification

Despite the branch name `codex/pakodrive-appwrite`:
- **Zero Appwrite SDK dependencies** in `package.json`.
- **Zero Appwrite imports or references** in `src/`.
- `FREE_HOSTING_RECOVERY.md` references `https://pak-o-drive.appwrite.network/` purely as an **Appwrite Sites hosting endpoint** (alongside `build:small` commit `5319f18`). Database remains **MongoDB Atlas + Mongoose**.

## Required Environment Variables (Names Only — Never Values)

Observed in local `.env` (names only):
`MONGODB_URI`, `NEXT_PUBLIC_WHATSAPP_NUMBER`, `NEXT_PUBLIC_SITE_URL`, `NEXT_SITE_URL`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, `GEMINI_API_KEY`, `GEMINI_NAME`, `GEMINI_PROJ`, `GEMINI_PROJ_NUMBER`, `GROQ_API_KEY`, `HUGGINGFACE_API_KEY`, `HUGGINGFACE_MODEL`, `LINKEDIN_CLIENT_ID`, `LINKEDIN_CLIENT_SECRET`, `INSTAGRAM_APP_ID`, `INSTAGRAM_APP_SECRET`, `INSTAGRAM_ACCOUNT_ID`, `INSTAGRAM_ACCESS_TOKEN`, `BUFFER_ACCESS_TOKEN`, `BUFFER_TIKTOK_CHANNEL_ID`, `CRON_SECRET`, `TWITTER_CLIENT_ID`, `TWITTER_CLIENT_SECRET`, `TWITTER_API_KEY`, `TWITTER_API_SECRET`, `TWITTER_ACCESS_TOKEN`, `TWITTER_ACCESS_TOKEN_SECRET`, `TWITTER_USERNAME`, `TWITTER_WEBHOOK_URL`

Referenced in code/templates/workflows but **absent from local `.env`**:
`ADMIN_USERNAME`, `ADMIN_PASSWORD`, `ADMIN_SESSION_SECRET`, `DISABLE_CRON_JOBS`, `POSTEX_API_TOKEN`, `TRAX_API_KEY`, `META_PIXEL_ID`, `META_CAPI_ACCESS_TOKEN`, `NEXT_PUBLIC_META_PIXEL_ID`, `TIKTOK_PIXEL_ID`, `TIKTOK_CAPI_ACCESS_TOKEN`, `NEXT_PUBLIC_TIKTOK_PIXEL_ID`, `WHATSAPP_EXCLUDED_NUMBERS`, `ALWAYSDATA_SSH_PASSWORD`, `PAK_LOW_MEMORY`.

## Known Legacy Documentation Conflicts

Several root `.md` files (`PAKODRIVE_COMPREHENSIVE_AUDIT_REPORT.md`, `PAKODRIVE_ECOMMERCE_REPORT.md`, `PRD.md`, `phases.md`, `rules.md`) contain **aspirational or stale claims** (e.g., "98/100 Best-in-Class", "100% production-ready", OTP > PKR 10,000, fake scarcity recommendations). Always trust **verified source code** over legacy reports. See [CURRENT_STATE_AUDIT.md](./CURRENT_STATE_AUDIT.md).

## Canonical Domain Issue

Production domain is `https://www.pakodrive.pk/`, but **17 code references** under `src/` still use `pakodrive.com` (and `src/worker/bot.mjs` uses `https://pakodrive.pk` without `www`). Also env var `NEXT_SITE_URL` duplicates `NEXT_PUBLIC_SITE_URL`.
