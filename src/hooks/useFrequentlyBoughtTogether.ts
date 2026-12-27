'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import { IProduct, IProductVariant } from '@/types';
import { useCart } from '@/context/CartContext';
import { chooseCompanion } from '@/lib/productDetailPresentation';

export interface UseFrequentlyBoughtTogetherProps {
  currentProduct: IProduct;
  selectedVariant?: IProductVariant;
}

export function useFrequentlyBoughtTogether({ currentProduct, selectedVariant }: UseFrequentlyBoughtTogetherProps) {
  const { addToCart } = useCart();
  const [companionProduct, setCompanionProduct] = useState<IProduct | null>(null);
  const [includeCompanion, setIncludeCompanion] = useState(false);
  const [loading, setLoading] = useState(true);
  const [added, setAdded] = useState(false);

  useEffect(() => {
    let isMounted = true;
    (async () => {
      try {
        setLoading(true);
        setCompanionProduct(null);
        setIncludeCompanion(false);
        if (!currentProduct.subcategory) return;
        const res = await fetch(`/api/products?category=${encodeURIComponent(currentProduct.subcategory)}&limit=100&view=cards`);
        const data = await res.json();
        if (isMounted && data.success && Array.isArray(data.data)) {
          setCompanionProduct(chooseCompanion(currentProduct, data.data));
        }
      } catch (err) {
        console.error('Failed to load bundle product:', err);
      } finally {
        if (isMounted) setLoading(false);
      }
    })();
    return () => {
      isMounted = false;
    };
  }, [currentProduct._id, currentProduct.subcategory, currentProduct.name]);

  const rawTotal = useMemo(() => {
    const mainPrice = selectedVariant?.price ?? currentProduct.price;
    const compPrice = includeCompanion && companionProduct ? companionProduct.price : 0;
    return mainPrice + compPrice;
  }, [currentProduct.price, selectedVariant, companionProduct, includeCompanion]);

  const discountSavings = 0;
  const bundleFinalPrice = rawTotal;
  const canAdd = (!currentProduct.variants?.length || !!selectedVariant) && (selectedVariant?.stock ?? currentProduct.stock) !== 0;

  const handleAddBundle = useCallback(() => {
    if (!canAdd) return;
    addToCart(currentProduct, 1, selectedVariant);
    // Add companion if selected
    if (includeCompanion && companionProduct) {
      addToCart(companionProduct, 1);
    }
    setAdded(true);
    setTimeout(() => setAdded(false), 2500);
  }, [addToCart, currentProduct, selectedVariant, canAdd, includeCompanion, companionProduct]);

  return {
    companionProduct,
    includeCompanion,
    setIncludeCompanion,
    loading,
    added,
    rawTotal,
    discountSavings,
    bundleFinalPrice,
    handleAddBundle,
    canAdd,
  };
}
