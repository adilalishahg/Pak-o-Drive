# Hosting Strategy — Pak-o-Drive

> **Strict rule:** Do NOT deploy to production or purchase paid hosting without explicit owner approval. Never mix Pak-o-Drive with GI Karobar quotas, credentials, or accounts. Verify current provider commercial-use terms before provisioning.

## 1. Current Verified Deployment Files in Repo

| File | Target | Notes |
| --- | --- | --- |
| `vercel.json` | Vercel | Sets `FONTCONFIG_PATH`. **Vercel Hobby is NOT suitable for commercial e-commerce** (Fair Use restricts Hobby to non-commercial use). |
| `netlify.toml` | Netlify | Node 20, `npm run build`, `@netlify/plugin-nextjs`, `DISABLE_CRON_JOBS=true`. Conflicts with `next.config.ts` on `X-Frame-Options` (`DENY` vs `SAMEORIGIN`). |
| `Dockerfile` / `docker-compose.yml` | Container / VPS | Multi-stage Node 22 (`web` default + optional `worker` profile). Clean separation of WhatsApp worker! |
| `scripts/build-small.cjs` | Appwrite Sites / low-RAM | Single-worker Webpack build (`PAK_LOW_MEMORY=1`, `--max-old-space-size=1152`, `RAYON_NUM_THREADS=1`). |
| `.github/workflows/deploy-alwaysdata.yml` | Alwaysdata (WhatsApp bot) | Runs `bot.mjs` separately from web storefront. |
| `FREE_HOSTING_RECOVERY.md` | Appwrite Sites (`pak-o-drive.appwrite.network`) | Documents baseline `5319f18` and recovery steps. |

## 2. Workload Separation Requirement

The storefront MUST run independently of heavy/persistent workloads:
- **Web Storefront + Admin APIs:** Lightweight Next.js server / ISR (`DISABLE_CRON_JOBS=true`).
- **WhatsApp Bot (`src/worker/bot.mjs`):** Persistent WebSocket daemon (`@whiskeysockets/baileys`) — requires always-on process + persistent `.whatsapp_auth` disk volume. **Never** run in serverless functions.
- **FFmpeg / Reels / PDF Carousels / AI Social Jobs:** Heavy CPU/RAM batch workloads — run via GitHub Actions (free tier for public repos / scheduled within limits) or a dedicated worker VPS, **never** inside customer storefront functions.
- **Media CDN:** Keep product images/videos on Cloudinary free/low tier (avoid local disk fallback).
- **Database:** MongoDB Atlas M0 free tier (512 MB storage; `maxPoolSize: 10`).

## 3. Three Cost-Aware Deployment Tiers (Planning Only — Verify Live Terms Before Choosing)

| Tier | Architecture | Monthly Cost Target | Tradeoffs & Verification Needed |
| --- | --- | --- | --- |
| **Option 1: Minimum-Cost Launch** | Storefront on **separate** commercial-eligible free Node/SSR tier (e.g., Appwrite Sites or separate Netlify Free — *verify current commercial TOS & credit limits*), MongoDB Atlas M0, Cloudinary Free, WhatsApp bot on existing Alwaysdata free tier, crons disabled or on GitHub Actions | **\$0 / mo** | Tight RAM/bandwidth/build caps; requires `build:small`; no guaranteed SLA; monitor usage at 70% / 85% thresholds |
| **Option 2: Recommended Affordable Production** | Single small VPS (e.g., 2 vCPU / 2–4 GB RAM running `docker compose` with `web` + optional `whatsapp-worker` + Caddy/Nginx TLS) + MongoDB Atlas M0/Flex + Cloudinary | **~\$5–\$10 / mo** *(estimate; verify provider pricing & card requirements)* | Flat predictable billing, zero serverless CPU surprises, supports Baileys + background jobs + real rate-limiting, full control |
| **Option 3: Growth Stage** | Managed Next.js host or larger VPS (4+ GB RAM) + MongoDB Atlas paid cluster with automated PITR backups + Upstash Redis (rate limiting/jobs) + official WhatsApp Business API | **Variable (scale with revenue)** | Higher reliability, automated backups, official WhatsApp compliance, horizontal scaling |

## 4. Open Hosting Facts Requiring Owner Confirmation
- Confirm live production DNS target right now (`www.pakodrive.pk` → Appwrite Sites vs. Netlify vs. Vercel vs. VPS).
- Confirm whether `pak-o-drive.appwrite.network` is currently serving production traffic and verify Appwrite free-tier commercial-use limits & RAM ceiling.
- Confirm MongoDB Atlas cluster tier and whether automated backups/snapshots are enabled.
- Confirm current Alwaysdata plan limits for `bot.mjs` and note public repo exposure of SSH metadata in `.github/workflows/deploy-alwaysdata.yml`.
