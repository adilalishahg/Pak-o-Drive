/**
 * Valid Schema.org JSON-LD Structured Data Builders for Pakodrive.
 * STRICT RULES:
 * - Zero fabricated aggregate ratings or review counts.
 * - Zero fabricated GTINs/MPNs.
 * - Brand reflects actual product brand (never falsely claims Pakodrive for 3rd party brands).
 * - Shipping and return policy match actual CommercePolicy configuration.
 */

import { IProduct } from '@/types';
import {
  BRAND_DISPLAY_NAME,
  BRAND_NAME,
  resolveCanonicalBaseUrl,
  stripMarkdownToPlainText,
  toAbsoluteUrl,
} from './config';

export interface PolicySchemaOptions {
  returnWindowDays?: number;
  standardShippingFeePkr?: number;
  freeShippingThresholdPkr?: number | null;
  handlingDaysMin?: number;
  handlingDaysMax?: number;
  transitDaysMin?: number;
  transitDaysMax?: number;
}

const DEFAULT_POLICY_SCHEMA: Required<PolicySchemaOptions> = {
  returnWindowDays: 7,
  standardShippingFeePkr: 200,
  freeShippingThresholdPkr: 5000,
  handlingDaysMin: 1,
  handlingDaysMax: 2,
  transitDaysMin: 1,
  transitDaysMax: 4,
};

export function buildOrganizationJsonLd(siteInfo?: any) {
  const siteUrl = resolveCanonicalBaseUrl();
  const phone = siteInfo?.phone || '+92 318 5205667';
  const address = siteInfo?.address || 'Main Muslim Town, Sadiqabad';
  const city = siteInfo?.city || 'Rawalpindi';
  const sameAs = [
    siteInfo?.facebook,
    siteInfo?.instagram,
    siteInfo?.youtube,
    siteInfo?.tiktok,
    siteInfo?.twitter,
  ].filter((u) => typeof u === 'string' && u.startsWith('http'));

  return {
    '@context': 'https://schema.org',
    '@type': ['Organization', 'OnlineStore'],
    '@id': `${siteUrl}#organization`,
    name: BRAND_NAME,
    alternateName: [BRAND_DISPLAY_NAME, 'PakDrive'],
    url: siteUrl,
    logo: {
      '@type': 'ImageObject',
      url: `${siteUrl}/icon-192x192.png`,
    },
    description:
      'Rawalpindi-based Pakistani online store offering car accessories, bike accessories, mobile accessories, electronics, and everyday gadgets with cash on delivery in Islamabad and across Pakistan.',
    areaServed: [
      { '@type': 'City', name: 'Rawalpindi' },
      { '@type': 'City', name: 'Islamabad' },
      { '@type': 'Country', name: 'Pakistan' },
    ],
    currenciesAccepted: 'PKR',
    paymentAccepted: 'Cash on Delivery',
    contactPoint: {
      '@type': 'ContactPoint',
      telephone: phone,
      contactType: 'customer service',
      areaServed: 'PK',
      availableLanguage: ['English', 'Urdu'],
    },
    address: {
      '@type': 'PostalAddress',
      streetAddress: address,
      addressLocality: city,
      addressCountry: 'PK',
    },
    ...(sameAs.length > 0 ? { sameAs } : {}),
  };
}

export function buildWebSiteJsonLd() {
  const siteUrl = resolveCanonicalBaseUrl();
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    '@id': `${siteUrl}#website`,
    name: BRAND_NAME,
    alternateName: [BRAND_DISPLAY_NAME],
    url: siteUrl,
    inLanguage: 'en-PK',
    publisher: { '@id': `${siteUrl}#organization` },
    potentialAction: {
      '@type': 'SearchAction',
      target: {
        '@type': 'EntryPoint',
        urlTemplate: `${siteUrl}/shop?search={search_term_string}`,
      },
      'query-input': 'required name=search_term_string',
    },
  };
}

export function buildBreadcrumbJsonLd(
  items: Array<{ name: string; url: string }>
) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: item.name,
      item: item.url,
    })),
  };
}

