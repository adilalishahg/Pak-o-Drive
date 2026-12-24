# Phase 00 — Repository Audit, Baseline & Planning

## Status
**VERIFIED** (Phase 0 complete — stopped awaiting owner approval before Phase 1)

## Objective
Establish the verified current state of the Pak-o-Drive repository on branch `codex/pakodrive-appwrite`, reconcile legacy documentation claims against actual source code, create the complete improvement documentation suite, and capture real baseline check outputs without modifying application code or production data.

## Current Verified Problems
See [CURRENT_STATE_AUDIT.md](../CURRENT_STATE_AUDIT.md) and [RISK_REGISTER.md](../RISK_REGISTER.md) (16 prioritized risks: 4 Critical, 6 High, 4 Medium, 2 Low).

## Scope
- Full repository, config, API route, model, CSS, desktop POS, worker, and workflow inspection.
- Reading all existing root Markdown docs and verifying claims against current source.
- Creating `docs/pakodrive-improvement/` (19 root files + 12 phase docs).
- Running baseline `npx tsc --noEmit`, `npm run lint`, `npm run build`, and `npm audit --omit=dev`.
- Recording missing credentials, tools, and test harness gaps.

## Out of Scope
- Modifying application source code, database schemas, or production data.
- Installing or upgrading dependencies.
- Redesigning storefront or admin UI.
- Deploying to production.

## Dependencies
None (initial phase).

## Implementation Tasks
- [x] Verify Git branch (`codex/pakodrive-appwrite`, HEAD `863b8b6`), clean working tree, and preserve owner files.
- [x] Read existing root Markdown documentation & prior audit/benchmark reports.
- [x] Verify actual framework (`next@16.3.0-preview.5`, `react@19.2.4`), database (`mongoose@^9.7.1`, no Appwrite DB SDK), and lockfiles (both `package-lock.json` and `pnpm-lock.yaml`).
- [x] Audit 62 API route files (auth, cron, rate limits, `ObjectId.isValid`), 19 Mongoose models, fake stats/ratings/urgency, native dialogs, CSS stack, Electron isolation, workflows, and `pakodrive.com` drift.
- [x] Record local `.env` variable **names only** and missing required env vars.
- [x] Run `npx tsc --noEmit` → **VERIFIED** (exit 0, 35.0s).
- [x] Run `npm audit --omit=dev` → **VERIFIED** (exit 1; 19 vulns: 2 critical, 13 high, 4 moderate).
- [x] Run `npx eslint src` → **VERIFIED** (exit `1`, `235.5s`, **903 problems: 723 errors, 180 warnings**; full `npm run lint` hung scanning non-app folders and was replaced with scoped `src/` run).
- [x] Run isolated offline `npm run build` → **VERIFIED** (exit `0`, `289.9s`, compiled `2.1min`, TS `45s`, `179` static/SSG pages, **1** Turbopack dynamic-FS warning at `src/lib/instagramReelPostService.ts:214:33`; offline DB prevented touching live Atlas).
- [x] Create complete `docs/pakodrive-improvement/` structure.
- [x] Document prioritized roadmap and owner decisions needed before Phase 1.

## Affected Files
- Created: `docs/pakodrive-improvement/**` only (zero `src/` edits).

## Business Decisions
See [BUSINESS_DECISIONS.md](../BUSINESS_DECISIONS.md) — 7 owner confirmations queued prior to Phase 1.

## Acceptance Criteria
- [x] Repository architecture understood and documented.
- [x] All major modules inventoried in [FEATURE_INVENTORY.md](../FEATURE_INVENTORY.md).
- [x] Previous audit findings verified or rejected with code citations.
- [x] Critical risks prioritized in [RISK_REGISTER.md](../RISK_REGISTER.md).
- [x] All baseline lint/typecheck/build/audit results recorded.
- [x] Master roadmap complete.
- [x] Zero production data modified.

## Testing, Security & Performance Considerations
- Read-only inspection only; no runtime mutations.
- No secret values read or logged.
- Isolated test DB (`MongoMemoryServer`) and test runner (`test` script) noted as missing (to be introduced in Phase 1).

## Migration Requirements
None.

## Rollback Strategy
Remove `docs/pakodrive-improvement/` if unwanted (no application changes made).

## Remaining Risks & Blockers
- No automated test runner/suite in repository.
- ESLint reports 723 errors & 180 warnings across `src/` (incl. false `rules-of-hooks` errors on `src/worker/*`).
- Duplicate & off-topic blog slugs observed in offline SSG build output (e.g. `generative-ai-autonomous-agents-remote-work-*`, multiple `diy-car-interior-deep-cleaning-*`).
- Owner policy confirmations pending for shipping, online payment discount, return window, hosting target, credential rotation, and package manager.
