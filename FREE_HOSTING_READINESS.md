# Pak-o-Drive — Free & Low-Cost Commercial Hosting Readiness

> **Vercel Hobby is excluded** because Vercel's Fair Use Policy restricts Hobby plans to non-commercial personal use.
> **Oracle Cloud Always Free** requires a debit/credit card for identity verification, so it is excluded for card-free launch.
> **GI Karobar isolation:** Always deploy Pak-o-Drive on its **own separate Netlify Free account** so it NEVER shares bandwidth, build minutes, or function quotas with GI Karobar.

## 1. Realistic Commercial Hosting Options

| Option | Monthly Cost | Card Required? | Commercial OK? | Resource Limits | Fit for Pak-o-Drive |
| --- | --- | --- | --- | --- | --- |
| **Netlify Free (Separate Account)** | **\$0** | **No** | **Yes** | 100 GB bandwidth / 300 build min / 125k function invocations | **Best immediate no-card launch** — deploy with `DISABLE_CRON_JOBS=true` and WhatsApp bot kept separate. |
| **Render Free Web Service** | **\$0** | **No** | Static only (free SSR sleeps after 15m) | Spins down after 15 min idle (30–50s cold start) | Poor UX for live e-commerce SSR. |
| **Koyeb Free** | **\$0** | **Yes** | Yes | Custom domains locked on free tier | Excluded (requires card). |
| **Oracle Cloud Always Free VPS** | **\$0** | **Yes** (verification) | Yes | Up to 4 OCPU / 24 GB RAM | Great later if you get a card. |
| **Affordable Paid VPS (Hetzner / Contabo)** | **~\$5–\$10/mo** | Yes | Yes | 1–2 vCPU, 2–4 GB RAM, flat billing | **Best long-term** once revenue starts. |

## 2. Resource Requirements (Web Only — WhatsApp Bot Stays Separate)
- **RAM**: Minimum `1 GB` (recommended `2 GB` for smooth `next build` & runtime headroom).
- **Database**: MongoDB Atlas M0 free tier (`512 MB` storage, `maxPoolSize: 10` configured).
- **Media**: Keep product images on Cloudinary to avoid server-side image CPU.
- **Heavy automation**: Keep `DISABLE_CRON_JOBS=true` on the web host; run scheduled AI/social tasks separately via free GitHub Actions.
- **WhatsApp Bot**: Already hosted independently — **do not** run it inside Netlify.

## 3. Card-Free Live Launch Steps on Netlify (Separate Account)
1. **Rotate credentials first** per `MONGODB_CREDENTIAL_ROTATION_CHECKLIST.md` (website + independent WhatsApp bot).
2. Create a **new separate Netlify account** (no credit card required) using a dedicated email so **GI Karobar's quota is 100% isolated**.
3. Push the verified `perf/cpu-optimization` branch (after final review) to GitHub.
4. On Netlify: **Add new site → Import from Git** → select the Pak-o-Drive repository. `netlify.toml` auto-configures build command, `@netlify/plugin-nextjs`, `DISABLE_CRON_JOBS=true`, and security headers.
5. Set these **Environment Variables** in Netlify (**never commit to Git**):
   - `MONGODB_URI` (rotated Atlas URI)
   - `ADMIN_USERNAME`
   - `ADMIN_PASSWORD` (strong unique password)
   - `ADMIN_SESSION_SECRET` (32+ random chars)
   - `CRON_SECRET` (32+ random chars)
   - `DISABLE_CRON_JOBS=true`
   - Plus existing Cloudinary / Resend / AI keys as needed.
6. Deploy and verify smoke checks: `/`, `/shop`, `/cart`, `/checkout`, `/admin/login`, and confirm unauthenticated `/api/orders` returns `401`.
7. Point `pakodrive.pk` DNS to the new Netlify site only after all smoke checks pass.

## 4. Rollback Plan
1. Keep the previous deployment live until DNS TTL expires and smoke checks pass.
2. On Netlify, use **Deploys → Publish previous deploy** for instant 1-click rollback.
3. Database changes on `perf/cpu-optimization` are non-destructive and backward compatible with existing MongoDB collections.
