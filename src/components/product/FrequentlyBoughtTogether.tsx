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
    <section className="rounded-xl border border-orange-200 bg-white p-3 sm:p-4">
      <h2 className="text-base font-bold text-slate-900 mb-1">Recommended together</h2>
      <p className="text-xs text-slate-600 mb-3">Add a related item at its listed price.</p>
      <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
        <div className="flex items-center gap-3 p-2.5">
          <OptimizedImage width={54} height={54} sizes="54px" src={selectedVariant?.image || currentProduct.image}
            alt={currentProduct.name} style={{ objectFit: 'contain', flexShrink: 0 }} />
          <div className="min-w-0 flex-1">
            <span className="text-xs text-slate-500">Current item</span>
            <p className="text-sm font-semibold break-words m-0">{currentProduct.name}{selectedVariant ? ` (${selectedVariant.name})` : ''}</p>
            <span className="text-sm font-bold text-orange-700">Rs. {(selectedVariant?.price ?? currentProduct.price).toLocaleString()}</span>
          </div>
        </div>
        <label className="flex items-center gap-3 p-2.5 cursor-pointer">
          <input type="checkbox" checked={includeCompanion} onChange={e => setIncludeCompanion(e.target.checked)}
            aria-label={`Include ${companionProduct.name}`} className="w-5 h-5 shrink-0 accent-orange-600" />
          <OptimizedImage width={54} height={54} sizes="54px" src={companionProduct.image} alt={companionProduct.name}
            style={{ objectFit: 'contain', flexShrink: 0 }} />
          <div className="min-w-0 flex-1">
            <span className="text-xs text-slate-500">Optional add-on</span>
            <p className="text-sm font-semibold break-words m-0">{companionProduct.name}</p>
            <span className="text-sm font-bold text-slate-700">Rs. {companionProduct.price.toLocaleString()}</span>
          </div>
        </label>
      </div>
      <Link href={`/product/${companionProduct.slug || companionProduct._id}`} className="inline-block mt-2 text-xs text-blue-700 underline">
        View add-on details
      </Link>
      <div className="mt-3 flex flex-wrap items-center gap-2 justify-between border-t border-slate-100 pt-3">
        <span className="text-sm text-slate-600">Total <strong className="text-base text-orange-700">Rs. {bundleFinalPrice.toLocaleString()}</strong></span>
        <button type="button" disabled={!canAdd || added} onClick={handleAddBundle}
          className="rounded-lg bg-orange-600 text-white font-bold text-sm px-4 py-2.5 min-h-11 disabled:opacity-50">
          {added ? 'Added!' : includeCompanion ? 'Add both to cart' : 'Add item to cart'}
        </button>
      </div>
    </section>
  );
};
