'use client';

import React from 'react';
import Link from 'next/link';
import { OptimizedImage } from '../common/OptimizedImage';
import { ProductImageGallery } from './ProductImageGallery';
import { buildGalleryImageAltMap } from '@/lib/galleryImageAlts';
import { ProductActions } from './ProductActions';
import { ProductViewLogger } from '../common/ProductViewLogger';
import { MarkdownRenderer } from '../common/MarkdownRenderer';
import { ProductDetailInteractiveProps } from '@/types/product';
import { useProductDetail } from '@/hooks/useProductDetail';
import { splitProductImageNote } from '@/lib/productDetailPresentation';
import { CategoryIcon } from '../common/ThemeIcon';
import { getBestCategoryIcon } from '@/lib/categoryIconService';
import { FrequentlyBoughtTogether } from './FrequentlyBoughtTogether';
import { ProductReviewsSection } from './ProductReviewsSection';
import { Star, Truck, ShieldCheck, Headphones, ChevronDown } from 'lucide-react';

export const ProductDetailInteractive: React.FC<ProductDetailInteractiveProps> = ({ product, deliverySummary }) => {
  const {
    selectedVariant,
    handleSelectVariant,
    currentPrice,
    currentOriginalPrice,
    currentImage,
    cleanedDescription,
    currentStock,
    discountPercent,
    specs,
  } = useProductDetail({ product });

  const { body: productCopy, imageNote } = splitProductImageNote(cleanedDescription);

  const [reviewSummary, setReviewSummary] = React.useState({ rating: product.rating || 0, count: product.reviewsCount || 0, unavailable: !!product.ratingSummaryUnavailable });
  const updateReviewSummary = React.useCallback((rating: number, count: number) => setReviewSummary({ rating, count, unavailable: false }), []);

  return (
    <>
      <ProductViewLogger
        id={product._id || ''}
        name={product.name}
        category={product.category}
        price={currentPrice}
      />

      <div className="pd-product-detail grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-slate-100 bg-white">
        {/* Image & Overview Hook col */}
        <div className="flex flex-col bg-white">
          <ProductImageGallery
            image={currentImage}
            images={product.images || []}
            name={selectedVariant ? `${product.name} - ${selectedVariant.name}` : product.name}
            imageAltByUrl={buildGalleryImageAltMap(product.image, product.images, product.imageAlts)}
            video={product.video}
            showVideoOnFront={product.showVideoOnFront}
          />
          {imageNote && (
            <details className="pd-image-disclosure">
              <summary>
                <span>{/AI-generated|AI-enhanced|illustrat/i.test(imageNote) ? 'Illustrative / AI-assisted images' : 'Product image information'}</span>
                <ChevronDown aria-hidden="true" />
              </summary>
              <p>{imageNote}</p>
            </details>
          )}

        </div>

        {/* Info col */}
        <div className="flex flex-col min-w-0 p-3 sm:p-6 lg:p-7">
          {/* Category Badge with Dynamic Icon (Links to canonical /category/[slug]) */}
          {product.category && (
            <div className="mb-2.5">
              <Link
                href={`/category/${encodeURIComponent((product.category || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''))}`}
                className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-primary bg-primary/10 hover:bg-primary/15 border border-primary/20 px-3 py-1 rounded-full transition-all"
              >
                <CategoryIcon
                  icon={getBestCategoryIcon(product.category)}
                  style={{ fontSize: '11px', color: 'var(--pd-primary, #ea580c)' }}
                />
                <span>{product.category.replace(/-/g, ' ')}</span>
              </Link>
            </div>
          )}

          {/* Name */}
          <h1
            className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight leading-tight mb-2"
            style={{
              color: '#0f172a',
              fontSize: 'clamp(1.12rem, 2vw, 1.65rem)',
              fontWeight: 800,
              lineHeight: 1.35,
              marginBottom: '0.625rem',
            }}
          >
            {product.name}
            {selectedVariant && (
              <span className="text-slate-500 font-semibold text-lg ml-2">
                ({selectedVariant.name})
              </span>
            )}
          </h1>

          {/* Stars + review count */}
          <div className="flex items-center gap-2 mb-3">
            {reviewSummary.count > 0 && <div className="flex items-center gap-0.5">
              {Array.from({ length: 5 }, (_, i) => (
                <Star
                  key={i}
                  className={`w-4 h-4 ${
                    i < Math.round(reviewSummary.rating)
                      ? 'fill-amber-400 text-amber-400'
                      : 'fill-slate-200 text-slate-200'
                  }`}
                />
              ))}
            </div>}
            <a href="#customer-reviews" className="text-xs text-slate-600 font-medium">
              {reviewSummary.unavailable ? 'Reviews' : reviewSummary.count ? reviewSummary.rating.toFixed(1) + ' · ' + reviewSummary.count + ' reviews' : 'No reviews yet'}
            </a>
          </div>

          {/* Variant Selector badge/list */}
          {product.variants && product.variants.length > 0 && (
            <div className="mb-4">
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                Available Options / Colors
              </label>
              <div className="flex flex-wrap gap-2">
                {product.variants.map((v) => {
                  const isSelected = Boolean(selectedVariant && ((v._id && selectedVariant._id === v._id) || selectedVariant.name === v.name));
                  return (
                    <button
                      key={v._id || v.name}
                      onClick={() => handleSelectVariant(v)}
                      type="button"
                      aria-pressed={isSelected}
                      className={`inline-flex items-center gap-2 px-3.5 py-2 min-h-11 text-xs font-semibold rounded-xl border transition-all cursor-pointer ${
                        isSelected
                          ? 'border-primary bg-primary/10 text-primary shadow-xs ring-1 ring-primary'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                      }`}
                    >
                      {v.image && (
                        <div className="w-5 h-5 rounded-full overflow-hidden border border-slate-200 shrink-0 relative">
                          <OptimizedImage
                            src={v.image}
                            alt={v.name}
                            fill
                            sizes="20px"
                            style={{ objectFit: 'cover' }}
                          />
                        </div>
                      )}
                      <span>{v.name}</span>
                      <span className="text-slate-400 text-[11px] font-normal">({v.price.toLocaleString()} PKR)</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Price box */}
          <div className="flex flex-wrap-reverse items-center justify-between gap-2 bg-orange-50 border border-orange-200 rounded-xl px-3 py-2.5 mb-2">
            {currentOriginalPrice > currentPrice && (
              <div className="flex items-center gap-2 mb-1.5">
                <del className="text-xs sm:text-sm text-slate-400 font-medium">
                  PKR {currentOriginalPrice.toLocaleString()}
                </del>
                <span className="bg-rose-500 text-white text-[11px] font-bold px-2 py-0.5 rounded-full leading-normal">
                  -{discountPercent}% OFF
                </span>
              </div>
            )}
            <div className="flex items-baseline gap-1.5">
              <span className="text-sm font-semibold text-slate-500">PKR</span>
              <span className="pd-detail-price-num text-3xl sm:text-4xl font-black text-orange-600 tracking-tight leading-normal py-0.5">
                {currentPrice.toLocaleString()}
              </span>
            </div>
          </div>


          {/* Meta Info */}
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600 my-2">
            <div className="flex items-center gap-1.5">
              <span>Availability:</span>
              <span className={`font-bold ${currentStock !== 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                {currentStock < 0 ? 'In Stock (Unlimited)' : currentStock > 0 ? `In Stock (${currentStock} items left)` : 'Out of Stock'}
              </span>
            </div>

          </div>

          {/* Actions (Immediately visible next to image & price) */}
          <ProductActions product={product} selectedVariant={selectedVariant} />

          <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm">
            <div className="flex items-start gap-2 text-emerald-800 font-semibold">
              <Truck className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{deliverySummary || 'Shipping calculated at checkout'}</span>
            </div>
            <div className="grid grid-cols-2 gap-2 mt-2 text-xs text-slate-700">
              <span className="flex items-center gap-1.5"><ShieldCheck className="w-4 h-4 text-orange-600 shrink-0" /> COD where available</span>
              <span className="flex items-center gap-1.5"><Headphones className="w-4 h-4 text-orange-600 shrink-0" /> WhatsApp support</span>
            </div>
            <div className="flex flex-wrap gap-x-3 gap-y-1 mt-2 text-xs">
              <Link href="/shipping-policy" className="text-blue-700 underline">Shipping details (free nationwide Rs. 5,000+)</Link>
              <Link href="/return-policy" className="text-blue-700 underline">7-day return policy</Link>
            </div>
          </div>
        </div>
      </div>

      <div className="pd-product-lower bg-slate-50 border-t border-slate-100">
        {productCopy && (
          <details className="pd-detail-accordion">
            <summary className="pd-accordion-summary">
              <span>Product details &amp; key features</span><ChevronDown aria-hidden="true" />
            </summary>
            <div className="pd-accordion-content">
              <MarkdownRenderer content={productCopy} className="pd-compact-description" />
            </div>
          </details>
        )}
        {specs.length > 0 && (
          <details className="pd-detail-accordion">
            <summary className="pd-accordion-summary">
              <span>Specifications &amp; compatibility</span><ChevronDown aria-hidden="true" />
            </summary>
            <dl className="pd-accordion-content pd-spec-list">
              {specs.map(([key, val]) => (
                <div key={key} className="pd-spec-row">
                  <dt className="font-semibold text-slate-800">{key}</dt>
                  <dd className="m-0 text-slate-600">{String(val)}</dd>
                </div>
              ))}
            </dl>
          </details>
        )}
        <ProductReviewsSection
          productId={product._id || ''}
          initialRating={product.rating || 0}
          initialReviewCount={product.reviewsCount || 0}
          onSummaryChange={updateReviewSummary}
        />
        <FrequentlyBoughtTogether currentProduct={product} selectedVariant={selectedVariant} />
      </div>
    </>
  );
};
