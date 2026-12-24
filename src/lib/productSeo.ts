import type { Metadata } from 'next';
import { IProduct } from '@/types';
import { getCachedProduct, getCachedSiteInfo } from './cache';
import {
  BRAND_NAME,
  resolveCanonicalBaseUrl,
  stripBrandSuffix,
  toAbsoluteUrl,
} from './seo/config';
import { generateDeterministicProductSeo } from './seo/productEngine';
import {
  buildBreadcrumbJsonLd as buildSeoBreadcrumbJsonLd,
  buildProductOrGroupJsonLd,
  type PolicySchemaOptions,
} from './seo/structuredData';

export function getStaticSiteUrl(): string {
  return resolveCanonicalBaseUrl();
}

export async function generateProductMetadata(id: string): Promise<Metadata> {
  const p = await getCachedProduct(id);
  const siteUrl = getStaticSiteUrl();
  const siteInfo = await getCachedSiteInfo();

  const fallbackImg = siteInfo?.logoImage
    ? toAbsoluteUrl(siteInfo.logoImage, siteUrl)
    : `${siteUrl}/icon-192x192.png`;

  if (!p) {
    return {
      title: 'Product Not Found',
      description: 'The requested product could not be found on Pakodrive.',
      robots: { index: false, follow: false },
    };
  }

  const autoSeo = generateDeterministicProductSeo({
    name: p.name,
    brand: p.brand || (p.specifications as any)?.Brand,
    price: p.price,
    originalPrice: p.originalPrice,
    stock: p.stock,
    category: p.category,
    subcategory: p.subcategory,
    description: p.description,
    image: p.image,
    images: p.images,
  });

  // Clean title without duplicate brand suffix (RootLayout applies "| Pakodrive")
  const rawTitle = p.seoTitle?.trim() ? stripBrandSuffix(p.seoTitle.trim()) : autoSeo.seoTitle;
  const metaTitle = rawTitle && rawTitle.length >= 10 ? rawTitle : autoSeo.seoTitle;

  const metaDesc =
    p.seoDescription && p.seoDescription.trim().length >= 30
      ? p.seoDescription.trim()
      : autoSeo.seoDescription;

  const canonicalSlug = p.slug || id;
  const defaultCanonical = `${siteUrl}/product/${canonicalSlug}`;
  const canonicalUrl = p.canonicalUrl?.trim() || defaultCanonical;

  const isPublished = (p.status || 'published') === 'published';
  const shouldIndex = isPublished && !p.seoNoIndex;

  let imageUrl = p.ogImage?.trim()
    ? toAbsoluteUrl(p.ogImage, siteUrl)
    : p.image
      ? toAbsoluteUrl(p.image, siteUrl)
      : fallbackImg;

  // Cloudinary WhatsApp / Social Crawler friendly JPEG
  if (imageUrl.includes('res.cloudinary.com') && imageUrl.includes('/upload/')) {
    imageUrl = imageUrl.replace('/upload/', '/upload/f_jpg,q_80,w_1200,h_630,c_pad,b_white/');
    imageUrl = imageUrl.replace(/\.(webp|png|jpeg)$/i, '.jpg');
  }

  const primaryAlt = p.imageAlts?.[0]?.trim() || autoSeo.imageAlts[0] || p.name;
  const ogTitle = p.ogTitle?.trim() || `${metaTitle} | ${BRAND_NAME}`;
  const ogDescription = p.ogDescription?.trim() || metaDesc;

  return {
    title: metaTitle,
    description: metaDesc,
    metadataBase: new URL(siteUrl),
    robots: shouldIndex
      ? { index: true, follow: true, googleBot: { index: true, follow: true, 'max-image-preview': 'large' } }
      : { index: false, follow: true },
    alternates: {
      canonical: canonicalUrl,
    },
    openGraph: {
      title: ogTitle,
      description: ogDescription,
      url: canonicalUrl,
      type: 'website',
      siteName: BRAND_NAME,
      locale: 'en_PK',
      images: [
        {
          url: imageUrl,
          secureUrl: imageUrl,
          width: 1200,
          height: 630,
          alt: primaryAlt,
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title: ogTitle,
      description: ogDescription,
      images: [imageUrl],
    },
  };
}

export function buildProductJsonLd(
  product: IProduct,
  siteUrl: string,
  _siteLogoText?: string,
  policyOverrides?: PolicySchemaOptions,
  verifiedReviews?: Array<{ userName: string; rating: number; comment: string; createdAt?: string | Date }>
) {
  return buildProductOrGroupJsonLd(product, siteUrl, policyOverrides, verifiedReviews);
}

export function buildBreadcrumbJsonLd(product: IProduct, siteUrl: string) {
  const productUrl = `${siteUrl}/product/${product.slug || product._id}`;
  const catSlug = (product.category || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  const subSlug = (product.subcategory || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

  const crumbs = [
    { name: 'Home', url: siteUrl },
    { name: 'Shop', url: `${siteUrl}/shop` },
  ];
  if (catSlug) {
    crumbs.push({
      name: (product.category || '').replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
      url: `${siteUrl}/category/${catSlug}`,
    });
  }
  if (subSlug && subSlug !== catSlug) {
    crumbs.push({
      name: (product.subcategory || '').replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
      url: `${siteUrl}/category/${subSlug}`,
    });
  }
  crumbs.push({ name: product.name, url: productUrl });

  return buildSeoBreadcrumbJsonLd(crumbs);
}
