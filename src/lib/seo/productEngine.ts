/**
 * Deterministic, template-based Product SEO Engine for Pakodrive.
 * Works completely without paid AI APIs and never fabricates specs, ratings,
 * reviews, guarantees, or delivery promises.
 */

import {
  formatCategoryLabel,
  generateSeoSlug,
  isValidCanonicalUrl,
  stripBrandSuffix,
  stripMarkdownToPlainText,
} from './config';

export interface ProductSeoInput {
  _id?: string;
  name: string;
  slug?: string;
  brand?: string;
  category?: string;
  subcategory?: string;
  description?: string;
  price?: number;
  originalPrice?: number;
  stock?: number;
  image?: string;
  images?: string[];
  imageAlts?: string[];
  sku?: string;
  gtin?: string;
  mpn?: string;
  specifications?: Record<string, string>;
  seoTitle?: string;
  seoDescription?: string;
  primaryKeyword?: string;
  relatedKeywords?: string[];
  canonicalUrl?: string;
  seoNoIndex?: boolean;
  status?: string;
  seoManualOverrides?: string[];
}

export interface GeneratedProductSeo {
  slug: string;
  primaryKeyword: string;
  relatedKeywords: string[];
  seoTitle: string;
  seoDescription: string;
  ogTitle: string;
  ogDescription: string;
  imageAlts: string[];
}

export interface SeoCheckItem {
  key: string;
  label: string;
  status: 'pass' | 'warn' | 'fail';
  message: string;
}

export interface ProductSeoAudit {
  completedCount: number;
  totalChecks: number;
  percentage: number;
  checks: SeoCheckItem[];
  isSitemapEligible: boolean;
  isFeedEligible: boolean;
}

function getBrandValue(input: ProductSeoInput): string {
  const direct = (input.brand || '').trim();
  if (direct) return direct;
  const specs = input.specifications || {};
  const specBrand = specs.Brand || specs.brand || '';
  return String(specBrand).trim();
}

