# Phase 03 — Architecture, Code Quality & Maintainability

## Status
**NOT STARTED**

## Objective
Incrementally establish clean modular boundaries, thin API routes, strict TypeScript hygiene, aligned enums, single lockfile/Node version, and a clutter-free repository without breaking existing routes or SEO URLs.

## Current Verified Problems
- `src/lib/` mixes commerce, PDF carousels, FFmpeg video, audio, WhatsApp, and social autoposting.
- `src/app/api/orders/route.ts` (383 lines) & `src/app/api/products/route.ts` (507 lines) are fat handlers.
- `572` occurrences of `: any` / `as any` in `src/`.
- `ORDER_STATUSES` & `PAYMENT_METHODS` in `src/lib/constants.ts` mismatch `src/models/Order.ts`.
- Dual lockfiles (`package-lock.json` & `pnpm-lock.yaml`) and Node drift (`20`/`22`/`24`).
- Root clutter: `%USERPROFILE%/`, `python.zip`, `python_installer.exe`, git-tracked `Electro-Bootstrap-1.0.0.zip`, `_template_backup/`, `theme1/`, `temp_*_reel/`.
- `Product.ts` `pre('save')` uses CommonJS `require()`.
- `eslint.config.mjs` ignores only build folders (not `desktop/`, `_template_backup/`, `theme1/`, `admin_UI/`, `graft/`).

## Scope
- Extract domain services under `src/modules/` incrementally (catalog, inventory, checkout, orders, reviews, shipping).
- Align enums across `src/lib/constants.ts`, Mongoose models, API validators, and UI.
- Replace `any` on critical commerce/API/model boundaries first.
- Standardize on one package manager & one Node LTS version (`.nvmrc` / `engines` / Dockerfile / Netlify).
- Archive/remove unused root clutter (with owner confirmation).
- Tighten `eslint.config.mjs` ignores cleanly.

## Out of Scope
- Big-bang folder renames or microservices split.

## Dependencies
- Phases 1 & 2 verified.

## Implementation Tasks
- [ ] Standardize package manager (owner decision: pnpm vs npm) & remove redundant lockfile.
- [ ] Align Node version across `package.json` `engines`, Dockerfile, Netlify, and CI.
- [ ] Reconcile `ORDER_STATUSES` and `PAYMENT_METHODS` enums across `constants.ts` and `Order.ts`.
- [ ] Move core services into `src/modules/{catalog,inventory,checkout,orders,reviews,shipping}` keeping thin API handlers.
- [ ] Replace CommonJS `require()` inside `Product.ts` `pre('save')` with clean service call.
- [ ] Convert critical-path `any` types (orders, products, reviews, API responses) toward strict types.
- [ ] Clean root stray artifacts (`%USERPROFILE%/`, `python.zip`, `python_installer.exe`, `Electro-Bootstrap-1.0.0.zip`, temp reel dirs) after owner sign-off.
- [ ] Update `eslint.config.mjs` ignores and verify unused dependency audit.

## Affected Files
`src/lib/**`, `src/modules/**` (new), `src/models/Product.ts`, `src/app/api/**`, `eslint.config.mjs`, `Dockerfile`, `netlify.toml`, `package.json`.

## Acceptance Criteria
- All public routes and API contracts unchanged.
- `tsc --noEmit`, `npm run lint`, `npm run build`, and Phase 1–2 tests pass.
- Noticeable reduction in `any` on commerce core and zero stray clutter tracked in Git.

## Rollback Strategy
Move/refactor in small scoped commits with re-export shims during transition.