function buildShippingDetails(
  price: number,
  policy: Required<PolicySchemaOptions>
) {
  const qualifiesFree =
    policy.freeShippingThresholdPkr !== null &&
    policy.freeShippingThresholdPkr >= 0 &&
    price >= policy.freeShippingThresholdPkr;

  return {
    '@type': 'OfferShippingDetails',
    shippingRate: {
      '@type': 'MonetaryAmount',
      value: qualifiesFree ? 0 : policy.standardShippingFeePkr,
      currency: 'PKR',
    },
    shippingDestination: {
      '@type': 'DefinedRegion',
      addressCountry: 'PK',
    },
    deliveryTime: {
      '@type': 'ShippingDeliveryTime',
      handlingTime: {
        '@type': 'QuantitativeValue',
        minValue: policy.handlingDaysMin,
        maxValue: policy.handlingDaysMax,
        unitCode: 'DAY',
      },
      transitTime: {
        '@type': 'QuantitativeValue',
        minValue: policy.transitDaysMin,
        maxValue: policy.transitDaysMax,
        unitCode: 'DAY',
      },
    },
  };
}

function buildReturnPolicy(policy: Required<PolicySchemaOptions>) {
  return {
    '@type': 'MerchantReturnPolicy',
    applicableCountry: 'PK',
    returnPolicyCategory: 'https://schema.org/MerchantReturnFiniteReturnWindow',
    merchantReturnDays: policy.returnWindowDays,
    returnMethod: 'https://schema.org/ReturnByMail',
    returnFees: 'https://schema.org/ReturnFeesCustomerResponsibility',
  };
}

export function buildOfferJsonLd(
  productUrl: string,
  price: number,
  stock: number | undefined,
  policy: Required<PolicySchemaOptions>,
  sku?: string
) {
  return {
    '@type': 'Offer',
    url: productUrl,
    priceCurrency: 'PKR',
    price,
    ...(sku ? { sku } : {}),
    itemCondition: 'https://schema.org/NewCondition',
    availability:
      stock === 0 ? 'https://schema.org/OutOfStock' : 'https://schema.org/InStock',
    seller: {
      '@type': 'Organization',
      name: BRAND_NAME,
    },
    shippingDetails: buildShippingDetails(price, policy),
    hasMerchantReturnPolicy: buildReturnPolicy(policy),
  };
}

/**
 * Builds Product JSON-LD (or ProductGroup when variants exist).
 * ONLY attaches aggregateRating/review when verified approved reviews are passed!
 */
