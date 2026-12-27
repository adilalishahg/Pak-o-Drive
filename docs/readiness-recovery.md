# Release readiness: backups, restoration, rollback and isolated load tests

This runbook adds private tooling, not a paid service or a new production data destination. A green script check is not evidence of an actual production backup, successful MongoDB restore, or user capacity. Do not enable jobs until the trusted runner, funding/quotas and data access are verified.

## 1. Private database backup and isolated restore

Preferred for a live ordering system: verify the current MongoDB Atlas tier's managed snapshot/PITR availability in the actual console, policy retention, backup age and restore procedure. Do not upgrade the plan without owner approval. A logical `mongodump --db` is **not a point-in-time snapshot while writes continue**, and must not be described as transaction-consistent. If using the logical fallback, choose a confirmed quiet/maintenance window with writes paused for consistent recovery; do not silently interrupt checkout to run it. Use the smallest database-scoped **read-only backup** role and require a recent successful restore before relying on a new method.

Tool prerequisites on the owner's trusted Linux machine/VM:
- Node 22+, compatible MongoDB Database Tools (`mongodump`, `mongorestore`, including `--config`) and a matching MongoDB server executable `mongod` for restore drills; install and verify the source/target Mongo major/FCV compatibility.
- Secure, private, encrypted storage outside the public repo, Appwrite builds, and any publicly accessible folder. The runner checks owner/mode and encrypts archives with a unique AES-256-GCM IV and authentication tag. The runner **cannot verify that your disk is encrypted**; independently confirm the restore scratch volume encryption before using real data.
- Restrict access to the dedicated source URI and encryption key. Do not put them in git, CI artifacts, workflow logs, chat, URL parameters, environment variables visible to unrelated processes, or a public drive. Never reuse the app's admin/write credentials as a backup user.

Example setup (paths illustrative; run only on a trusted, explicitly approved machine):

```sh
umask 077
mkdir -p "$HOME/.private-pakodrive"/{backups,encrypted-restore,logs}
chmod 700 "$HOME/.private-pakodrive"/{backups,encrypted-restore,logs}
# Generate once, preserve encrypted offline escrow separately; NEVER overwrite a live backup key.
test ! -e "$HOME/.private-pakodrive/backup.key" &&   openssl rand -out "$HOME/.private-pakodrive/backup.key" 32
chmod 600 "$HOME/.private-pakodrive/backup.key"
# Create mongo-dump.yml in a secure editor, mode 600, with a single URI field
# pointing to the approved database-scoped read-only backup user:
# uri: "mongodb+srv://<read-only-credentials>@<verified-host>/<database>"
```

`encrypted-restore` above is a placeholder path: ensure it resides on an encrypted mounted volume; a folder name isn't encryption. Backup key and backup-directory copies should be separately protected. Do not create a second unencrypted backup or automatically upload archives anywhere.

After verifying source and destination, set the paths (not secret content) and database, and explicitly authorize the read-only backup:

```sh
export READINESS_BACKUP_CONFIRM=READ_ONLY_BACKUP_APPROVED
export READINESS_BACKUP_DB='<verified-database-name>'
export READINESS_BACKUP_DIR="$HOME/.private-pakodrive/backups"
export READINESS_MONGO_CONFIG="$HOME/.private-pakodrive/mongo-dump.yml"
export READINESS_BACKUP_KEY="$HOME/.private-pakodrive/backup.key"
node scripts/readiness-backup.mjs backup
```

Backup streams a one-database gzipped Mongo archive directly into authenticated encryption. It verifies authentication before publishing a unique 0600 file; a failed dump never replaces a completed backup. Authentication establishes integrity of the archived bytes, **not** database recoverability.

Restore drill:
```sh
export READINESS_RESTORE_CONFIRM=DISPOSABLE_ENCRYPTED_LOCAL_RESTORE_APPROVED
export READINESS_ENCRYPTED_SCRATCH='<absolute-private-encrypted-volume-directory>'
export READINESS_RESTORE_FILE='<absolute-completed-pdarchive-file>'
node scripts/readiness-backup.mjs restore-drill
# OR select the newest completed archive for the exact READINESS_BACKUP_DB:
node scripts/readiness-backup.mjs restore-latest-drill
```

