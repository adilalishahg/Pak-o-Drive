/**
 * Central SEO configuration and canonical helpers for Pakodrive.
 * Never fabricates claims, ratings, GTINs, or rankings.
 */

export const CANONICAL_SITE_URL = 'https://www.pakodrive.pk';
export const BRAND_NAME = 'Pakodrive';
export const BRAND_DISPLAY_NAME = 'Pak-o-Drive';

export const DEFAULT_HOME_TITLE =
  'Pakodrive Pakistan | Car, Bike, Mobile Accessories & Everyday Gadgets';
export const DEFAULT_HOME_DESCRIPTION =
  'Shop car accessories, car perfumes, car care and mobile gadgets from Pakodrive, based in Rawalpindi. Order in Islamabad and throughout Pakistan with cash on delivery.';
export const DEFAULT_SHOP_TITLE =
  'Shop All Products Online in Pakistan';
export const DEFAULT_SHOP_DESCRIPTION =
  'Browse car accessories, perfumes, detailing supplies, LED lights, mobile accessories, earbuds, electronics and everyday gadgets with Cash on Delivery across Pakistan.';

export const ALLOWED_PRODUCT_STATUSES = ['published', 'draft', 'archived'] as const;
export type ProductStatus = (typeof ALLOWED_PRODUCT_STATUSES)[number];

/**
 * Returns the canonical production origin without trailing slash.
 */
export function resolveCanonicalBaseUrl(): string {
  const envUrl = (
    process.env.NEXT_SITE_URL ||
    process.env.NEXT_PUBLIC_SITE_URL ||
    process.env.NEXT_PUBLIC_APP_URL
  )?.replace(/\/+$/, '');

  if (envUrl && !envUrl.includes('localhost') && !envUrl.includes('127.0.0.1')) {
    return envUrl.replace('://pakodrive.pk', '://www.pakodrive.pk');
  }
  return CANONICAL_SITE_URL;
}

/**
 * Converts a relative or absolute URL into a canonical absolute HTTPS URL.
 */
export function toAbsoluteUrl(input?: string | null, baseUrl: string = resolveCanonicalBaseUrl()): string {
  if (!input || !input.trim()) return '';
  const trimmed = input.trim();
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed.replace('http://www.pakodrive.pk', 'https://www.pakodrive.pk')
      .replace('https://pakodrive.pk', 'https://www.pakodrive.pk');
  }
  return `${baseUrl}${trimmed.startsWith('/') ? '' : '/'}${trimmed}`;
}

/**
 * Validates that a canonical override URL is a safe http(s) URL.
 */
