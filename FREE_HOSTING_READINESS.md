# Pak-o-Drive — Free & Low-Cost Commercial Hosting Readiness

> **Vercel Hobby is excluded** because Vercel's Fair Use Policy restricts Hobby plans to non-commercial personal use.

## 1. Realistic Commercial Hosting Options
| Option | Monthly Cost | Commercial OK? | Resource Limits | Fit for Pak-o-Drive |
| --- | --- | --- | --- | --- |
| **Oracle Cloud Always Free VPS (ARM)** | **\$0** (subject to capacity) | Yes | Up to 4 OCPU / 24 GB RAM | **Best \$0 option** — runs Next.js Docker `web` stage, MongoDB connection pooling, and zero serverless CPU caps. |
| **Netlify Free** | **\$0** | Check current commercial credit quota | Function execution & bandwidth caps | Viable **only** for storefront with `DISABLE_CRON_JOBS=true` and WhatsApp bot kept separate. |
| **Cloudflare Workers Free** | **\$0** | Yes | No native `sharp`/`@resvg/resvg-js`/`ffmpeg`/`mongoose` TCP | **Poor fit** without a major rewrite. |
| **Affordable Paid VPS (Hetzner / Contabo / DigitalOcean)** | **~\$5–\$10/mo** | Yes | 1–2 vCPU, 2–4 GB RAM, predictable flat cost | **Recommended** once revenue starts. |

## 2. Resource Requirements (Web Only — WhatsApp Bot Stays Separate)
- **RAM**: Minimum `1 GB` (recommended `2 GB` for smooth `next build` & runtime headroom).
- **CPU**: 1 vCPU handles optimized ISR storefront (`~9–11ms` CPU/req measured locally across 60 requests).
- **Disk**: `10 GB+` SSD for Docker image and OS.
- **Database**: MongoDB Atlas M0 free tier (`512 MB` storage, `maxPoolSize: 10` configured).
- **Media**: Keep product images on Cloudinary to avoid server-side image CPU.
- **Heavy automation**: Keep `DISABLE_CRON_JOBS=true` on the web container; run scheduled AI/social tasks separately via free GitHub Actions.

## 3. Migration Steps (Zero Downtime)
1. **Rotate credentials first** per `MONGODB_CREDENTIAL_ROTATION_CHECKLIST.md` (website + independent WhatsApp bot).
2. Copy `.env.docker.example` to `.env.docker` on the target host and populate `MONGODB_URI`, `ADMIN_USERNAME`, `ADMIN_PASSWORD`, `ADMIN_SESSION_SECRET`, `CRON_SECRET`, and `DISABLE_CRON_JOBS=true`.
3. Build default web image (WhatsApp worker excluded): `docker build -t pakodrive-web .`
4. Start web container: `docker compose up -d web`
5. Verify healthcheck passes (`http://127.0.0.1:3000/api/admin/auth` → HTTP `200`).
6. Point reverse proxy (Caddy/Nginx with free Let's Encrypt TLS) to port `3000` and test `/`, `/shop`, `/cart`, `/checkout`, and `/admin/login`.
7. Update DNS only after smoke tests pass.

## 4. Rollback Plan
1. Keep the previous host/deployment live until DNS TTL expires and smoke checks pass.
2. On any issue, revert DNS record or redeploy the previous Docker image tag (`docker tag pakodrive-web:prev pakodrive-web && docker compose up -d web`).
3. Database changes on `perf/cpu-optimization` are non-destructive and backward compatible with existing MongoDB collections.
