# Zero-Downtime MongoDB Credential Rotation Checklist

> Do **not** commit real URIs, usernames, or passwords. Because the old URI existed in `src/worker/bot.mjs` history, **rotate credentials before public launch**.

1. **Create a new database user in MongoDB Atlas** with a strong random password and least-privilege `readWrite` role on the target database (do **not** delete the old user yet).
2. **Update the website hosting environment variable** (`MONGODB_URI`) with the new user's URI and redeploy/restart the web app. Verify `/api/products` and `/api/categories` return HTTP `200`.
3. **Update the independently hosted WhatsApp bot's environment variable** (`MONGODB_URI`) with the same new user's URI and restart the bot daemon. Confirm bot connects without touching its live `.whatsapp_auth` session files.
4. **Verify zero active connections** from the old database user in MongoDB Atlas metrics/logs.
5. **Disable or delete the old database user** in MongoDB Atlas.
6. **Confirm** `src/worker/bot.mjs` fails closed without `MONGODB_URI` (already enforced locally on `perf/cpu-optimization`).
7. **Also rotate** `ADMIN_PASSWORD`, `ADMIN_SESSION_SECRET`, and `CRON_SECRET` in the website host.
