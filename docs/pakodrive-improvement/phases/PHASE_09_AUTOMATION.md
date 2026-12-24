# Phase 09 — Reliable AI, WhatsApp & Marketing Automation

## Status
**NOT STARTED**

## Objective
Make AI content, WhatsApp commerce/bot, courier booking, and social media automation reliable, budget-controlled, fault-isolated, and compliant — ensuring automation failures NEVER interrupt customer checkout.

## Current Verified Problems
- `src/worker/bot.mjs` (1,587 lines) uses unofficial `@whiskeysockets/baileys@7.0.0-rc14` (account ban/disconnect risk) and contains a non-existent/typo model name (`gemini-3.5-flash` at line 70) and bare `https://pakodrive.pk` URL.
- Multiple overlapping AI engines (`geminiAssistant.ts`, `geminiBlogGenerator.ts`, `multiAiEngine.ts`, `multiAiBlogGenerator.ts`, `adminAiEngine.ts`, `dynamicCarouselAiEngine.ts`, `adIntelligenceAi.ts`, `visionAiEngine.ts`) without unified budgets, usage logs, or timeouts.
- `src/lib/couriers/index.ts` silently generates fake CNs (fixed in Phase 1; verify live PostEx/Trax integration with real test keys in Phase 9).
- `.github/workflows/deploy-alwaysdata.yml` masks errors (`continue-on-error: true`, `exit 0`), hardcodes SSH user/host, and targets `main`.
- `daily-instagram-reel.yml` runs `pnpm install --no-frozen-lockfile` + `apt-get install ffmpeg` every run.

## Scope
- Centralized AI Gateway (`src/infrastructure/integrations/aiGateway.ts`): provider/model config, valid model IDs, timeouts, retries, budget cap, usage logging, structured output validation, PII stripping.
- Human approval workflow for all public AI content (blogs, descriptions, social posts).
- WhatsApp reliability: document Baileys ban risks & official WhatsApp Business Platform migration criteria; isolate `.whatsapp_auth` volume; exponential backoff; message deduplication; manual `wa.me` fallback always available.
- Reliable background job model (`BackgroundJob`: pending/running/completed/failed/retry/cancelled) with idempotency & max retries.
- Clean up GitHub Actions workflows (frozen lockfile, secrets, real exit codes).
- Live courier integration testing (PostEx/Trax) once owner supplies sandbox/production credentials.

## Out of Scope
- Auto-migrating to paid WhatsApp Business API without owner approval.
- Sending unconsented bulk spam messages.

## Dependencies
- Phases 2, 3, 8 complete.

## Implementation Tasks
- [ ] Build centralized AI Gateway with timeouts, budgets, usage logs, PII redaction, and valid model IDs.
- [ ] Fix `src/worker/bot.mjs` model fallback list (`gemini-3.5-flash`), canonical URL (`www.pakodrive.pk`), and split modularly.
- [ ] Implement `BackgroundJob` queue with idempotency, retry limits, and admin visibility.
- [ ] Enforce human draft/approval gates on blog and social posting jobs.
- [ ] Verify PostEx / Trax adapters (timeout, error parsing, zero fake fallback) with real/mocked responses.
- [ ] Harden all 5 `.github/workflows/*.yml` files.
- [ ] Document Baileys vs Official WhatsApp Business Platform cost/risk comparison for owner.

## Acceptance Criteria
- Checkout succeeds 100% even when AI, WhatsApp, email, and social APIs are offline.
- AI budget limit halts runaway calls cleanly.
- Failed jobs retry safely without duplicating posts or messages.

## Rollback Strategy
Keep `DISABLE_CRON_JOBS=true` and `wa.me` manual links active regardless of worker status.
