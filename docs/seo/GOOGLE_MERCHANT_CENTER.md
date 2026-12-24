# Google Merchant Center & Product Feed Guide — Pakodrive

**Live Feed Endpoint:** `https://www.pakodrive.pk/feeds/google-shopping.xml`  
**Legacy Alias:** `https://www.pakodrive.pk/api/feeds/google-merchant.xml` (serves the exact same unified builder)

---

## 1. Feed Specification & Attributes Included
- Format: RSS 2.0 XML with Google Base namespace (`xmlns:g="http://base.google.com/ns/1.0"`)
- `g:id` (stable product/variant ID, max 50 chars)
- `g:title` (clean product name, variant appended if applicable)
- `g:description` (cleaned plain text, no Markdown)
- `g:link` (canonical slug URL: `https://www.pakodrive.pk/product/[slug]`)
- `g:image_link` (absolute primary image URL)
- `g:additional_image_link` (all additional gallery images)
- `g:availability` (`in_stock` / `out_of_stock`)
- `g:price` & `g:sale_price` (`PKR`, properly formatted: when `originalPrice > price`, `g:price` is `originalPrice` and `g:sale_price` is `price`)
- `g:brand` (only genuine product brand if known — never falsely claims `Pakodrive` for third-party brands like Flamingo/3M/7CF)
- `g:gtin` & `g:mpn` (emitted ONLY when genuinely present in database; never fabricated)
- `g:identifier_exists` (`false` when neither genuine GTIN nor MPN is available)
- `g:condition` (`new`)
- `g:product_type` (category hierarchy string)
- `g:google_product_category` (dynamically mapped from product category — NOT hardcoded to Vehicles & Parts)
- `g:shipping` (derived from active `CommercePolicy` shipping zone rates for Pakistan — `PK`, `PKR`)
- `g:item_group_id` (included for product variants)

## 2. Eligibility Exclusions
The feed automatically excludes:
- Draft and archived products (`status !== 'published'`)
- Products marked `seoNoIndex: true`
- Products with invalid/zero price or missing image URL

## 3. Pakistan Eligibility & Regional Notes
Before running campaigns or expecting free listings in Pakistan:
1. Verify current **Google Merchant Center target country eligibility** in [Google Merchant Center Help — Supported countries](https://support.google.com/merchants/answer/160637). Feature availability in Pakistan varies between **Free Listings**, **Shopping Ads**, **Checkout features**, and **Local Inventory Ads**.
2. Currency must match the landing page exactly (**PKR**).
3. Shipping costs, delivery times, and return policy in the feed and structured data must match the visible `/shipping-policy` and `/return-policy` pages and actual checkout totals.
4. Primary product images should be clean product photos without heavy promotional text overlays ("SALE!", "FREE DELIVERY", watermarks) to avoid disapprovals.
5. Set up a **Scheduled Fetch** inside Merchant Center pointing to `https://www.pakodrive.pk/feeds/google-shopping.xml` (daily refresh).