The drill authenticates a private copy **before** any restore, starts and verifies its own newly spawned loopback MongoDB process, restores to a random namespace without `--drop`, checks collections and product/order/category/admin counts (no customer records in output), then terminates the process and removes its private disposable data directory. No production MongoDB URI is accepted by the restore command. A product count of zero fails; record expected source collection counts, index checks and business smoke results separately before declaring a recovery plan complete. An actual production recovery is a separate operator-approved action: never restore over live orders.

### Scheduling after the first real backup and drill pass

Do not schedule these from public GitHub Actions (no customer database backups in GitHub artifacts). On the approved trusted runner, configure a private mode-0600 env file containing the above path variables and confirmations. Use absolute Node/repository paths; no credentials embedded in the crontab. Example wrappers, made executable and owned by that runner:

```sh
#!/bin/sh
set -eu
umask 077
. /absolute/private/path/backup-env.sh
cd /absolute/private/path/verified-checkout
exec /absolute/path/to/node scripts/readiness-backup.mjs backup
```

A second wrapper can substitute `restore-latest-drill` for `backup`. Verify writable storage, disk quota, compatible binaries, encrypted restore storage, least privilege, and test-run both wrappers before scheduling. Example crontab for a trusted machine set to Pakistan time (if a consistent logical snapshot is not possible at these times, prefer the verified managed backup rather than blindly using this schedule):

```
# 02:30 daily backup, 04:00 weekly isolated drill (runner local time)
30 2 * * * /usr/bin/flock -n /absolute/private/path/readiness.lock /absolute/private/path/run-backup.sh >>/absolute/private/path/logs/backup.log 2>&1
0 4 * * 0 /usr/bin/flock -n /absolute/private/path/readiness.lock /absolute/private/path/run-restore.sh >>/absolute/private/path/logs/restore.log 2>&1
```

Require an alert/monitor for nonzero exits, no successful backup within 24 hours, no successful drill within 7 days, and low disk capacity. Establish owner-approved retention and secure independent copies; the tool deliberately does **not** automatically delete backups. Investigate stale `.partial` files from hard interruption after ensuring no job is running. Configure RPO (e.g. 24h only after a daily backup really works) and RTO only after measuring a successful drill. If no trusted persistent runner/database backup entitlement is available, mark that blocker; do not report backup automation active.

## 2. Deployment smoke gate and rollback

Read-only checks (without order placement, cookies or personal records):

```sh
READINESS_BASE_URL=https://www.pakodrive.pk \
READINESS_PRODUCT_SLUG=t10-rgb-remote-led-parking-lights-car-bike-mod \
node scripts/readiness-http.mjs health
```

The gate requires successful home/shop/product/checkout HTML, nonempty public catalog JSON, and unauthorized (401) order list. It rejects cross-origin redirects, caps response size, and times out. For a specifically approved preview, set `READINESS_BASE_URL` to its exact HTTPS origin and `READINESS_APPROVED_PREVIEW_HOST` to the exact Appwrite preview hostname; auth/preview redirects are failures requiring normal authorized preview access, not bypass. Product fixture must actually exist. Tests do not submit a production order; the checkout endpoint is a GET-only page probe.

A manual GitHub workflow **Read-only release health gate** invokes the same script against the canonical site after an operator confirms the new deployment is active. It has read-only permissions and cannot deploy or roll back. The health script by itself cannot prove which commit is active; confirm exact SHA in Appwrite.

Release sequence:
1. Record current active, verified Git SHA and Appwrite build ID, test suite output, and backup/restore status. Keep the source commit reachable in Git history (do not force-push).
2. Verify new commit builds, and run staging functional/checkout/concurrency and mobile checks using synthetic data. Verify the new preview in Appwrite, activate it only after those gates and owner authorization.
3. Verify canonical homepage/shop/product/checkout/auth gate after activation, including real phone UI. Compare new deployment SHA, status and expected behavior; check logs, error rate, storage/bandwidth.
4. On any failing gate **stop promotion and old-build deletion immediately**. Retain active and candidate artifacts. If prior verified Appwrite deployment still exists, the operator can re-activate the exact verified build after verifying data-schema compatibility. Do not roll back a schema migration or database automatically; use forward-compatible changes.
5. After newer active build is confirmed healthy, respect owner policy: remove only strictly older inactive deployment artifacts, keeping active, building and newer candidates. The known-good source Git SHA remains. If older artifacts were already deleted, rollback is no longer instant; create a corrective release/revert from the known-good Git revision on a recovery branch, build/preview/test, activate after review, then apply normal cleanup. Do not reset main or restore a database snapshot just to revert UI/code.
6. A full hosting outage or storage quota suspension may require waiting for quota refresh or a separate approved recovery host; rolling back does not create storage. Never upgrade the plan or change domain/DNS without authorization.

