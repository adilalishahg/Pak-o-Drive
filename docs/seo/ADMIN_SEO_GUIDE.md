# Admin SEO Management Guide — Pakodrive

## 1. Product Add / Edit — Dedicated SEO Tab
Open **Admin → Products → Add Product** (or edit any product) and switch to the **SEO & Search** tab:
- **Primary Search Keyword & Related Phrases:** Define the main commercial query (e.g., `solar car perfume in Pakistan`) and supporting phrases.
- **SEO Title & Meta Description:** Live character guidance (50–65 chars for title, 130–160 chars for description) with Google SERP snippet preview.
- **URL Slug:** Auto-generated from product name; editing it automatically records the previous slug so old links redirect permanently (HTTP 308).
- **Canonical URL Override:** Leave blank for standard self-referencing canonical (`https://www.pakodrive.pk/product/[slug]`).
- **Search Visibility Toggle:** Turn off to mark a product `noindex` (removes it from sitemap and Merchant Feed without deleting the product).
- **Open Graph Title, Description & Image:** Control how links preview on WhatsApp, Facebook, and X.
- **Image Alt Text Manager:** Individual alt text for main and gallery images.
- **Auto-Generate / Regenerate with Preview:** Deterministically generates defaults using real product fields. If a field was manually edited (marked with a "Manual" badge), automatic updates will NOT overwrite it unless you preview and click **Apply Changes**.
- **Completeness Checklist:** Transparent internal checklist checking description, title, duplicates, meta description, image alt text, category, attributes/specs, canonical, GTIN/MPN/brand, slug uniqueness, price & stock consistency. *(Internal quality guide only — not a Google ranking score.)*

## 2. Category Add / Edit — SEO Controls
Open **Admin → Categories**:
- Configure category **Description**, **Primary Keyword**, **SEO Title**, **Meta Description**, **Image Alt Text**, **Search Visibility**, and **Category FAQs**.
- Automatic deterministic defaults are generated if left blank.
- Deleting or seeding uses in-app confirmation modals (no browser `alert`/`confirm`).

## 3. Centralized SEO Dashboard (`/admin/seo`)
Monitor catalog health in real time:
- Total published products, draft/archived products, complete vs. incomplete SEO count
- Duplicate SEO titles & duplicate meta descriptions
- Products missing image alt text, thin descriptions, or excluded (`noindex`)
- Categories missing descriptions
- Sitemap-eligible & Merchant Feed-eligible counts + quick links to `/sitemap.xml` and `/feeds/google-shopping.xml`
- Product Feed diagnostics (missing brand/image/category, zero price)
- Live Google Search Console metrics *(ONLY shown if authorized GSC API credentials are configured on server; otherwise displays honest "Not Connected" instructions)*

### Bulk Actions (Preview → Confirm → Safe Execute)
- **Generate Missing SEO** (fills empty fields only; never touches manual edits)
- **Regenerate Automatic Metadata** (skips manually locked fields)
- **Generate Missing Image Alt Text**
- **Validate Catalog SEO**
- **Export SEO Audit CSV**
- **Review Duplicate Titles / Descriptions**
