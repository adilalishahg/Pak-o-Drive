import React from 'react';
import { getCachedRelatedProducts } from '@/lib/cache';
import { ProductCard } from './ProductCard';

export interface RelatedProductsSectionProps {
  category: string;
  excludeId: string;
}

export function RelatedProductsSkeleton() {
  return (
    <div className="pd-card p-4 mt-2 mb-4 animate-pulse">
      <div className="h-5 bg-slate-200 rounded w-36 mb-4" />
      <div className="row g-2 g-md-3">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="col-6 col-md-3">
            <div className="h-44 bg-slate-100 rounded-xl" />
          </div>
        ))}
      </div>
    </div>
  );
}

export async function RelatedProductsSection({ category, excludeId }: RelatedProductsSectionProps) {
  const relatedProducts = await getCachedRelatedProducts(category, excludeId);
  if (!relatedProducts || relatedProducts.length === 0) return null;

  return (
    <div className="pd-related-section">
      <div className="pd-related-header">
        <h2 className="pd-section-title">Related products</h2>
        {relatedProducts.length > 2 && <span className="pd-related-hint">Swipe for more →</span>}
      </div>
      <div className="pd-related-grid" role="region" aria-label="Related products, scroll for more" tabIndex={0}>
        {relatedProducts.map((prod: any) => (
          <div key={prod._id} className="pd-related-item" data-reviewed={prod.reviewsCount > 0 ? "yes" : "no"}>
            <ProductCard product={prod} />
          </div>
        ))}
      </div>
    </div>
  );
}
