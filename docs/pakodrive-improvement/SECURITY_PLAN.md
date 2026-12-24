# Security Plan — Pak-o-Drive

## 1. Verified Security Posture (Phase 0 Audit)

### Positive Controls Verified
- `src/lib/adminAuth.ts` uses HMAC-SHA256 signed `HttpOnly`, `SameSite=Lax`, `Secure` (production) cookies with `timingSafeEqual` and fails closed when `ADMIN_PASSWORD` or `ADMIN_SESSION_SECRET` (min 16 chars) is missing.
- Legacy `localStorage.getItem('admin_token')` hardcoded token references: **0 remaining** in `src/`.
- All 10 dynamic `[id]` API routes and checked admin routes enforce `isAdminAuthenticated()`.
- All 6 cron routes enforce `CRON_SECRET` checks (and `daily-master` / `auto-blog` have `DISABLE_CRON_JOBS` kill switch).
- `src/app/api/orders/track/route.ts` requires 8-char order suffix + phone/email, projects limited fields, and sets `Cache-Control: private, no-store`.
- `src/app/api/chat/sync/route.ts` validates 32-hex session ID format and sets `Cache-Control: private, no-store`.
- `desktop/src/main/window.ts` enables `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, `webSecurity: true`.

### Verified Security Findings (To Remediate in Phase 2)

| ID | Severity | Finding | Evidence | Remediation |
| --- | --- | --- | --- | --- |
| SEC-01 | **Critical** | `mongoose` & `mongodb` production CVEs (prototype pollution in update casting via `__proto__`-prefixed dotted path; missing `sanitizeFilter`; SRV redirect/timeout leak) | `npm audit --omit=dev` (2 critical) | Upgrade `mongoose` & `mongodb` to patched versions; enable `sanitizeFilter: true`; add schema allow-listing |
| SEC-02 | **Critical** | Historical `MONGODB_URI` exposure in git history of `src/worker/bot.mjs` | `MONGODB_CREDENTIAL_ROTATION_CHECKLIST.md` | Owner confirms Atlas DB user rotation + rotates `ADMIN_*` & `CRON_SECRET` |
| SEC-03 | **High** | **Reflected XSS + missing OAuth `state` CSRF + missing admin guard** in LinkedIn OAuth callback | `src/app/api/auth/linkedin/callback/route.ts:15-17` | Require `isAdminAuthenticated()`, verify CSPRNG OAuth `state` cookie, HTML-escape error strings, stop returning raw `tokenData` |
| SEC-04 | **High** | **Mass assignment** in `PUT /api/products/[id]` (`{ $set: body }`) | `src/app/api/products/[id]/route.ts:62-66` | Strictly allow-list mutable fields via Zod schema; block `_id`, `rating`, `reviewsCount`, `__proto__` |
| SEC-05 | **High** | **13 High CVEs in production deps** (`next@16.3.0-preview.5`, `sharp`, `postcss`, `dompurify`, `mammoth`, `es-toolkit`, `@xmldom/xmldom`, `critters` chain, `nanoid`, `source-map-js`) | `npm audit --omit=dev` | Upgrade `next` to stable (`16.5.3`+), remove unused `critters`, update patched deps, re-audit & verify build |
| SEC-06 | **High** | **File upload hardening gaps**: no file size limit before `arrayBuffer()`, trusts client MIME/ext without magic bytes, silently writes to local disk on Cloudinary failure | `src/app/api/upload/route.ts:44-100` | Enforce byte limit (e.g., 5 MB images / 25 MB videos), verify magic bytes, validate filename, fail explicitly in prod instead of local disk write |
| SEC-07 | **Medium** | **Single shared admin credential**, no session revocation store, no RBAC, no MFA, plaintext env password comparison | `src/lib/adminAuth.ts` | Add session `jti` / token version revocation, password hash option (scrypt/argon2), idle timeout, login lockout, audit log for destructive actions |
| SEC-08 | **Medium** | **In-memory rate limiter** ineffective on serverless/multi-instance; 52/62 API routes lack `checkRateLimit` (including `POST /api/reviews`) | `src/lib/rateLimiter.ts`, API audit | Add rate limiting on `POST /api/reviews`, `chat/sync`, uploads, and admin mutations; plan shared store (MongoDB TTL or Redis/Upstash) if multi-instance |
| SEC-09 | **Medium** | **Conflicting & incomplete security headers**: `next.config.ts` sets `X-Frame-Options: SAMEORIGIN` vs `netlify.toml` `DENY`; CSP allows `'unsafe-inline' 'unsafe-eval'`; missing `Strict-Transport-Security` (HSTS) and `Permissions-Policy` in `next.config.ts` | `next.config.ts:88-115`, `netlify.toml:14-20` | Align headers across configs, add HSTS & Permissions-Policy, tighten CSP carefully without breaking analytics/Cloudinary |
| SEC-10 | **Medium** | **Unescaped regex search (ReDoS risk)** & raw `error.message` leaks across multiple `[id]` routes & `GET /api/orders` | `src/app/api/orders/route.ts:31-38`, `orders/[id]/route.ts`, `products/[id]/route.ts` | Escape all regex inputs, validate `ObjectId.isValid(id)` on all 9 missing `[id]` routes, return generic safe error messages |
| SEC-11 | **Medium** | **Cron secret accepted via URL query string** (`?secret=...`) leaks secrets into logs/proxies | `src/app/api/cron/daily-master/route.ts:41` | Accept `Authorization: Bearer <secret>` header only; deprecate query param |
| SEC-12 | **Medium** | **Deploy workflow risks**: `deploy-alwaysdata.yml` exposes SSH host/username, uses `continue-on-error: true` and `exit 0` | `.github/workflows/deploy-alwaysdata.yml` | Move host/user to secrets, remove masked failures, align branch & add host key checking |
| SEC-13 | **Low** | **Stale/incomplete `.env.example`** missing `ADMIN_*`, `CRON_SECRET`, `DISABLE_CRON_JOBS`, and containing a real-looking Atlas cluster hostname | `.env.example:1-18` | Replace with sanitized placeholder host and document every required/optional env var by name |
| SEC-14 | **Low** | **Public `POST /api/reviews` abuse**: no rate limit, no purchase verification, auto-approved, unbounded URL images | `src/app/api/reviews/route.ts` | Fixed across Phase 1 (verified orders + moderation) & Phase 2 (rate limit + URL validation) |

## 2. Phase 1A & Phase 2 Remediations Verified (2026-12-24)

- **SEC-01 (RESOLVED — Phase 1A):** Upgraded `mongoose` `9.7.2` → **`9.13.6`** and `mongodb` `7.2.0` → **`7.9.1`**; enabled `sanitizeFilter: true` & `sanitizeProjection: true` in `src/lib/mongodb.ts`.
- **SEC-03 (RESOLVED — Phase 1A):** Hardened `src/app/api/auth/linkedin/route.ts` and `callback/route.ts` with admin auth check, CSPRNG `HttpOnly` OAuth `state` cookie + `timingSafeEqual`, HTML escaping (`escapeHtml`), timeout signals, removed hardcoded personal URN fallback.
- **SEC-04 (RESOLVED — Phase 1A & Phase 2):** Strict field allow-lists + `stripUnsafeKeys()` across `PUT /api/products/[id]`, `PUT /api/categories/[id]`, `PUT /api/admin/blogs/[id]`, `PUT /api/admin/campaign-offers/[id]`, `PUT /api/contacts/[id]`, `PUT /api/promotions/[id]`, and `PUT /api/whatsapp-bot/rules/[id]`.
- **SEC-05 (RESOLVED — Phase 2):** Upgraded `next` **`16.3.0-preview.5` → `16.5.3`**, `eslint-config-next` → **`16.5.3`**, `sharp` → **`0.35.6`**, `mammoth` → **`1.13.1`**, `posthog-js` → **`1.467.13`**, `recharts` → **`3.11.3`**; removed unused `critters`; added semver-compatible `overrides` (`@xmldom/xmldom ^0.8.15`, `baseline-browser-mapping ^2.11.46`, `es-toolkit ^1.54.0`, `fflate ^0.4.9`). Re-ran `npm audit --omit=dev`: **`0` critical, `0` high, `0` moderate, `0` low (`0` total, exit `0`)** — down from `19` vulnerabilities in Phase 0.
- **SEC-06 (RESOLVED — Phase 1A & Phase 2):** Upload byte limits, SVG block, binary magic-byte validation, rate limit, and no silent prod local-disk fallback in `POST /api/upload`; DOCX `.docx` extension, 10 MB byte cap, and `PK\x03\x04` ZIP magic-byte check added to `POST /api/products/parse-document`.
- **SEC-08 (PARTIAL — Phase 2):** Added `checkRateLimit` to `GET /api/chat/sync`, `GET /api/search/suggestions`, `GET /api/locations/autocomplete`, `GET /api/locations/reverse` (plus existing checkout, reviews, upload, auth). Multi-instance shared rate-limit store (Redis/Mongo TTL) remains queued for Phase 8/9 scaling.
- **SEC-09 (RESOLVED — Phase 2):** Unified `X-Frame-Options: DENY`, `Permissions-Policy`, and `Strict-Transport-Security` (prod) across `next.config.ts` and `netlify.toml`.
- **SEC-10 (RESOLVED — Phase 1A & Phase 2):** `ObjectId.isValid` checks, escaped `$regex`, and safe generic error responses across all 10 `[id]` API routes and public search/location endpoints.
- **SEC-11 (RESOLVED — Phase 2):** Created `src/lib/cronAuth.ts` enforcing `DISABLE_CRON_JOBS`, constant-time `timingSafeEqual`, fail-closed behavior, and **header-only** `Authorization: Bearer <CRON_SECRET>` across ALL 6 cron routes. Removed remaining hardcoded `pakodrive_secret_2026` backdoor in `src/app/api/cron/auto-instagram-reel/route.ts`.
- **SEC-12 (RESOLVED — Phase 2):** Hardened `.github/workflows/deploy-alwaysdata.yml` (manual dispatch only, secrets for SSH host/user/password, removed `continue-on-error: true` and `exit 0` error masking).
- **SEC-13 (RESOLVED — Phase 2):** Sanitized `.env.example` (removed real-looking cluster hostname; documented all env vars by name only) and added `src/config/env.ts` (`auditServerEnv()` never returns secret values).

## 3. Safe Credential Rotation Checklist (Decision 4 — PENDING OWNER VERIFICATION)

> Do **not** commit secret values. Do **not** mark any item rotated without owner confirmation.

- [ ] **MongoDB Atlas (`MONGODB_URI`):** Create new least-privilege `readWrite` DB user → update web host & independent WhatsApp bot → confirm 0 connections from old user → disable/delete old user.
- [ ] **Admin Credentials (`ADMIN_USERNAME`, `ADMIN_PASSWORD`):** Set strong unique password in hosting env vars (absent in local `.env`).
- [ ] **Admin Session Secret (`ADMIN_SESSION_SECRET`):** Generate fresh 32+ byte random hex (`openssl rand -hex 32`) — rotating invalidates all active 7-day admin sessions.
- [ ] **Cron Secret (`CRON_SECRET`):** Generate fresh random token and update hosting env + GitHub Actions secrets simultaneously.
- [ ] **Courier API Keys (`POSTEX_API_TOKEN`, `TRAX_API_KEY`):** Rotate/verify scoped tokens once live booking is enabled.
- [ ] **AI & Marketing Keys (`GEMINI_API_KEY`, `GROQ_API_KEY`, `HUGGINGFACE_API_KEY`, `CLOUDINARY_API_SECRET`, `RESEND_API_KEY`, `LINKEDIN_CLIENT_SECRET`, `INSTAGRAM_ACCESS_TOKEN`, `TWITTER_*`, `BUFFER_ACCESS_TOKEN`):** Rotate any credentials previously stored in shared or unprotected environments; restrict provider scopes/spend caps.

## 4. Verification Requirements (Phase 2 Remaining)
- Unauthenticated requests to every protected API return `401`.
- Malformed IDs return `400` (not `500` stack/CastError).
- LinkedIn callback rejects missing/invalid `state` and escapes error strings.
- `PUT /api/products/[id]` ignores disallowed fields (`rating`, `reviewsCount`, `__proto__`).
- `npm audit --omit=dev` shows **`0` vulnerabilities (`0` critical, `0` high, `0` moderate, `0` low)** — **VERIFIED Phase 2**.
- Zero secrets committed to git or printed in logs.
