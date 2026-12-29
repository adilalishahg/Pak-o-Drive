# Free compute optimization (candidate branch, no deployment)

Baseline observed Appwrite last 24h Dec 29: 8.8K requests, 7.9K executions, 6.6 GB-hours (+55.2%). Recent 100-request sample included 26 admin RSC requests, 49 static asset requests, two AI Copilot requests (2.3s combined), categories/reviews and blog queries. The sample includes admin QA and is not a representative whole-day benchmark.

## Changes
- Disable automatic prefetch only for admin sidebar navigation; preserve normal click and keyboard navigation and storefront View All. Server auth and private no-store headers unchanged.
- Load the AI Copilot snapshot only when the drawer is opened, plus existing explicit action refreshes. No third-party API or scheduling changes.
- Cache public categories for 30 seconds within a bounded process-local cache (1 key). Catalog counts exclude draft/archive entries; no fallback to stale stored counts. Existing write invalidation tags clear the local cache, independent of filesystem cache writes.
- Cache only approved public review responses for 30 seconds (64 entries). Each request still checks current product visibility and its latest product revision before reuse; product/review mutation tags clear local cache. No HTTP shared caching of review responses. Multiple instances may operate independently; TTL bounds cache retention, but concurrent moderation before the product revision update can briefly see the older snapshot. No checkout stock, private data, orders or authorization cached.
- Admin blog list uses summary fields, stable pagination, server-computed counts for the filtered result, debounced list inputs, and on-demand full-detail editor. Featured-product picker loads only upon opening the editor. Existing full-detail endpoints and backward-compatible default list remain authorized and available. Failed article load cannot open a blank editor.
- No cron schedule, deploy, billing, Appwrite settings, inventory or customer data changes.

## Validation
Unit tests verify bounded cache coalescing, expiry, failure/in-flight invalidation and route guard structure. Existing synthetic Playwright CI adds loopback real Mongo request tests, category/review query counts for 3 repeated HTTP requests, draft and moderation handling, backward-compatible full vs summary blog payload, 20+5 pagination, existing article text loaded in editor, initial admin prefetch and deferred AI Copilot/product selector network requests. CI uses the existing disposable offline container namespace with a synthetic test-only account. Existing storefront screenshots remain required.

Actual production GB-hour savings are not measured and must not be promised. After separately approved deployment, compare same-duration usage and route counts over a full day without increasing public QA traffic. No proof of bot traffic was available. Future optimization of social queue's 15-minute idle scans is outside this approved PR.
