/**
 * Deterministic Category & Subcategory SEO Generator for Pakodrive.
 * Zero paid API dependencies; never creates keyword-stuffed text or fake claims.
 */

import { formatCategoryLabel, generateSeoSlug, stripBrandSuffix } from './config';

export interface CategorySeoInput {
  name: string;
  slug?: string;
  parentCategory?: string;
  description?: string;
  primaryKeyword?: string;
  relatedKeywords?: string[];
  seoTitle?: string;
  seoDescription?: string;
  imageAlt?: string;
  seoManualOverrides?: string[];
}

export interface GeneratedCategorySeo {
  slug: string;
  description: string;
  primaryKeyword: string;
  relatedKeywords: string[];
  seoTitle: string;
  seoDescription: string;
  imageAlt: string;
}

const CURATED_CATEGORY_COPY: Record<string, { description: string; keywords: string[] }> = {
  'car-accessories': {
    description:
      'Browse practical car interior and exterior accessories selected for Pakistani driving conditions. Compare specifications, fitment details, and current PKR pricing with Cash on Delivery nationwide.',
    keywords: ['car accessories Pakistan', 'car accessories online', 'car interior accessories', 'auto accessories Pakistan'],
  },
  perfumes: {
    description:
      'Explore solar rotating car perfumes, dashboard air fresheners, and room & car fragrance sprays available in Pakistan. Compare scents, mounting styles, and PKR prices to keep your cabin fresh.',
    keywords: ['car perfume', 'car perfume price in Pakistan', 'car air freshener', 'car fragrance', 'solar car perfume', 'dashboard perfume'],
  },
  'car-care-polish': {
    description:
      'Shop car wax, dashboard polish, multi-foam interior cleaners, tyre sprays, and microfiber drying towels. Keep your vehicle clean and protected with clear usage details and Cash on Delivery across Pakistan.',
    keywords: ['car polish', 'car wax', 'dashboard polish', 'car cleaning products', 'car detailing products', 'microfiber car cleaning towel'],
  },
  'car-lights': {
    description:
      'Find COB LED daytime running lights (DRL), T10 RGB parking bulbs, and automotive lighting upgrades. Check voltage compatibility, dimensions, and current PKR prices before ordering.',
    keywords: ['car LED lights', 'car DRL lights', 'car parking lights', 'RGB car lights'],
  },
  'exterior-mirrors': {
    description:
      'Replacement side door mirrors and exterior vehicle parts including Suzuki Mehran options. Verify left/right/pair fitment and vehicle compatibility before ordering with Cash on Delivery.',
    keywords: ['car side mirror Pakistan', 'Suzuki Mehran side mirror', 'Mehran side mirror price', 'door mirror replacement'],
  },
  'mobile-accessories': {
    description:
      'Discover wireless earbuds, everyday mobile accessories, chargers, and practical tech gadgets available online in Pakistan with transparent specs and nationwide Cash on Delivery.',
    keywords: ['mobile accessories Pakistan', 'wireless earbuds', 'Bluetooth earbuds', 'mobile chargers', 'USB cables'],
  },
  'earbuds-audio': {
    description:
      'Compare Bluetooth wireless earbuds and portable audio accessories in Pakistan. Review battery backup, charging features, and current PKR prices with Cash on Delivery.',
    keywords: ['wireless earbuds', 'Bluetooth earbuds', 'earbuds price in Pakistan'],
  },
  'bike-accessories': {
    description:
      'Browse practical motorcycle and bike accessories, lighting, mounts, and care essentials available across Pakistan with Cash on Delivery.',
    keywords: ['bike accessories Pakistan', 'motorcycle accessories', 'bike LED lights'],
  },
};

export function generateDeterministicCategorySeo(input: CategorySeoInput): GeneratedCategorySeo {
  const cleanName = (input.name || 'Category').trim();
  const slug = input.slug?.trim() ? generateSeoSlug(input.slug) : generateSeoSlug(cleanName);
  const curated = CURATED_CATEGORY_COPY[slug];
  const parentLabel = input.parentCategory ? formatCategoryLabel(input.parentCategory) : '';

  const seoTitle = stripBrandSuffix(`${cleanName} Price in Pakistan`);
  const description =
    curated?.description ||
    `Shop ${cleanName.toLowerCase()}${parentLabel ? ` in ${parentLabel}` : ''} online at Pakodrive. Compare product details, specifications, and PKR prices with Cash on Delivery across Pakistan.`;

  const seoDescription = `Shop ${cleanName} online in Pakistan at Pakodrive. Check latest PKR prices, product details, and availability with Cash on Delivery.`.slice(0, 158);

  const primaryKeyword = `${cleanName} in Pakistan`;
  const relatedKeywords = curated?.keywords || [
    cleanName.toLowerCase(),
    `${cleanName.toLowerCase()} Pakistan`,
    `${cleanName.toLowerCase()} price in Pakistan`,
  ];

  const imageAlt = `${cleanName} collection at Pakodrive Pakistan`;

  return {
    slug,
    description,
    primaryKeyword,
    relatedKeywords,
    seoTitle,
    seoDescription,
    imageAlt,
  };
}
