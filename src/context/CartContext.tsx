'use client';

import React, { createContext, useContext, useState, useEffect } from 'react';
import { IProduct, ICartItem, IProductVariant } from '../types';
import { logInteraction } from '../components/common/AnalyticsTracker';
import { readSavedDeliveryProfile } from '@/lib/commerce/savedDeliveryProfile';

interface CartContextType {
  cart: ICartItem[];
  addToCart: (product: IProduct, quantity?: number, variant?: IProductVariant) => void;
  removeFromCart: (productId: string, variantId?: string) => void;
  updateQuantity: (productId: string, quantity: number, variantId?: string) => void;
  clearCart: () => void;
  cartCount: number;
  cartTotal: number;
  isHydrated: boolean;
}

const CartContext = createContext<CartContextType | undefined>(undefined);

export const CartProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [cart, setCart] = useState<ICartItem[]>([]);
  const [isHydrated, setIsHydrated] = useState(false);

  // Storage may be unavailable on privacy-restricted browsers; keep in-memory cart usable.
  // Clean up expired or legacy auto-saved delivery details on storefront visits as well.
  useEffect(() => {
    const cleanSavedDetails = () => { try { readSavedDeliveryProfile(window.localStorage); } catch {} };
    cleanSavedDetails();
    window.addEventListener('focus', cleanSavedDetails);
    try {
      const storedCart = localStorage.getItem('pakodrive_cart');
      if (storedCart) {
        const parsed = JSON.parse(storedCart);
        if (Array.isArray(parsed)) setCart(parsed);
      }
    } catch { /* Storage blocked/malformed; the cart still works in memory. */ }
    setIsHydrated(true);
    return () => window.removeEventListener('focus', cleanSavedDetails);
  }, []);

  useEffect(() => {
    if (isHydrated) {
      try { localStorage.setItem('pakodrive_cart', JSON.stringify(cart)); } catch {}
    }
  }, [cart, isHydrated]);

  const addToCart = (product: IProduct, quantity = 1, variant?: IProductVariant) => {
    if (!product._id) return;

    const finalPrice = variant ? variant.price : product.price;

    // Guard: logInteraction uses window/sessionStorage — skip during SSR
    if (typeof window !== 'undefined') {
      logInteraction('add_to_cart', window.location.pathname, {
        productId: product._id,
        name: product.name,
        variantName: variant?.name,
        price: finalPrice,
        quantity,
      });
    }

    setCart((prevCart) => {
      const existingItemIndex = prevCart.findIndex(
        (item) => item.product._id === product._id && item.variant?._id === variant?._id
      );
      if (existingItemIndex > -1) {
        const newCart = [...prevCart];
        newCart[existingItemIndex].quantity += quantity;
        return newCart;
      }
      return [...prevCart, { product, quantity, variant }];
    });
  };

  const isItemMatch = (itemProd: IProduct, targetId: string) => {
    if (!itemProd || !targetId) return false;
    const rawId = itemProd._id ? String(itemProd._id) : '';
    const slug = (itemProd as any).slug ? String((itemProd as any).slug) : '';
    return rawId === targetId || slug === targetId;
  };

  const removeFromCart = (productId: string, variantId?: string) => {
    const targetVariantId = variantId || undefined;
    setCart((prevCart) =>
      prevCart.filter((item) => {
        const itemVariantId = item.variant?._id || undefined;
        const matchesProduct = isItemMatch(item.product, productId);
        return !(matchesProduct && itemVariantId === targetVariantId);
      })
    );
  };

  const updateQuantity = (productId: string, quantity: number, variantId?: string) => {
    const targetVariantId = variantId || undefined;
    if (quantity <= 0) {
      removeFromCart(productId, targetVariantId);
      return;
    }
    setCart((prevCart) =>
      prevCart.map((item) => {
        const itemVariantId = item.variant?._id || undefined;
        const matchesProduct = isItemMatch(item.product, productId);
        return matchesProduct && itemVariantId === targetVariantId
          ? { ...item, quantity }
          : item;
      })
    );
  };

  const clearCart = () => {
    setCart([]);
  };

  const cartCount = cart.reduce((total, item) => total + item.quantity, 0);
  const cartTotal = cart.reduce((total, item) => {
    const price = item.variant ? item.variant.price : item.product.price;
    return total + price * item.quantity;
  }, 0);

  return (
    <CartContext.Provider
      value={{
        cart,
        addToCart,
        removeFromCart,
        updateQuantity,
        clearCart,
        cartCount,
        cartTotal,
        isHydrated,
      }}
    >
      {children}
    </CartContext.Provider>
  );
};

export const useCart = () => {
  const context = useContext(CartContext);
  if (context === undefined) {
    throw new Error('useCart must be used within a CartProvider');
  }
  return context;
};
