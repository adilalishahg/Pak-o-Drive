'use client';

import React from 'react';
import dynamic from 'next/dynamic';
import { OptimizedImage } from '../common/OptimizedImage';
import { ProductImageGalleryProps } from '@/types/product';
import { useProductImageGallery } from '@/hooks/useProductImageGallery';

// Lazy-load Fullscreen Lightbox to reduce initial mobile JS bundle size
const ProductLightboxModal = dynamic(
  () => import('./ProductLightboxModal').then((m) => m.ProductLightboxModal),
  { ssr: false }
);

/**
 * ProductImageGallery - Pure Presentational View
 * Zero Logic in UI (Rule 8) + 100% Uncropped Media Presentation (Rule 3).
 * Optimized with Instant DOM Pre-rendered Layers for 0ms Thumbnail Switching.
 */
export const ProductImageGallery: React.FC<ProductImageGalleryProps> = ({
  image,
  images,
  name,
  imageAltByUrl = {},
  video,
  showVideoOnFront,
}) => {
  const {
    mediaItems,
    activeItem,
    thumbnailErrors,
    isDesktopZoomed,
    zoomOrigin,
    containerRef,
    videoRef,
    isLightboxOpen,
    lightboxIndex,
    isLightboxZoomed,
    isImage,
    handleSelectMedia,
    handleThumbnailError,
    handleMainImageError,
    handleMouseMove,
    handleMouseEnter,
    handleMouseLeave,
    openLightbox,
    closeLightbox,
    handleNextMedia,
    handlePrevMedia,
    toggleLightboxZoom,
    handleLightboxTouchStart,
    handleLightboxTouchEnd,
    setLightboxIndex,
    setIsLightboxZoomed,
  } = useProductImageGallery({
    image,
    images,
    video,
    showVideoOnFront,
  });

  const touchStart = React.useRef<{ x: number; y: number } | null>(null);
  const suppressClick = React.useRef(false);
  const activeIndex = mediaItems.findIndex(item => item.url === activeItem.url);
  const selectOffset = (offset: number) => {
    const index = (activeIndex + offset + mediaItems.length) % mediaItems.length;
    handleSelectMedia(mediaItems[index]);
  };

  return (
    <div style={{ width: '100%', position: 'relative' }}>
      {/* ── Main Stage: 100% Clean Crisp White Uncropped Container ── */}
      <div
        ref={containerRef}
        onMouseEnter={isImage ? handleMouseEnter : undefined}
        onMouseLeave={isImage ? handleMouseLeave : undefined}
        onMouseMove={isImage ? handleMouseMove : undefined}
        onTouchStart={e => {
          suppressClick.current = false;
          touchStart.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
        }}
        onTouchEnd={e => {
          if (!touchStart.current || !isImage) return;
          const dx = e.changedTouches[0].clientX - touchStart.current.x;
          const dy = e.changedTouches[0].clientY - touchStart.current.y;
          if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.3) {
            suppressClick.current = true;
            selectOffset(dx < 0 ? 1 : -1);
          }
          touchStart.current = null;
        }}
        onClick={() => {
          if (suppressClick.current) { suppressClick.current = false; return; }
          if (isImage) openLightbox();
        }}
        style={{
          position: 'relative',
          width: '100%',
          aspectRatio: '1 / 1',
          background: '#ffffff',
          overflow: 'hidden',
          cursor: isImage ? 'zoom-in' : 'default',
          userSelect: 'none',
          touchAction: 'pan-y',
        }}
      >
        {/* Only the selected image requests a full-size resource. Gallery thumbnails stay available. */}
        {mediaItems.map((item, idx) => {
          const isItemActive = activeItem.url === item.url;
          if (!isItemActive) return null;
          if (item.type === 'video') {
            return isItemActive ? (
              <video
                key={idx}
                ref={videoRef}
                src={item.url}
                autoPlay
                loop
                muted
                playsInline
                controls
                style={{
                  position: 'absolute',
                  inset: 0,
                  width: '100%',
                  height: '100%',
                  objectFit: 'contain',
                  padding: '8px',
                  zIndex: 2,
                }}
              />
            ) : null;
          }

          return (
            <div
              key={idx}
              style={{
                position: 'absolute',
                inset: 0,
                opacity: isItemActive ? 1 : 0,
                transition: 'opacity 0.12s ease-in-out',
                pointerEvents: isItemActive ? 'auto' : 'none',
                zIndex: isItemActive ? 2 : 1,
              }}
            >
              <OptimizedImage
                src={item.url}
                alt={imageAltByUrl[item.url] || `${name} - View ${idx + 1}`}
                fill
                sizes="(max-width: 768px) 100vw, 50vw"
                priority={idx === 0}
                loading="eager"
                fetchPriority="high"
                style={{
                  objectFit: 'contain',
                  padding: '6px',
                  transition: isDesktopZoomed && isItemActive ? 'none' : 'transform 0.2s ease',
                  transform: isDesktopZoomed && isItemActive ? 'scale(1.8)' : 'scale(1)',
                  transformOrigin: isDesktopZoomed ? `${zoomOrigin.x}% ${zoomOrigin.y}%` : '50% 50%',
                  pointerEvents: 'none',
                }}
                onError={handleMainImageError}
                draggable={false}
              />
            </div>
          );
        })}

        {mediaItems.length > 1 && (
          <span className="absolute left-2 bottom-2 z-[5] rounded-full bg-slate-900/75 text-white px-2 py-1 text-xs">
            {activeIndex + 1} / {mediaItems.length}
          </span>
        )}
        {/* Zoom Button Trigger (Mobile & Desktop) */}
        {isImage && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              openLightbox();
            }}
            style={{
              position: 'absolute',
              bottom: '12px',
              right: '12px',
              background: 'rgba(15, 23, 42, 0.8)',
              color: '#ffffff',
              border: 'none',
              borderRadius: '20px',
              padding: '6px 14px',
              fontSize: '0.72rem',
              fontWeight: 700,
              backdropFilter: 'blur(8px)',
              cursor: 'pointer',
              zIndex: 5,
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
              transition: 'all 0.15s ease',
            }}
            aria-label="Open Fullscreen HD Zoom"
          >
            <i className="fas fa-expand-arrows-alt" style={{ fontSize: '11px' }} />
            <span>Tap to Zoom</span>
          </button>
        )}
      </div>

      {/* ── Thumbnails Strip ── */}
      {mediaItems.length > 1 && (
        <div
          style={{
            display: 'flex',
            gap: '8px',
            padding: '6px 8px',
            overflowX: 'auto',
            background: '#ffffff',
            borderTop: '1px solid #f1f5f9',
            scrollbarWidth: 'none',
          }}
        >
          {mediaItems.map((item, idx) => {
            const isActive = activeItem.url === item.url;
            return (
              <button
                key={idx}
                onClick={() => handleSelectMedia(item)}
                type="button"
                aria-label={`View media ${idx + 1}`}
                aria-pressed={isActive}
                style={{
                  width: '60px',
                  height: '60px',
                  flexShrink: 0,
                  border: isActive ? '2px solid var(--pd-primary, #ea580c)' : '1px solid #e2e8f0',
                  borderRadius: '10px',
                  background: '#ffffff',
                  padding: 0,
                  cursor: 'pointer',
                  overflow: 'hidden',
                  position: 'relative',
                  transition: 'all 0.15s ease',
                  outline: 'none',
                  boxShadow: isActive ? '0 0 0 1px var(--pd-primary, #ea580c)' : 'none',
                }}
              >
                {item.type === 'video' ? (
                  <div
                    style={{
                      width: '100%',
                      height: '100%',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'center',
                      background: '#f8fafc',
                      color: '#475569',
                    }}
                  >
                    <i className="fas fa-play" style={{ fontSize: '14px', color: 'var(--pd-primary, #ea580c)' }} />
                    <span style={{ fontSize: '8px', fontWeight: 800, marginTop: '2px' }}>VIDEO</span>
                  </div>
                ) : (
                  <OptimizedImage
                    src={thumbnailErrors[idx] ? '/img/product-placeholder.png' : item.url}
                    alt={imageAltByUrl[item.url] || `${name} thumbnail ${idx + 1}`}
                    fill
                    sizes="60px"
                    loading="eager"
                    style={{ objectFit: 'contain', padding: '4px' }}
                    onError={() => handleThumbnailError(idx)}
                  />
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* ── Fullscreen HD Lightbox Modal (Dynamically Imported) ── */}
      {isLightboxOpen && (
        <ProductLightboxModal
          isOpen={isLightboxOpen}
          onClose={closeLightbox}
          name={name}
          imageAltByUrl={imageAltByUrl}
          mediaItems={mediaItems}
          currentIndex={lightboxIndex}
          isZoomed={isLightboxZoomed}
          onToggleZoom={toggleLightboxZoom}
          onPrev={handlePrevMedia}
          onNext={handleNextMedia}
          onSelectIndex={(idx) => {
            setLightboxIndex(idx);
            setIsLightboxZoomed(false);
          }}
          onTouchStart={handleLightboxTouchStart}
          onTouchEnd={handleLightboxTouchEnd}
        />
      )}
    </div>
  );
};

export default ProductImageGallery;
