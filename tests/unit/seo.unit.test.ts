import { describe, it, expect } from 'vitest';
import {
  generateDeterministicProductSeo,
  evaluateProductSeoCompleteness,
  mergeSeoRespectingManualOverrides,
} from '@/lib/seo/productEngine';
import { generateDeterministicCategorySeo } from '@/lib/seo/categoryEngine';
import {
  mapGoogleProductCategory,
  generateSeoSlug,
  stripBrandSuffix,
  isValidCanonicalUrl,
} from '@/lib/seo/config';
import {
  buildProductOrGroupJsonLd,
  buildOrganizationJsonLd,
  buildCollectionPageJsonLd,
} from '@/lib/seo/structuredData';
import type { IProduct } from '@/types';

describe('SEO Engine — Config & Helpers', () => {
  it('generates clean slugs and normalizes common typo freshner -> freshener', () => {
    expect(generateSeoSlug('Solar Dual Ring Rotating Car Air Freshner Blue Ducks')).toBe(
      'solar-dual-ring-rotating-car-air-freshener-blue-ducks'
    );
    expect(generateSeoSlug('Flamingo Dashboard Polish & UV Spray (450ml)')).toBe(
      'flamingo-dashboard-polish-and-uv-spray-450ml'
    );
  });

  it('strips trailing brand suffixes to prevent double branding', () => {
    expect(stripBrandSuffix('Car Perfume | Pak-o-Drive (Pak Drive)')).toBe('Car Perfume');
    expect(stripBrandSuffix('Wireless Earbuds | Pakodrive')).toBe('Wireless Earbuds');
    expect(stripBrandSuffix('Dashboard Polish — PAKODRIVE Pakistan')).toBe('Dashboard Polish');
  });

  it('maps Google product categories dynamically across non-auto & auto products', () => {
    expect(mapGoogleProductCategory('mobile-accessories', 'earbuds-audio', 'A11 Pro Wireless Earbuds')).toContain(
      'Headphones & Headsets'
    );
    expect(mapGoogleProductCategory('car-accessories', 'perfumes', 'Solar Car Perfume')).toContain(
      'Vehicle Air Fresheners'
    );
    expect(mapGoogleProductCategory('car-accessories', 'exterior-mirrors', 'Suzuki Mehran Side Mirror')).toContain(
      'Motor Vehicle Mirrors'
    );
    expect(mapGoogleProductCategory('bike-accessories', '', 'Bike LED Light')).toContain('Lighting');
  });

  it('validates canonical URLs safely', () => {
    expect(isValidCanonicalUrl('')).toBe(true);
    expect(isValidCanonicalUrl('https://www.pakodrive.pk/product/test')).toBe(true);
    expect(isValidCanonicalUrl('javascript:alert(1)')).toBe(false);
    expect(isValidCanonicalUrl('not-a-url')).toBe(false);
  });
});

describe('SEO Engine — Dynamic Product SEO', () => {
  it('generates clean deterministic metadata without "#1" claims or double brand suffix', () => {
    const seo = generateDeterministicProductSeo({
      name: 'Solar Powered Rotating Car Perfume',
      category: 'car-accessories',
      subcategory: 'perfumes',
      price: 1500,
      stock: 10,
      image: 'https://res.cloudinary.com/demo/image/upload/perfume.jpg',
      images: ['https://res.cloudinary.com/demo/image/upload/perfume-2.jpg'],
    });

    expect(seo.slug).toBe('solar-powered-rotating-car-perfume');
    expect(seo.seoTitle.toLowerCase()).not.toContain('pak-o-drive');
    expect(seo.seoTitle).not.toContain('#1');
    expect(seo.seoDescription).toContain('PKR 1,500');
    expect(seo.seoDescription.length).toBeLessThanOrEqual(160);
    expect(seo.imageAlts.length).toBe(2);
    expect(seo.primaryKeyword).toContain('Pakistan');
  });

  it('never overwrites manually overridden SEO fields', () => {
    const existing = {
      name: 'Solar Car Perfume',
      slug: 'custom-solar-slug',
      seoTitle: 'Handcrafted Car Perfume Title',
      seoDescription: 'Custom manually written product description for shoppers in Pakistan.',
      seoManualOverrides: ['slug', 'seoTitle', 'seoDescription'],
    };
    const generated = generateDeterministicProductSeo({ name: 'Solar Car Perfume', price: 1500 });
    const updates = mergeSeoRespectingManualOverrides(existing, generated, false);

    expect(updates.slug).toBeUndefined();
    expect(updates.seoTitle).toBeUndefined();
    expect(updates.seoDescription).toBeUndefined();
  });

  it('evaluates completeness, draft exclusion, and duplicate detection', () => {
    const draftProduct = {
      name: 'Draft Earbuds',
      slug: 'draft-earbuds',
      status: 'draft',
      seoNoIndex: false,
      category: 'mobile-accessories',
      price: 1999,
      stock: 5,
      image: 'https://res.cloudinary.com/demo/a.jpg',
      imageAlts: ['Draft Earbuds'],
      description: 'Short desc',
      seoTitle: 'Draft Earbuds',
      seoDescription: 'Short',
      specifications: {},
    };
    const audit = evaluateProductSeoCompleteness(draftProduct, {
      duplicateTitles: new Set(['draft earbuds']),
      validCategorySlugs: new Set(['mobile-accessories']),
    });
    expect(audit.isSitemapEligible).toBe(false);
    expect(audit.isFeedEligible).toBe(false);
    expect(audit.checks.find((c) => c.key === 'seoTitle')?.status).toBe('fail');
  });
});

