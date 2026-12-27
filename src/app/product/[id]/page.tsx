import React, { Suspense } from 'react';
import { notFound, permanentRedirect } from 'next/navigation';
import Link from 'next/link';
import type { Metadata } from 'next';
import {
  getCachedProduct,
  getCachedSiteInfo,
  getCachedVerifiedProductReviews,
} from '@/lib/cache';
import { calculateShippingFromPolicy } from '@/lib/commerce/policyCalculator';
import { getActiveCommercePolicy } from '@/lib/commerce/policyService';
import {
  generateProductMetadata,
  buildProductJsonLd,
  buildBreadcrumbJsonLd,
  getStaticSiteUrl,
} from '@/lib/productSeo';
import { generateSeoSlug, formatCategoryLabel } from '@/lib/seo/config';
import { ProductBreadcrumb } from '@/components/product/ProductBreadcrumb';
import { ProductDetailInteractive } from '@/components/product/ProductDetailInteractive';
import { BundleDetailInteractive } from '@/components/product/BundleDetailInteractive';
import {
  RelatedProductsSection,
  RelatedProductsSkeleton,
} from '@/components/product/RelatedProductsSection';
import { ScrollToTopOnMount } from '@/components/common/ScrollToTopOnMount';

interface PageProps {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params;
  return generateProductMetadata(id);
}

