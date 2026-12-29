# Google Search Console Setup & Workflow — Pakodrive

**Property:** `https://www.pakodrive.pk` (recommended: **Domain property** `pakodrive.pk` so both `www` and apex traffic/redirects are monitored).

> **Important:** Google controls crawling, indexing, and ranking. Do **not** use Google's Indexing API for normal e-commerce product pages, and do **not** use deprecated sitemap ping URLs.

---

## 1. Domain Property Verification (DNS TXT)
1. Sign in to [Google Search Console](https://search.google.com/search-console).
2. Choose **Add Property → Domain** and enter `pakodrive.pk`.
3. Copy the DNS TXT record (`google-site-verification=...`).
4. Add the TXT record at your DNS provider (Cloudflare / Vercel DNS / Namecheap / GoDaddy) on the root `@` record.
5. Click **Verify** in Search Console (DNS propagation typically takes a few minutes to 24 hours).
6. *(Optional HTML meta tag fallback):* Set `NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION` in production environment variables to the exact verification token (remove any placeholder value).

## 2. Submit XML Sitemaps
In **Indexing → Sitemaps**, submit:
- `https://www.pakodrive.pk/sitemap.xml` (sitemap index linking products, categories, pages, and blog sitemaps)

## 3. URL Inspection & Manual Indexing Workflow
After publishing an important new product or substantially updating a category page:
1. Open **URL Inspection** in Search Console.
2. Paste the canonical URL (e.g., `https://www.pakodrive.pk/category/perfumes`).
3. Click **Test Live URL** to verify HTTP 200, canonical match, mobile usability, and rich results eligibility.
4. Click **Request Indexing** (use sparingly for priority new/updated URLs).

## 4. Weekly Monitoring Checklist
- **Page Indexing report:** Check "Crawled - currently not indexed", "Duplicate without user-selected canonical", "Alternate page with proper canonical tag", and "Not found (404)".
- **Performance report:** Track non-branded queries (`car perfume`, `car polish`, `wireless earbuds`, `mehran side mirror`), impressions, clicks, CTR, and average position.
- **Shopping → Product snippets & Merchant listings:** Verify zero critical errors (`aggregateRating` only when genuine reviews exist, `price`, `availability`, `hasMerchantReturnPolicy`). Shipping rates vary by city, subtotal and policy; Pakistan city-level destinations cannot be represented reliably in Google merchant-listing markup. `shippingDetails` is optional and intentionally omitted rather than advertising a false nationwide rate; check actual checkout quotes instead.
- **Core Web Vitals:** Monitor mobile LCP (≤ 2.5s), CLS (≤ 0.1), INP (≤ 200ms).
- **Manual Actions & Security Issues:** Confirm both show "No issues detected".

## 5. Optional API Integration (Admin Dashboard)
To display real Search Console metrics inside `/admin/seo`, configure server-only environment variables (never expose client-side):
- `GOOGLE_GSC_CLIENT_EMAIL`
- `GOOGLE_GSC_PRIVATE_KEY`
- `GOOGLE_GSC_SITE_URL` (e.g., `sc-domain:pakodrive.pk`)

Without these credentials, `/admin/seo` explicitly shows **Not Connected** and never displays fabricated metrics.