export function isValidCanonicalUrl(url?: string | null): boolean {
  if (!url || !url.trim()) return true; // empty means default self-canonical
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

/**
 * Escapes unsafe XML characters.
 */
export function escapeXml(value: string): string {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Strips Markdown symbols and excess whitespace for clean meta/feed text.
 */
export function stripMarkdownToPlainText(text?: string | null, maxLength?: number): string {
  if (!text) return '';
  const clean = text
    .replace(/!\[[^\]]*\]\([^)]+\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[`*_~#>|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (maxLength && clean.length > maxLength) {
    const cut = clean.slice(0, maxLength - 1);
    const lastSpace = cut.lastIndexOf(' ');
    return `${(lastSpace > maxLength * 0.6 ? cut.slice(0, lastSpace) : cut).trim()}…`;
  }
  return clean;
}

/**
 * Normalizes a human name or slug into a clean URL slug.
 */
export function generateSeoSlug(input: string): string {
  if (!input) return '';
  return input
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/freshner/g, 'freshener')
    .replace(/[^\w\s-]/g, '')
    .trim()
    .replace(/[\s_]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

/**
 * Maps a Pakodrive category/subcategory/title to an accurate Google Product Category.
 * Supports general e-commerce (auto, bike, mobile, electronics, home, daily use).
 */
export function mapGoogleProductCategory(
  category?: string,
  subcategory?: string,
  productName?: string
): string {
  const haystack = `${category || ''} ${subcategory || ''} ${productName || ''}`.toLowerCase();

  if (/\b(earbuds?|earphones?|headphones?|tws|airpods?|bluetooth audio|speakers?)\b/.test(haystack)) {
    return 'Electronics > Audio > Audio Components > Headphones & Headsets';
  }
  if (/\b(chargers?|cables?|usb|power banks?|adapters?|mobile mounts?|phone holders?)\b/.test(haystack)) {
    return 'Electronics > Communications > Telephony > Mobile Phone Accessories';
  }
  if (/\b(smartwatch|smartwatches|smart watch|fitness bands?)\b/.test(haystack)) {
    return 'Electronics > Electronics Accessories > Wearable Technology';
  }
  if (/\b(mobile|phones?|smartphones?)\b/.test(haystack)) {
    return 'Electronics > Communications > Telephony > Mobile Phone Accessories';
  }
  if (/\b(perfumes?|fresheners?|freshners?|fragrances?|diffusers?|scents?|sprays?)\b/.test(haystack) && /\b(car|auto|dashboard|vehicle)\b/.test(haystack)) {
    return 'Vehicles & Parts > Vehicle Parts & Accessories > Vehicle Decor > Vehicle Air Fresheners';
  }
  if (/\b(perfumes?|fresheners?|freshners?|fragrances?|diffusers?|room spray)\b/.test(haystack)) {
    return 'Home & Garden > Household Supplies > Air Fresheners';
  }
  if (/\b(wax|polish|foam cleaner|shampoo|detailing|microfiber|towels?)\b/.test(haystack) && /\b(car|auto|tyre|tire|dashboard|vehicle)\b/.test(haystack)) {
    return 'Vehicles & Parts > Vehicle Parts & Accessories > Vehicle Maintenance, Care & Decor > Vehicle Cleaning';
  }
  if (/\b(mirrors?|side mirror|door mirror)\b/.test(haystack)) {
    return 'Vehicles & Parts > Vehicle Parts & Accessories > Motor Vehicle Parts > Motor Vehicle Mirrors';
  }
  if (/\b(drls?|leds?|bulbs?|headlights?|parking lights?|fog lights?)\b/.test(haystack) && /\b(car|bike|motorcycle|auto|vehicle)\b/.test(haystack)) {
    return 'Vehicles & Parts > Vehicle Parts & Accessories > Motor Vehicle Parts > Motor Vehicle Lighting';
  }
  if (/\b(spray paint|paint)\b/.test(haystack)) {
    return 'Hardware > Paint, Ink & Finishes > Paint';
  }
  if (/\b(tape|adhesive|double sided)\b/.test(haystack)) {
    return 'Hardware > Tape';
  }
  if (/\b(bike|motorcycle|helmet|riding)\b/.test(haystack)) {
    return 'Vehicles & Parts > Vehicle Parts & Accessories > Motorcycle Parts & Accessories';
  }
  if (/\b(kitchen|blender|organizer|home|lamp|sensor light|vacuum)\b/.test(haystack)) {
    return 'Home & Garden';
  }
  if (/\b(trimmer|shaver|massager|bottle|mug|personal care)\b/.test(haystack)) {
    return 'Health & Beauty > Personal Care';
  }
  if (/\b(car|auto|vehicle|dashboard|automotive)\b/.test(haystack)) {
    return 'Vehicles & Parts > Vehicle Parts & Accessories';
  }
  return 'Electronics';
}

/**
 * Normalizes a category name or slug to a human-readable title.
 */
export function formatCategoryLabel(value?: string): string {
  if (!value) return 'Products';
  return value
    .replace(/-/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

/**
 * Cleans trailing brand suffixes so metadata title template doesn't duplicate them.
 */
export function stripBrandSuffix(title: string): string {
  return (title || '')
    .replace(/\s*[|\-—]\s*(Pak-o-Drive|Pak Drive|PakDrive|Pakodrive|PAK-O-DRIVE|PAKODRIVE)(\s*\([^)]*\))?(\s*Pakistan)?\s*$/gi, '')
    .trim();
}