export default async function ProductDetailPage({ params }: PageProps) {
  const { id } = await params;
  const product = await getCachedProduct(id);
  if (!product) return notFound();

  // Permanent 308 redirect from raw Mongo ID or any previousSlug to the canonical slug
  if (product.slug && id !== product.slug && !product.isBundle) {
    permanentRedirect(`/product/${product.slug}`);
  }

  const siteUrl = getStaticSiteUrl();
  const [siteInfo, verifiedReviews, { policy, source }] = await Promise.all([
    getCachedSiteInfo(),
    product.isBundle || !product._id ? Promise.resolve([]) : getCachedVerifiedProductReviews(String(product._id)),
    getActiveCommercePolicy(),
  ]);

  const localQuoteInput = { subtotalPkr: Math.min(product.price, ...(product.variants || []).map((v: { price: number }) => v.price)), productIds: [String(product._id)] };
  const localQuotes = ['Rawalpindi', 'Islamabad'].map(city => calculateShippingFromPolicy(policy, source, { ...localQuoteInput, city }));
  const deliverySummary = localQuotes.every(quote => quote.rate === 0)
    ? 'Free delivery in Rawalpindi & Islamabad on this item'
    : 'Delivery fee calculated for your city at checkout';

  const policyOverrides = {
    returnWindowDays: policy.returnPolicy?.windowDays ?? 7,
    standardShippingFeePkr: typeof policy.defaultShippingFee === 'number' ? policy.defaultShippingFee : 200,
    freeShippingThresholdPkr: policy.defaultFreeThreshold ?? 5000,
  };

  const productSchema = buildProductJsonLd(
    product,
    siteUrl,
    siteInfo?.logoText || 'Pakodrive',
    policyOverrides,
    verifiedReviews
  );
  const breadcrumbSchema = buildBreadcrumbJsonLd(product, siteUrl);

  const catSlug = generateSeoSlug(product.category || '');
  const subSlug = generateSeoSlug(product.subcategory || '');
  const hasEnrichment =
    !product.isBundle &&
    ((Array.isArray(product.features) && product.features.length > 0) ||
      Boolean(product.compatibility) ||
      Boolean(product.usageInstructions) ||
      (Array.isArray(product.benefits) && product.benefits.length > 0) ||
      (Array.isArray(product.faqs) && product.faqs.length > 0));

  return (
    <>
      <ScrollToTopOnMount />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(productSchema).replace(/</g, '\\u003c') }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbSchema).replace(/</g, '\\u003c') }}
      />
      <div className="pd-product-page min-h-screen bg-slate-50 text-slate-900 pb-24">
        <ProductBreadcrumb category={product.category} productName={product.name} />

        <div className="max-w-7xl mx-auto px-2 sm:px-6 lg:px-8 pt-2 sm:pt-4">
          <div className="bg-white rounded-2xl shadow-sm border border-slate-200/80 overflow-hidden">
            {(product as any).isBundle ? (
              <BundleDetailInteractive product={product} campaignOffer={(product as any).campaignOffer} />
            ) : (
              <ProductDetailInteractive key={product._id} product={product} deliverySummary={deliverySummary} />
            )}
          </div>

          {/* Server-rendered SEO product details (features, compatibility, usage, benefits, FAQs) */}
          {hasEnrichment && (
            <details className="bg-white rounded-xl border border-slate-200 p-3 sm:p-5 mt-3">
              <summary className="cursor-pointer font-bold text-sm text-slate-900 py-2">More product information &amp; FAQs</summary>
              <div className="space-y-4 pt-3">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {Array.isArray(product.features) && product.features.length > 0 && (
                  <div>
                    <h2 className="text-base font-bold text-slate-900 mb-2 leading-normal py-0.5">
                      Key Features
                    </h2>
                    <ul className="list-disc pl-5 space-y-1 text-sm text-slate-700">
                      {product.features.map((f: string, idx: number) => (
                        <li key={idx}>{f}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {Array.isArray(product.benefits) && product.benefits.length > 0 && (
                  <div>
                    <h2 className="text-base font-bold text-slate-900 mb-2 leading-normal py-0.5">
                      Practical Benefits
                    </h2>
                    <ul className="list-disc pl-5 space-y-1 text-sm text-slate-700">
                      {product.benefits.map((b: string, idx: number) => (
                        <li key={idx}>{b}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {product.compatibility && (
                  <div>
                    <h2 className="text-base font-bold text-slate-900 mb-2 leading-normal py-0.5">
                      Compatibility &amp; Fitment
                    </h2>
                    <p className="text-sm text-slate-700 leading-relaxed m-0">
                      {product.compatibility}
                    </p>
                  </div>
                )}

                {product.usageInstructions && (
                  <div>
                    <h2 className="text-base font-bold text-slate-900 mb-2 leading-normal py-0.5">
                      Usage Instructions
                    </h2>
                    <p className="text-sm text-slate-700 leading-relaxed m-0">
                      {product.usageInstructions}
                    </p>
                  </div>
                )}
              </div>

              {Array.isArray(product.faqs) && product.faqs.length > 0 && (
                <div className="pt-4 border-t border-slate-100">
                  <h2 className="text-base font-bold text-slate-900 mb-3 leading-normal py-0.5">
                    Frequently Asked Questions
                  </h2>
                  <div className="space-y-3">
                    {product.faqs.map((faq: { question: string; answer: string }, idx: number) => (
                      <details key={idx} className="rounded-xl border border-slate-200 p-3.5 bg-slate-50/60">
                        <summary className="text-sm font-semibold text-slate-900 cursor-pointer">
                          {faq.question}
                        </summary>
                        <p className="text-sm text-slate-600 mt-2 mb-0 leading-relaxed">
                          {faq.answer}
                        </p>
                      </details>
                    ))}
                  </div>
                </div>
              )}
              </div>
            </details>
          )}

          {/* Crawlable Category Navigation Links */}
          {!product.isBundle && (catSlug || subSlug) && (
            <nav aria-label="Explore Categories" className="mt-4 flex flex-wrap items-center gap-2 text-xs">
              <span className="text-slate-500 font-semibold">Explore more:</span>
              {catSlug && (
                <Link
                  href={`/category/${catSlug}`}
                  className="px-3 py-1.5 rounded-full bg-white border border-slate-200 text-slate-700 hover:border-orange-400 hover:text-orange-600 font-medium text-decoration-none"
                >
                  Browse {formatCategoryLabel(product.category)}
                </Link>
              )}
              {subSlug && subSlug !== catSlug && (
                <Link
                  href={`/category/${subSlug}`}
                  className="px-3 py-1.5 rounded-full bg-white border border-slate-200 text-slate-700 hover:border-orange-400 hover:text-orange-600 font-medium text-decoration-none"
                >
                  Explore {formatCategoryLabel(product.subcategory)}
                </Link>
              )}
              <Link
                href="/shop"
                className="px-3 py-1.5 rounded-full bg-white border border-slate-200 text-slate-700 hover:border-orange-400 hover:text-orange-600 font-medium text-decoration-none"
              >
                View All Products
              </Link>
            </nav>
          )}

          {!(product as any).isBundle && (
            <Suspense fallback={<RelatedProductsSkeleton />}>
              <RelatedProductsSection category={product.subcategory || product.category} excludeId={product._id} />
            </Suspense>
          )}
        </div>
      </div>
    </>
  );
}
