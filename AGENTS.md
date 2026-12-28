<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Pak-o-Drive UI contract (all contributors)
Before any UI task, read `design.md` and `docs/UI_REFERENCE_WORKFLOW.md`. Reuse `src/styles/design-tokens.css`, existing shared UI and storefront patterns before introducing styles or dependencies. Keep Next.js-generated guidance above intact.
- Inspect the current route and surrounding patterns; state the specific UX problem, reference rationale and reuse plan.
- Preserve branded colors, authentic product photos, actual prices/stock/reviews/policies and existing cart/checkout semantics. No fake metrics, paid services, copied reference art, or user data in screenshots.
- Follow mobile-first, accessible controls and reduced-motion rules. Never hide overflow as a substitute for fixing it.
- Run the design contract test, relevant regressions, TypeScript/build and synthetic mobile browser screenshots; review artifacts and note exact unverified checks. Do not say a test passed unless it ran.
- Do not make a separate design system per page. Any intentional shared token change must update the canonical documentation.