export function buildProductOrGroupJsonLd(
  product: IProduct,
  siteUrl: string = resolveCanonicalBaseUrl(),
  policyOverrides?: PolicySchemaOptions,
  verifiedReviews?: Array<{ userName: string; rating: number; comment: string; createdAt?: string | Date }>
) {
  const policy: Required<PolicySchemaOptions> = {
    ...DEFAULT_POLICY_SCHEMA,
    ...policyOverrides,
  };
  const productUrl = `${siteUrl}/product/${product.slug || product._id}`;
  const rawImages = [product.image, ...(product.images || [])].filter(Boolean);
  const uniqueImages = Array.from(new Set(rawImages.map((img) => toAbsoluteUrl(img, siteUrl)))).filter(Boolean);
  const brandName = (product.brand || (product.specifications as any)?.Brand || '').trim();
  const sku = (product.sku || (product._id ? `PAK-${String(product._id).slice(-8).toUpperCase()}` : '')).trim();
  const gtin = (product.gtin || '').trim();
  const mpn = (product.mpn || '').trim();
  const cleanDescription = stripMarkdownToPlainText(product.description, 5000);

  // Genuine verified reviews ONLY — NEVER fabricate ratings or review counts!
  const genuineReviewList = Array.isArray(verifiedReviews)
    ? verifiedReviews.filter((r) => r && r.rating >= 1 && r.rating <= 5 && r.comment?.trim())
    : [];

  const aggregateRating =
    genuineReviewList.length > 0
      ? {
          '@type': 'AggregateRating',
          ratingValue: Number(
            (
              genuineReviewList.reduce((acc, r) => acc + r.rating, 0) /
              genuineReviewList.length
            ).toFixed(1)
          ),
          reviewCount: genuineReviewList.length,
          bestRating: 5,
          worstRating: 1,
        }
      : undefined;

  const reviewSchema =
    genuineReviewList.length > 0
      ? genuineReviewList.slice(0, 10).map((r) => ({
          '@type': 'Review',
          author: { '@type': 'Person', name: r.userName || 'Verified Buyer' },
          reviewRating: {
            '@type': 'Rating',
            ratingValue: r.rating,
            bestRating: 5,
            worstRating: 1,
          },
          reviewBody: r.comment.trim(),
          ...(r.createdAt ? { datePublished: new Date(r.createdAt).toISOString().split('T')[0] } : {}),
        }))
      : undefined;

  const baseFields: Record<string, any> = {
    '@context': 'https://schema.org',
    name: product.name,
    description: cleanDescription,
    image: uniqueImages,
    url: productUrl,
    category: product.subcategory || product.category,
    ...(sku ? { sku } : {}),
    ...(gtin ? { gtin } : {}),
    ...(mpn ? { mpn } : {}),
    ...(brandName ? { brand: { '@type': 'Brand', name: brandName } } : {}),
    ...(aggregateRating ? { aggregateRating } : {}),
    ...(reviewSchema ? { review: reviewSchema } : {}),
  };

  // Multi-variant products use ProductGroup + hasVariant
  if (Array.isArray(product.variants) && product.variants.length > 1) {
    return {
      ...baseFields,
      '@type': 'ProductGroup',
      productGroupID: sku || String(product._id || product.slug),
      variesBy: ['https://schema.org/size'],
      hasVariant: product.variants.map((v, idx) => {
        const vSku = `${sku}-V${idx + 1}`;
        const vImg = v.image ? [toAbsoluteUrl(v.image, siteUrl)] : uniqueImages.slice(0, 1);
        return {
          '@type': 'Product',
          name: `${product.name} - ${v.name}`,
          sku: vSku,
          image: vImg,
          description: v.description || cleanDescription,
          offers: buildOfferJsonLd(productUrl, Number(v.price || product.price), v.stock, policy, vSku),
        };
      }),
    };
  }

  return {
    ...baseFields,
    '@type': 'Product',
    offers: buildOfferJsonLd(productUrl, Number(product.price), product.stock, policy, sku),
  };
}

export function buildCollectionPageJsonLd(options: {
  name: string;
  description: string;
  url: string;
  products: IProduct[];
  siteUrl?: string;
  breadcrumbs: Array<{ name: string; url: string }>;
}) {
  const siteUrl = options.siteUrl || resolveCanonicalBaseUrl();
  return {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: options.name,
    description: options.description,
    url: options.url,
    mainEntity: {
      '@type': 'ItemList',
      numberOfItems: options.products.length,
      itemListElement: options.products.slice(0, 50).map((prod, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        url: `${siteUrl}/product/${prod.slug || prod._id}`,
        name: prod.name,
      })),
    },
    breadcrumb: buildBreadcrumbJsonLd(options.breadcrumbs),
  };
}

export function buildBlogPostingJsonLd(options: {
  title: string;
  description: string;
  url: string;
  image?: string;
  author?: string;
  publishedAt?: string | Date;
  updatedAt?: string | Date;
  siteUrl?: string;
}) {
  const siteUrl = options.siteUrl || resolveCanonicalBaseUrl();
  return {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    mainEntityOfPage: {
      '@type': 'WebPage',
      '@id': options.url,
    },
    headline: options.title,
    description: options.description,
    ...(options.image ? { image: [toAbsoluteUrl(options.image, siteUrl)] } : {}),
    ...(options.publishedAt ? { datePublished: new Date(options.publishedAt).toISOString() } : {}),
    ...(options.updatedAt ? { dateModified: new Date(options.updatedAt).toISOString() } : {}),
    author: {
      '@type': 'Organization',
      name: options.author || `${BRAND_NAME} Editorial`,
    },
    publisher: {
      '@type': 'Organization',
      name: BRAND_NAME,
      logo: {
        '@type': 'ImageObject',
        url: `${siteUrl}/icon-192x192.png`,
      },
    },
  };
}
