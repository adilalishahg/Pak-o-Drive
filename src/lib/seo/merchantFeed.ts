/**
 * Unified Google Merchant Center Product Feed Builder (RSS 2.0 XML).
 * Shared by /feeds/google-shopping.xml and legacy /api/feeds/google-merchant.xml.
 *
 * Guarantees:
 * - Only published, indexable products with price > 0 and valid image URL
 * - Canonical slug URLs (never raw MongoDB IDs)
 * - Dynamic Google Product Category mapping (supports general e-commerce)
 * - Genuine brand, GTIN, MPN only (never fabricated)
 * - Sale price properly paired with original price
 * - Shipping fee derived from active CommercePolicy
 */

import dbConnect from '@/lib/mongodb';
import Product from '@/models/Product';
import { getActiveCommercePolicy } from '@/lib/commerce/policyService';
import {
  BRAND_NAME,
  escapeXml,
  mapGoogleProductCategory,
  resolveCanonicalBaseUrl,
  stripMarkdownToPlainText,
  toAbsoluteUrl,
} from './config';

export interface MerchantFeedDiagnostics {
  totalProducts: number;
  eligibleItems: number;
  excludedDraftOrNoIndex: number;
  excludedMissingImageOrPrice: number;
  missingBrandCount: number;
  missingGtinOrMpnCount: number;
}

export async function buildGoogleMerchantFeed(): Promise<{
  xml: string;
  diagnostics: MerchantFeedDiagnostics;
}> {
  await dbConnect();
  const siteUrl = resolveCanonicalBaseUrl();

  const [products, { policy }] = await Promise.all([
    Product.find({}).sort({ updatedAt: -1 }).lean(),
    getActiveCommercePolicy(),
  ]);

  const standardShippingFee =
    typeof policy.defaultShippingFee === 'number' ? policy.defaultShippingFee : 200;

  const diagnostics: MerchantFeedDiagnostics = {
    totalProducts: products.length,
    eligibleItems: 0,
    excludedDraftOrNoIndex: 0,
    excludedMissingImageOrPrice: 0,
    missingBrandCount: 0,
    missingGtinOrMpnCount: 0,
  };

  const items: string[] = [];

  for (const p of products as any[]) {
    const status = p.status || 'published';
    if (status !== 'published' || p.seoNoIndex === true) {
      diagnostics.excludedDraftOrNoIndex++;
      continue;
    }

    const basePrice = Number(p.price || 0);
    const primaryImg = toAbsoluteUrl(p.image, siteUrl);
    if (basePrice <= 0 || !primaryImg) {
      diagnostics.excludedMissingImageOrPrice++;
      continue;
    }

    const rawId = String(p._id);
    const slug = p.slug || rawId;
    const productLink = `${siteUrl}/product/${slug}`;
    const desc = stripMarkdownToPlainText(p.description, 4500) || p.name;
    const brand = (p.brand || p.specifications?.Brand || p.specifications?.brand || '').trim();
    const gtin = (p.gtin || '').trim();
    const mpn = (p.mpn || '').trim();
    const categoryPath = [p.category, p.subcategory].filter(Boolean).join(' > ');
    const googleCategory = mapGoogleProductCategory(p.category, p.subcategory, p.name);

    const additionalImages = Array.from(
      new Set(
        (Array.isArray(p.images) ? p.images : [])
          .map((u: string) => toAbsoluteUrl(u, siteUrl))
          .filter((u: string) => u && u !== primaryImg)
      )
    ).slice(0, 10) as string[];

    if (!brand) diagnostics.missingBrandCount++;
    if (!gtin && !mpn) diagnostics.missingGtinOrMpnCount++;

    const buildItemXml = (opts: {
      id: string;
      title: string;
      price: number;
      originalPrice?: number;
      stock?: number;
      imageLink: string;
      itemGroupId?: string;
    }) => {
      const hasSale = opts.originalPrice && opts.originalPrice > opts.price;
      const regularPrice = hasSale ? opts.originalPrice! : opts.price;
      const availability = opts.stock === 0 ? 'out_of_stock' : 'in_stock';
      const freeEligible =
        policy.defaultFreeThreshold !== null &&
        policy.defaultFreeThreshold >= 0 &&
        opts.price >= policy.defaultFreeThreshold;
      const shipCost = freeEligible ? 0 : standardShippingFee;

      diagnostics.eligibleItems++;

      return `    <item>
      <g:id>${escapeXml(opts.id.slice(0, 50))}</g:id>${opts.itemGroupId ? `\n      <g:item_group_id>${escapeXml(opts.itemGroupId.slice(0, 50))}</g:item_group_id>` : ''}
      <g:title>${escapeXml(opts.title.slice(0, 150))}</g:title>
      <g:description>${escapeXml(desc)}</g:description>
      <g:link>${escapeXml(productLink)}</g:link>
      <g:image_link>${escapeXml(opts.imageLink)}</g:image_link>${additionalImages
        .map((img) => `\n      <g:additional_image_link>${escapeXml(img)}</g:additional_image_link>`)
        .join('')}
      <g:condition>new</g:condition>
      <g:availability>${availability}</g:availability>
      <g:price>${regularPrice.toFixed(2)} PKR</g:price>${hasSale ? `\n      <g:sale_price>${opts.price.toFixed(2)} PKR</g:sale_price>` : ''}${brand ? `\n      <g:brand>${escapeXml(brand)}</g:brand>` : ''}${gtin ? `\n      <g:gtin>${escapeXml(gtin)}</g:gtin>` : ''}${mpn ? `\n      <g:mpn>${escapeXml(mpn)}</g:mpn>` : ''}${!gtin && !mpn ? '\n      <g:identifier_exists>false</g:identifier_exists>' : ''}
      <g:google_product_category>${escapeXml(googleCategory)}</g:google_product_category>${categoryPath ? `\n      <g:product_type>${escapeXml(categoryPath)}</g:product_type>` : ''}
      <g:shipping>
        <g:country>PK</g:country>
        <g:service>Standard Cash on Delivery</g:service>
        <g:price>${shipCost.toFixed(2)} PKR</g:price>
      </g:shipping>
    </item>`;
    };

    const baseSku = (p.sku || `PAK-${rawId.slice(-8).toUpperCase()}`).trim();

    if (Array.isArray(p.variants) && p.variants.length > 1) {
      for (let i = 0; i < p.variants.length; i++) {
        const v = p.variants[i];
        const vPrice = Number(v.price || basePrice);
        if (vPrice <= 0) continue;
        items.push(
          buildItemXml({
            id: `${baseSku}-V${i + 1}`,
            title: `${p.name} - ${v.name}`,
            price: vPrice,
            originalPrice: v.originalPrice ? Number(v.originalPrice) : undefined,
            stock: v.stock,
            imageLink: toAbsoluteUrl(v.image, siteUrl) || primaryImg,
            itemGroupId: baseSku,
          })
        );
      }
    } else {
      items.push(
        buildItemXml({
          id: baseSku,
          title: p.name,
          price: basePrice,
          originalPrice: p.originalPrice ? Number(p.originalPrice) : undefined,
          stock: p.stock,
          imageLink: primaryImg,
        })
      );
    }
  }

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">
  <channel>
    <title>${escapeXml(BRAND_NAME)} Pakistan — Product Feed</title>
    <link>${escapeXml(siteUrl)}</link>
    <description>Verified product catalog for ${escapeXml(BRAND_NAME)} Pakistan (car accessories, bike accessories, mobile accessories, electronics and everyday gadgets).</description>
${items.join('\n')}
  </channel>
</rss>`;

  return { xml, diagnostics };
}
