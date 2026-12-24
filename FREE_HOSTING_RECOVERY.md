# PakODrive recovery and free hosting

Use the Appwrite organization usage page for monthly quota totals. Site logs alone exclude other projects. At 70% check top routes, bot traffic and unexpected builds. At 85% postpone releases and campaigns, keep heavy jobs disabled and inspect bandwidth per page. Never cache admin, checkout, chat or customer records publicly.

## Recovery
- DNS issue only — check the active deployment at https://pak-o-drive.appwrite.network/ and compare with apex and www. Keep GI Karobar, email and nameservers unchanged.
- Bad release — select the last verified deployment in Appwrite. Baseline git revision 5319f18. Check homepage, product, cart, HTTPS and unauthenticated orders rejection before resuming traffic.
- Quota or provider outage — rollback does not restore quota. A separate host is not provisioned. Restore from the verified Git branch codex/pakodrive-appwrite on a commercial-use eligible Node host with free capacity after checking current terms. Use pnpm install --frozen-lockfile, pnpm run build:small and pnpm start with the platform port. Configure server secrets from the protected store, scoped Atlas access and DISABLE_CRON_JOBS=true. Never copy bot credentials or run the worker.
- Validate on the alternate hostname with a test database first. Confirm private endpoints, products, TLS and checkout with synthetic data. Only after approval switch to production database and route apex and www via HosterPK. Preserve karobar.pakodrive.pk and MX records. Confirm certificates and avoid dual writes. Reverse only those two DNS changes if necessary.
- A code backup does not protect orders. Verify Atlas backups and a separate restore test before any destructive database operation. Never restore over live orders.
