'use client';

import React from 'react';
import Link from 'next/link';
import { OptimizedImage } from '@/components/common/OptimizedImage';
import { IProduct, IProductVariant } from '@/types';
import { useFrequentlyBoughtTogether } from '@/hooks/useFrequentlyBoughtTogether';

export interface FrequentlyBoughtTogetherProps {
  currentProduct: IProduct;
  selectedVariant?: IProductVariant;
}

export const FrequentlyBoughtTogether: React.FC<FrequentlyBoughtTogetherProps> = ({ currentProduct, selectedVariant }) => {
  const {
    companionProduct,
    includeCompanion,
    setIncludeCompanion,
    loading,
    added,
    bundleFinalPrice,
    handleAddBundle,
    canAdd,
  } = useFrequentlyBoughtTogether({ currentProduct, selectedVariant });

  if (loading || !companionProduct) return null;

  return (
    <section className="pd-pair-panel" aria-labelledby="pd-pair-title">
      <h2 id="pd-pair-title" className="pd-section-title">Recommended together</h2>
      <p className="pd-section-subtitle">Optional accessory · listed prices</p>
      <div className="pd-pair-list">
        <div className="pd-pair-row">
          <OptimizedImage width={54} height={54} sizes="54px" src={selectedVariant?.image || currentProduct.image}
            alt={currentProduct.name} className="pd-pair-image" />
          <div className="pd-pair-copy">
            <span className="pd-pair-caption">Current item</span>
            <p>{currentProduct.name}{selectedVariant ? ` (${selectedVariant.name})` : ''}</p>
            <strong>Rs. {(selectedVariant?.price ?? currentProduct.price).toLocaleString()}</strong>
          </div>
        </div>
        <label className="pd-pair-row pd-pair-option">
          <OptimizedImage width={54} height={54} sizes="54px" src={companionProduct.image} alt={companionProduct.name}
            className="pd-pair-image" />
          <div className="pd-pair-copy">
            <span className="pd-pair-caption">Optional add-on</span>
            <p>{companionProduct.name}</p>
            <strong>Rs. {companionProduct.price.toLocaleString()}</strong>
          </div>
          <input type="checkbox" checked={includeCompanion} onChange={e => setIncludeCompanion(e.target.checked)}
            aria-label={`Include ${companionProduct.name}`} className="pd-pair-checkbox" />
        </label>
      </div>
      <Link href={`/product/${companionProduct.slug || companionProduct._id}`} className="pd-pair-details">
        View add-on details
      </Link>
      <div className="pd-pair-total">
        <span>Total <strong>Rs. {bundleFinalPrice.toLocaleString()}</strong></span>
        <button type="button" disabled={!canAdd || added} onClick={handleAddBundle} className="pd-pair-cta">
          {added ? 'Added!' : includeCompanion ? 'Add both to cart' : 'Add item to cart'}
        </button>
      </div>
    </section>
  );
};
