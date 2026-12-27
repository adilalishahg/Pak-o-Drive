'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useCart } from '../context/CartContext';
import { useWishlist } from '../context/WishlistContext';
import { IProduct, IProductVariant } from '../types';

import { useSmoothScroll } from '../components/common/SmoothScrollProvider';

export interface UseProductActionsProps {
  product: IProduct;
  selectedVariant?: IProductVariant;
}

export function useProductActions({ product, selectedVariant }: UseProductActionsProps) {
  const router = useRouter();
  const { lenis } = useSmoothScroll();
  const { addToCart, cartCount } = useCart();
  const { toggleWishlist, isInWishlist } = useWishlist();
  const [quantity, setQuantity] = useState(1);
  const [added, setAdded] = useState(false);
  const [showSticky, setShowSticky] = useState(false);
  const [copied, setCopied] = useState(false);
  const actionsRef = useRef<HTMLDivElement>(null);

  const whatsappNumber = process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || '+923218827748';
  const stockLimit = selectedVariant !== undefined ? selectedVariant.stock : product.stock;
  const outOfStock = stockLimit === 0;
  const isUnlimited = stockLimit < 0;
  const finalPrice = selectedVariant ? selectedVariant.price : product.price;

  // Reset quantity to 1 if the selected variant changes
  useEffect(() => {
    setQuantity(1);
  }, [selectedVariant]);

  // Avoid a duplicate sticky CTA until the main actions have scrolled offscreen.
  useEffect(() => {
    const target = actionsRef.current;
    if (!target) return;
    const update = () => setShowSticky(target.getBoundingClientRect().bottom < 80);
    update();
    const observer = new IntersectionObserver(update, { rootMargin: '-80px 0px 0px 0px' });
    observer.observe(target);
    window.addEventListener('scroll', update, { passive: true });
    if (lenis) lenis.on('scroll', update);
    return () => {
      observer.disconnect();
      window.removeEventListener('scroll', update);
      if (lenis) lenis.off('scroll', update);
    };
  }, [lenis]);

  const handleAdd = useCallback(() => {
    if (outOfStock) return;
    addToCart(product, quantity, selectedVariant);
    setAdded(true);
    setTimeout(() => setAdded(false), 1500);
  }, [addToCart, product, quantity, selectedVariant, outOfStock]);

  const handleBuyNow = useCallback(() => {
    if (outOfStock) return;
    addToCart(product, quantity, selectedVariant);
    router.push('/checkout');
  }, [addToCart, product, quantity, selectedVariant, router, outOfStock]);

  const handleWhatsApp = useCallback(() => {
    const url = typeof window !== 'undefined' ? window.location.href : '';
    const displayName = selectedVariant ? `${product.name} (${selectedVariant.name})` : product.name;
    const text = encodeURIComponent(
      `السلام علیکم! Mujhe yeh product order karna hai:\n\n*Product:* ${displayName}\n*Price:* Rs. ${finalPrice.toLocaleString()} (Cash On Delivery)\n\nDelivery Address aur details share kar raha hoon.\n\n${url}`
    );
    window.open(`https://wa.me/${whatsappNumber.replace('+', '')}?text=${text}`, '_blank');
  }, [selectedVariant, product.name, finalPrice, whatsappNumber]);

  const handleNativeShare = useCallback(async () => {
    const url = typeof window !== 'undefined' ? window.location.href : '';
    const displayName = selectedVariant ? `${product.name} (${selectedVariant.name})` : product.name;
    const shareData = {
      title: `${displayName} — Pak-o-Drive`,
      text: `${displayName} (Rs. ${finalPrice.toLocaleString()})\nOrder Online on Pak-o-Drive:`,
      url,
    };

    if (typeof navigator !== 'undefined' && navigator.share && navigator.canShare && navigator.canShare(shareData)) {
      try {
        await navigator.share(shareData);
      } catch {
        // User cancelled native share
      }
    } else {
      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        await navigator.clipboard.writeText(`${shareData.text}\n\n${url}`);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }
    }
  }, [selectedVariant, product.name, finalPrice]);

  const incrementQuantity = useCallback(() => {
    setQuantity((q) => (!isUnlimited ? Math.min(stockLimit, q + 1) : q + 1));
  }, [isUnlimited, stockLimit]);

  const decrementQuantity = useCallback(() => {
    setQuantity((q) => Math.max(1, q - 1));
  }, []);

  return {
    actionsRef,
    quantity,
    added,
    showSticky,
    copied,
    stockLimit,
    outOfStock,
    isUnlimited,
    finalPrice,
    cartCount,
    isInWishlist: isInWishlist(product._id || ''),
    toggleWishlist: () => toggleWishlist(product._id || ''),
    handleAdd,
    handleBuyNow,
    handleWhatsApp,
    handleNativeShare,
    incrementQuantity,
    decrementQuantity,
  };
}