The owner requested old build removal after verified activation, so **unattended instant rollback cannot be promised**; the above is a safe failure gate and documented operator rollback, not an automated hosting activation. Until Appwrite deployment APIs, permissions, prior-artifact retention and schema checks are verified, automatic activation is intentionally disabled. If the owner later chooses to retain one prior artifact for fast rollback, first verify free-plan quota and obtain approval to alter cleanup policy.

## 3. 10/50/100-user staging test (synthetic only)

Prepare an isolated build of the exact candidate, with a disposable local MongoDB instance populated only with synthetic fixtures (including a published product such as `qa-product-1`). Ensure all scheduled jobs and notifications/providers are disabled, no production credentials inherited, no production DB connection, no real contact information, no live external fulfillment/payment integrations. Bind Next.js only to loopback after building. Do not reuse an active app or a tunnel to production.

```sh
READINESS_BASE_URL=http://127.0.0.1:3578 \
READINESS_PRODUCT_SLUG=qa-product-1 \
READINESS_LOAD_CONFIRM=ISOLATED_SYNTHETIC_ONLY \
node scripts/readiness-http.mjs load
```

The runner refuses public hostnames, non-loopback addresses, redirects and nonsynthetic product slugs. It generates bounded stages of 10, 50, then 100 concurrent virtual users; each makes four sequential GET page requests with a short think time (40, 200, 400 stage requests, plus four warmup checks), never submits a real order or triggers AI search. It measures HTTP status, failure rate, p50/p95/p99 and per-route p95 plus throughput. It stops before escalating if any stage exceeds 1% failures or p95 of 3 seconds. Note these are initial gates, not contractual SLOs. The same-source-IP mini-run is not a distributed multi-region benchmark and excludes third-party assets, JS execution, real mobile rendering/payments or data mutation. Test checkout concurrency/stock in the isolated transactional integration suite; for Pakistan mobile speed use an actual Pakistan mobile measurement after separately approving the test method and staging host.

Tooling tests:
```sh
node --test tests/readiness-tools.test.mjs
```

These tests use synthetic encrypted bytes, fake MongoDB tools, and a local HTTP fixture. They prove the safeguards/runner work; they **do not** verify a real MongoDB dump/restore, the candidate Next.js app under load, or production Appwrite capacity. To complete these, provision MongoDB binaries and isolated synthetic staging, record the real fixture counts and stage report.

Official tool references:
- [MongoDB mongodump](https://www.mongodb.com/docs/database-tools/mongodump/)
- [MongoDB mongorestore](https://www.mongodb.com/docs/database-tools/mongorestore/)

## Verified production prerequisites (2026-12-27)
- Atlas ecommerceStore / Cluster0 overview: FREE tier, MongoDB 8.0.40, 14.1 MB / 512 MB, backups OFF; managed backups unavailable on shared tier. Keep free plan. A trusted encrypted backup runner and dedicated read-only credential still need to be configured before scheduling.
- Order index metadata confirms idempotencyKey_1 is unique and sparse. No customer rows or production order writes are needed for these checks. Local synthetic transaction simulation passed; actual isolated replica-set startup was blocked by the execution environment. Do not use production customer orders as test fixtures.
- New checkout writes an outbox flag atomically; separate persistent WhatsApp worker sends only to explicit ADMIN_WHATSAPP_NUMBER. No legacy unsent-order backfill. Check exact worker version and connection before claiming live alerts. Unacknowledged sends require review, not retries. Admin dashboard remains source of truth.
- Appwrite free storage: keep the verified active build, remove superseded inactive artifacts only after successful health smoke. Git SHA retained for corrective releases. A failed release must not trigger cleanup.
