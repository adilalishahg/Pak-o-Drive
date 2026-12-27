'use client';

import React from 'react';
import { ProductActionsProps } from '@/types/product';
import { useProductActions } from '@/hooks/useProductActions';
import { ShimmerButton } from '../ui/ShimmerButton';

export const ProductActions: React.FC<ProductActionsProps> = ({ product, selectedVariant }) => {
  const {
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
    isInWishlist,
    toggleWishlist,
    handleAdd,
    handleBuyNow,
    handleWhatsApp,
    handleNativeShare,
    incrementQuantity,
    decrementQuantity,
  } = useProductActions({ product, selectedVariant });

  return (
    <div>
      {/* Quantity & Stock Urgency */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px', flexWrap: 'wrap', gap: '8px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <span style={{ fontSize: '0.84rem', fontWeight: 700, color: '#374151' }}>Quantity:</span>
          <div style={{
            display: 'flex', alignItems: 'center',
            border: '1.5px solid #e2e8f0', borderRadius: '8px', overflow: 'hidden', background: '#fff',
          }}>
            <button
              type="button"
              onClick={decrementQuantity}
              disabled={quantity <= 1 || outOfStock}
              style={{
                width: '44px', height: '44px', border: 'none', background: '#f8fafc',
                cursor: (quantity <= 1 || outOfStock) ? 'not-allowed' : 'pointer', fontSize: '1.1rem',
                color: '#334155', display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontWeight: 700,
              }}
              aria-label="Decrease quantity"
            >
              −
            </button>
            <span style={{ width: '42px', textAlign: 'center', fontWeight: 800, fontSize: '0.95rem', color: '#0f172a' }}>
              {outOfStock ? 0 : quantity}
            </span>
            <button
              type="button"
              onClick={incrementQuantity}
              disabled={(!isUnlimited && quantity >= stockLimit) || outOfStock}
              style={{
                width: '44px', height: '44px', border: 'none', background: '#f8fafc',
                cursor: ((!isUnlimited && quantity >= stockLimit) || outOfStock) ? 'not-allowed' : 'pointer', fontSize: '1.1rem',
                color: '#334155', display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontWeight: 700,
              }}
              aria-label="Increase quantity"
            >
              +
            </button>
          </div>
        </div>

        {!outOfStock && <span className="text-xs text-emerald-700 font-semibold">
          {stockLimit > 0 && stockLimit <= 5 ? `Only ${stockLimit} left` : 'In stock'}
        </span>}
      </div>

      {/* Main Action Buttons */}
      <div ref={actionsRef} style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        {/* Row 1: Dual Primary Actions (Add to Cart + Buy Now) */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
          {/* 1. Add to Cart Button */}
          <button
            type="button"
            onClick={handleAdd}
            disabled={outOfStock || added}
            className="product-card-btn"
            style={{
              border: '1.5px solid #0f172a',
              borderRadius: '10px',
              padding: '11px 12px',
              fontSize: '0.86rem',
              fontWeight: 700,
              width: '100%',
              cursor: outOfStock ? 'not-allowed' : 'pointer',
              opacity: outOfStock ? 0.6 : 1,
              background: added ? '#10b981' : '#fff',
              color: added ? '#fff' : '#0f172a',
              borderColor: added ? '#10b981' : '#0f172a',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px',
              transition: 'all 0.2s ease',
            }}
          >
            <i className={`fas ${added ? 'fa-check' : 'fa-shopping-bag'}`} />
            <span>{added ? 'Added!' : 'Add to Cart'}</span>
          </button>

          {/* 2. Direct Buy Now (COD) with Shimmer */}
          <ShimmerButton
            type="button"
            onClick={handleBuyNow}
            disabled={outOfStock}
            variant="primary"
            borderRadius="10px"
            style={{
              padding: '11px 12px',
              fontSize: '0.86rem',
              fontWeight: 800,
              width: '100%',
            }}
            icon={<i className="fas fa-bolt" />}
          >
            {outOfStock ? 'Out of Stock' : 'Buy Now'}
          </ShimmerButton>
        </div>

        {/* Row 2: WhatsApp 1-Click Order + Wishlist Heart */}
        <div style={{ display: 'flex', gap: '8px' }}>
          {/* 3. WhatsApp Direct Order Button with Shimmer */}
          <ShimmerButton
            type="button"
            onClick={handleWhatsApp}
            variant="whatsapp"
            borderRadius="10px"
            style={{
              padding: '11px 16px',
              fontSize: '0.86rem',
              fontWeight: 700,
              flex: 1,
            }}
            icon={<i className="fab fa-whatsapp" style={{ fontSize: '1.15rem' }} />}
          >
            Order via WhatsApp
          </ShimmerButton>

          {/* 4. Native Share Button (Attaches rich preview card on WhatsApp/Social) */}
          <button
            type="button"
            onClick={handleNativeShare}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              border: '1.5px solid #e2e8f0',
              borderRadius: '10px',
              padding: '10px 14px',
              width: '46px',
              flexShrink: 0,
              cursor: 'pointer',
              background: copied ? '#10b981' : '#fff',
              color: copied ? '#fff' : '#0284c7',
              borderColor: copied ? '#10b981' : '#e2e8f0',
              transition: 'all 0.2s',
              outline: 'none',
            }}
            title={copied ? 'Link Copied!' : 'Share with Photo on WhatsApp'}
            aria-label="Share product"
          >
            <i className={`fas ${copied ? 'fa-check' : 'fa-share-alt'}`} />
          </button>

          {/* Wishlist Button */}
          <button
            type="button"
            onClick={toggleWishlist}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              border: '1.5px solid #e2e8f0',
              borderRadius: '10px',
              padding: '10px 14px',
              width: '46px',
              flexShrink: 0,
              cursor: 'pointer',
              background: '#fff',
              color: isInWishlist ? '#ef4444' : '#64748b',
              transition: 'all 0.2s',
              outline: 'none',
            }}
            title="Save to Wishlist"
            aria-label="Wishlist"
          >
            <i className={isInWishlist ? 'fas fa-heart' : 'far fa-heart'} style={{ fontSize: '1.1rem' }} />
          </button>
        </div>
      </div>

      <button type="button" className="pd-inline-product-help mt-2 text-xs text-blue-700 underline"
        onClick={() => window.dispatchEvent(new Event('pakodrive:open-product-chat'))}>Need help? Chat with us</button>
      {showSticky && (
        <div className="pd-mobile-buy-bar" aria-label="Quick purchase">
          <div className="min-w-0 shrink-0">
            <span className="block text-[10px] text-slate-600 font-semibold">Total</span>
            <span className="block text-sm font-extrabold text-orange-700 whitespace-nowrap">Rs. {(finalPrice * quantity).toLocaleString()}</span>
          </div>
          <button type="button" className="pd-mobile-cart-btn" onClick={handleAdd} disabled={outOfStock || added}>
            {added ? 'Added!' : 'Add to cart'}
          </button>
          <button type="button" className="pd-mobile-buy-btn" onClick={handleBuyNow} disabled={outOfStock}>
            {outOfStock ? 'Out of stock' : 'Buy now'}
          </button>
        </div>
      )}
    </div>
  );
};