function truncateSmart(str: string, maxLen: number): string {
  const clean = str.trim();
  if (clean.length <= maxLen) return clean;
  const cut = clean.slice(0, maxLen);
  const lastSpace = cut.lastIndexOf(' ');
  let result = (lastSpace > maxLen * 0.55 ? cut.slice(0, lastSpace) : cut).trim();
  // Avoid leaving dangling punctuation or unclosed parenthesis
  result = result.replace(/[\s,&+\-:/(\[]+$/, '').trim();
  if (result.includes('(') && !result.includes(')')) {
    result = result.replace(/\s*\([^)]*$/, '').trim();
  }
  return result || clean.slice(0, maxLen).trim();
}

function brandOverlapsName(brand: string, name: string): boolean {
  if (!brand) return true;
  const lowerName = name.toLowerCase();
  const brandWords = brand.toLowerCase().split(/\s+/).filter((w) => w.length >= 2);
  return brandWords.some((w) => lowerName.includes(w));
}

/**
 * Generates descriptive, non-stuffed alt text for each product image.
 */
export function generateImageAlts(
  productName: string,
  imageCount: number,
  category?: string,
  brand?: string
): string[] {
  const cleanName = (productName || 'Product').replace(/\s+/g, ' ').trim();
  const catLabel = category ? formatCategoryLabel(category).toLowerCase() : '';
  const prefix = brand && !cleanName.toLowerCase().includes(brand.toLowerCase())
    ? `${brand} ${cleanName}`
    : cleanName;

  const total = Math.max(1, imageCount);
  const alts: string[] = [];
  for (let i = 0; i < total; i++) {
    if (i === 0) {
      alts.push(catLabel ? `${prefix} (${catLabel})` : prefix);
    } else if (i === 1) {
      alts.push(`${prefix} — detail view`);
    } else if (i === 2) {
      alts.push(`${prefix} — angle view`);
    } else {
      alts.push(`${prefix} — image ${i + 1}`);
    }
  }
  return alts;
}

/**
 * Derives a natural primary search phrase and related phrases using ONLY real product info.
 */
export function generateKeywordSuggestions(input: ProductSeoInput): {
  primaryKeyword: string;
  relatedKeywords: string[];
} {
  const cleanName = (input.name || '').replace(/freshner/gi, 'freshener').trim();
  const cleanCat = formatCategoryLabel(input.subcategory || input.category || '');
  const brand = getBrandValue(input);
  const lower = `${cleanName} ${cleanCat}`.toLowerCase();

  const primaryKeyword = cleanName ? `${cleanName} in Pakistan` : `${cleanCat} in Pakistan`;
  const related = new Set<string>();

  if (cleanName) {
    related.add(cleanName.toLowerCase());
    related.add(`${cleanName.toLowerCase()} price in Pakistan`);
  }
  if (brand && cleanCat) {
    related.add(`${brand} ${cleanCat.toLowerCase()}`);
  }
  if (cleanCat && cleanCat !== 'Products') {
    related.add(`${cleanCat.toLowerCase()} Pakistan`);
    related.add(`${cleanCat.toLowerCase()} price in Pakistan`);
  }

  // Domain-accurate natural synonyms (general e-commerce friendly)
  if (lower.includes('perfume') || lower.includes('freshener') || lower.includes('diffuser')) {
    related.add('car perfume');
    related.add('car air freshener');
    related.add('car fragrance');
    if (lower.includes('solar')) related.add('solar car perfume');
    if (lower.includes('dashboard')) related.add('dashboard perfume');
    if (lower.includes('room')) related.add('room and car spray');
  }
  if (lower.includes('polish') || lower.includes('wax')) {
    related.add('car polish');
    related.add('car wax');
    if (lower.includes('dashboard')) related.add('dashboard polish');
    if (lower.includes('tyre') || lower.includes('leather')) related.add('tyre and leather polish');
  }
  if (lower.includes('foam cleaner')) {
    related.add('car interior cleaner');
    related.add('multi foam cleaner');
  }
  if (lower.includes('microfiber') || lower.includes('towel')) {
    related.add('microfiber car cleaning towel');
    related.add('car drying towel');
  }
  if (lower.includes('drl') || lower.includes('daytime running')) {
    related.add('car DRL lights');
    related.add('car LED lights');
  }
  if (lower.includes('parking light') || lower.includes('rgb')) {
    related.add('RGB car lights');
    related.add('car parking lights');
  }
  if (lower.includes('mirror')) {
    related.add('car side mirror Pakistan');
    if (lower.includes('mehran')) {
      related.add('Suzuki Mehran side mirror');
      related.add('Mehran side mirror price');
    }
  }
  if (lower.includes('earbud') || lower.includes('tws')) {
    related.add('wireless earbuds');
    related.add('Bluetooth earbuds');
    related.add('earbuds price in Pakistan');
  }
  if (lower.includes('charger') || lower.includes('cable')) {
    related.add('mobile chargers');
    related.add('USB cables');
  }
  if (lower.includes('bike') || lower.includes('motorcycle')) {
    related.add('bike accessories Pakistan');
    related.add('motorcycle accessories');
  }
  if (lower.includes('tape')) {
    related.add('double sided foam tape');
    related.add('mounting tape Pakistan');
  }
  if (lower.includes('spray paint')) {
    related.add('multi purpose spray paint');
    related.add('gloss spray paint Pakistan');
  }

  return {
    primaryKeyword,
    relatedKeywords: Array.from(related).slice(0, 12),
  };
}

/**
 * Generates clean, accurate, deterministic SEO metadata for any product.
 * Titles exclude duplicate brand suffix because RootLayout applies `| Pakodrive`.
 */
export function generateDeterministicProductSeo(input: ProductSeoInput): GeneratedProductSeo {
  const cleanName = (input.name || 'Product').replace(/\s+/g, ' ').trim();
  const displayName = cleanName.replace(/freshner/gi, 'Freshener');
  const brand = getBrandValue(input);
  const categoryLabel = formatCategoryLabel(input.subcategory || input.category || '');
  const slug = generateSeoSlug(cleanName);
  const { primaryKeyword, relatedKeywords } = generateKeywordSuggestions(input);

  // Title target: ~40-58 chars before layout template (" | Pakodrive" adds 12 chars)
  let baseTitle = displayName;
  if (brand && !brandOverlapsName(brand, displayName) && baseTitle.length + brand.length + 1 <= 46) {
    baseTitle = `${brand} ${displayName}`;
  }
  if (baseTitle.length > 56) {
    // Prefer dropping parenthetical suffixes cleanly when overly long
    const withoutParens = baseTitle.replace(/\s*\([^)]*\)/g, '').replace(/\s+/g, ' ').trim();
    baseTitle = withoutParens.length >= 20 && withoutParens.length <= 56
      ? withoutParens
      : truncateSmart(withoutParens.length >= 20 ? withoutParens : baseTitle, 56);
  }
  if (baseTitle.length <= 39 && !baseTitle.toLowerCase().includes('pakistan')) {
    baseTitle = `${baseTitle} Price in Pakistan`;
  }

  // Description target: ~130-158 chars using ONLY verified product facts
  const plainDesc = stripMarkdownToPlainText(input.description, 90);
  const priceText = typeof input.price === 'number' && input.price > 0
    ? `PKR ${input.price.toLocaleString()}`
    : '';
  const availabilityText = input.stock === 0 ? 'Check availability' : 'Cash on Delivery available';

  let seoDescription = '';
  if (categoryLabel && categoryLabel !== 'Products') {
    seoDescription = `Shop ${displayName}${priceText ? ` (${priceText})` : ''} in ${categoryLabel} at Pakodrive. ${availabilityText} in Pakistan.`;
  } else {
    seoDescription = `Shop ${displayName}${priceText ? ` (${priceText})` : ''} at Pakodrive. ${availabilityText} in Pakistan.`;
  }
  if (seoDescription.length < 115 && plainDesc) {
    seoDescription = `${seoDescription} ${plainDesc}`;
  }
  seoDescription = truncateSmart(seoDescription, 158);
  if (!/[.!?]$/.test(seoDescription)) seoDescription += '.';

  const allImagesCount = (input.image ? 1 : 0) + (Array.isArray(input.images) ? input.images.length : 0);
  const imageAlts = generateImageAlts(displayName, allImagesCount, input.subcategory || input.category, brand);

  return {
    slug,
    primaryKeyword,
    relatedKeywords,
    seoTitle: stripBrandSuffix(baseTitle),
    seoDescription,
    ogTitle: stripBrandSuffix(baseTitle),
    ogDescription: seoDescription,
    imageAlts,
  };
}

/**
 * Merges auto-generated SEO values while respecting manually overridden fields.
 */
export function mergeSeoRespectingManualOverrides(
  existing: ProductSeoInput,
  generated: GeneratedProductSeo,
  forceOverwrite: boolean = false
): Partial<GeneratedProductSeo> {
  const locked = new Set(forceOverwrite ? [] : existing.seoManualOverrides || []);
  const updates: Partial<GeneratedProductSeo> = {};

  if (!locked.has('slug') && !existing.slug) updates.slug = generated.slug;
  if (!locked.has('primaryKeyword') && (!existing.primaryKeyword || forceOverwrite)) {
    updates.primaryKeyword = generated.primaryKeyword;
  }
  if (!locked.has('relatedKeywords') && (!(existing.relatedKeywords?.length) || forceOverwrite)) {
    updates.relatedKeywords = generated.relatedKeywords;
  }
  if (!locked.has('seoTitle') && (!existing.seoTitle || existing.seoTitle.trim().length < 10 || forceOverwrite)) {
    updates.seoTitle = generated.seoTitle;
  }
  if (!locked.has('seoDescription') && (!existing.seoDescription || existing.seoDescription.trim().length < 30 || forceOverwrite)) {
    updates.seoDescription = generated.seoDescription;
  }
  if (!locked.has('ogTitle') && forceOverwrite) updates.ogTitle = generated.ogTitle;
  if (!locked.has('ogDescription') && forceOverwrite) updates.ogDescription = generated.ogDescription;
  if (!locked.has('imageAlts')) {
    const existingAlts = existing.imageAlts || [];
    const totalImages = (existing.image ? 1 : 0) + (existing.images?.length || 0);
    if (existingAlts.length < totalImages || existingAlts.some((a) => !a?.trim()) || forceOverwrite) {
      updates.imageAlts = generated.imageAlts.map((autoAlt, idx) =>
        !forceOverwrite && existingAlts[idx]?.trim() ? existingAlts[idx].trim() : autoAlt
      );
    }
  }

  return updates;
}

/**
 * Evaluates product SEO completeness using transparent internal rules.
 * NOT an official Google score or ranking prediction.
 */
export function evaluateProductSeoCompleteness(
  product: ProductSeoInput,
  context?: { duplicateTitles?: Set<string>; duplicateSlugs?: Set<string>; validCategorySlugs?: Set<string> }
): ProductSeoAudit {
  const title = stripBrandSuffix(product.seoTitle || '');
  const desc = (product.seoDescription || '').trim();
  const body = stripMarkdownToPlainText(product.description);
  const totalImages = (product.image ? 1 : 0) + (Array.isArray(product.images) ? product.images.length : 0);
  const filledAlts = (product.imageAlts || []).filter((a) => a && a.trim().length >= 5).length;
  const specCount = Object.keys(product.specifications || {}).filter((k) => product.specifications?.[k]?.trim()).length;
  const brand = getBrandValue(product);
  const slug = (product.slug || '').trim();
  const priceOk = typeof product.price === 'number' && product.price > 0;
  const origOk = !product.originalPrice || product.originalPrice >= (product.price || 0);
  const status = product.status || 'published';
  const catValid = product.category
    ? (!context?.validCategorySlugs || context.validCategorySlugs.has(product.category) || context.validCategorySlugs.has(product.category.toLowerCase()))
    : false;
  const hasDuplicateTitle = Boolean(title && context?.duplicateTitles?.has(title.toLowerCase()));
  const hasDuplicateSlug = Boolean(slug && context?.duplicateSlugs?.has(slug.toLowerCase()));
  const canonicalValid = isValidCanonicalUrl(product.canonicalUrl);

  const checks: SeoCheckItem[] = [
    {
      key: 'description',
      label: 'Detailed product description',
      status: body.length >= 250 ? 'pass' : body.length >= 120 ? 'warn' : 'fail',
      message: body.length >= 250 ? `${body.length} characters` : `Only ${body.length} characters (aim for 250+ useful words/details)`,
    },
    {
      key: 'seoTitle',
      label: 'Unique SEO title',
      status: !title ? 'fail' : hasDuplicateTitle ? 'fail' : title.length >= 25 && title.length <= 68 && !title.endsWith('...') ? 'pass' : 'warn',
      message: !title
        ? 'Missing SEO title'
        : hasDuplicateTitle
          ? 'Duplicate SEO title detected'
          : title.endsWith('...')
            ? 'SEO title appears truncated with ellipsis'
            : `${title.length} characters (recommended guidance: 40–60 before "| Pakodrive")`,
    },
    {
      key: 'seoDescription',
      label: 'Meta description',
      status: !desc ? 'fail' : desc.length >= 100 && desc.length <= 165 ? 'pass' : 'warn',
      message: !desc ? 'Missing meta description' : `${desc.length} characters (recommended guidance: 120–160)`,
    },
    {
      key: 'slug',
      label: 'Unique URL slug',
      status: !slug || hasDuplicateSlug ? 'fail' : /^[a-z0-9-]+$/.test(slug) ? 'pass' : 'warn',
      message: !slug ? 'Missing slug' : hasDuplicateSlug ? 'Duplicate slug detected' : slug,
    },
    {
      key: 'imageAlts',
      label: 'Image alt text coverage',
      status: totalImages === 0 ? 'fail' : filledAlts >= totalImages ? 'pass' : filledAlts > 0 ? 'warn' : 'fail',
      message: totalImages === 0 ? 'No product images' : `${filledAlts}/${totalImages} images have alt text`,
    },
    {
      key: 'category',
      label: 'Valid primary category',
      status: catValid ? 'pass' : product.category ? 'warn' : 'fail',
      message: catValid ? product.category! : product.category ? `"${product.category}" does not match an existing category slug` : 'Missing category',
    },
    {
      key: 'attributes',
      label: 'Product specifications & attributes',
      status: specCount >= 2 ? 'pass' : specCount === 1 ? 'warn' : 'fail',
      message: specCount > 0 ? `${specCount} specification(s) listed` : 'No specifications added',
    },
    {
      key: 'structuredData',
      label: 'Merchant & structured data identifiers',
      status: brand && (product.sku || product.gtin || product.mpn) ? 'pass' : brand || product.sku ? 'warn' : 'fail',
      message: [
        brand ? `Brand: ${brand}` : 'Brand missing',
        product.gtin ? 'GTIN set' : product.mpn ? 'MPN set' : 'No GTIN/MPN (optional; do not fabricate)',
      ].join(' · '),
    },
    {
      key: 'canonical',
      label: 'Canonical URL validity',
      status: canonicalValid ? 'pass' : 'fail',
      message: canonicalValid ? (product.canonicalUrl || 'Default self-canonical') : 'Invalid canonical URL format',
    },
    {
      key: 'pricingStock',
      label: 'Price & stock consistency',
      status: priceOk && origOk && (product.stock ?? 0) >= 0 ? 'pass' : 'fail',
      message: !priceOk ? 'Price must be > 0' : !origOk ? 'Original price is lower than sale price' : `PKR ${product.price?.toLocaleString()} · Stock: ${product.stock ?? 0}`,
    },
  ];

  const completedCount = checks.filter((c) => c.status === 'pass').length;
  const isSitemapEligible = status === 'published' && !product.seoNoIndex && Boolean(slug);
  const isFeedEligible = isSitemapEligible && priceOk && Boolean(product.image);

  return {
    completedCount,
    totalChecks: checks.length,
    percentage: Math.round((completedCount / checks.length) * 100),
    checks,
    isSitemapEligible,
    isFeedEligible,
  };
}