describe('SEO Engine — Category SEO', () => {
  it('generates natural category SEO without stuffing', () => {
    const cat = generateDeterministicCategorySeo({ name: 'Car Perfumes & Fresheners', slug: 'perfumes' });
    expect(cat.seoTitle).toBe('Car Perfumes & Fresheners Price in Pakistan');
    expect(cat.description).toContain('car perfumes');
    expect(cat.imageAlt).toContain('Car Perfumes');
  });
});

describe('Structured Data — Zero Fabrication Guarantees', () => {
  const sampleProduct: IProduct = {
    _id: '507f1f77bcf86cd799439011',
    name: 'Test Wireless Earbuds',
    slug: 'test-wireless-earbuds',
    description: 'Clean **wireless** earbuds description.',
    price: 1999,
    originalPrice: 2499,
    category: 'mobile-accessories',
    subcategory: 'earbuds-audio',
    image: 'https://res.cloudinary.com/demo/earbuds.jpg',
    images: ['https://res.cloudinary.com/demo/earbuds-2.jpg'],
    brand: 'TestBrand',
    rating: 5,
    reviewsCount: 0,
    isNewArrival: true,
    isFeatured: false,
    isTopSelling: false,
    stock: 10,
    specifications: {},
  };

  it('omits aggregateRating & review when zero verified reviews exist', () => {
    const ld: any = buildProductOrGroupJsonLd(sampleProduct, 'https://www.pakodrive.pk', undefined, []);
    expect(ld['@type']).toBe('Product');
    expect(ld.aggregateRating).toBeUndefined();
    expect(ld.review).toBeUndefined();
    expect(ld.gtin).toBeUndefined();
    expect(ld.brand.name).toBe('TestBrand');
    expect(ld.offers.priceCurrency).toBe('PKR');
    expect(ld.offers.price).toBe(1999);
    expect(ld.offers.availability).toBe('https://schema.org/InStock');
  });

  it('emits aggregateRating ONLY from genuine approved reviews', () => {
    const ld: any = buildProductOrGroupJsonLd(sampleProduct, 'https://www.pakodrive.pk', undefined, [
      { userName: 'Ali', rating: 4, comment: 'Good sound.' },
      { userName: 'Sara', rating: 5, comment: 'Fast delivery.' },
    ]);
    expect(ld.aggregateRating).toEqual({
      '@type': 'AggregateRating',
      ratingValue: 4.5,
      reviewCount: 2,
      bestRating: 5,
      worstRating: 1,
    });
  });

  it('uses ProductGroup when multiple variants exist', () => {
    const variantProduct: IProduct = {
      ...sampleProduct,
      variants: [
        { name: 'Black', price: 1999, stock: 5 },
        { name: 'White', price: 2099, stock: 0 },
      ],
    };
    const ld: any = buildProductOrGroupJsonLd(variantProduct, 'https://www.pakodrive.pk');
    expect(ld['@type']).toBe('ProductGroup');
    expect(ld.hasVariant).toHaveLength(2);
    expect(ld.hasVariant[1].offers.availability).toBe('https://schema.org/OutOfStock');
  });

  it('builds Organization schema without AutoPartsStore or "#1" claims', () => {
    const org = buildOrganizationJsonLd({ phone: '+92 318 5205667', city: 'Rawalpindi' });
    expect(org['@type']).toEqual(['Organization', 'OnlineStore']);
    expect(org.description).not.toContain('#1');
    expect(org.currenciesAccepted).toBe('PKR');
  });

  it('builds CollectionPage with ItemList and BreadcrumbList', () => {
    const col: any = buildCollectionPageJsonLd({
      name: 'Car Perfumes',
      description: 'Shop car perfumes in Pakistan.',
      url: 'https://www.pakodrive.pk/category/perfumes',
      products: [sampleProduct],
      breadcrumbs: [
        { name: 'Home', url: 'https://www.pakodrive.pk' },
        { name: 'Car Perfumes', url: 'https://www.pakodrive.pk/category/perfumes' },
      ],
    });
    expect(col['@type']).toBe('CollectionPage');
    expect(col.mainEntity['@type']).toBe('ItemList');
    expect(col.mainEntity.numberOfItems).toBe(1);
    expect(col.breadcrumb['@type']).toBe('BreadcrumbList');
  });
});
