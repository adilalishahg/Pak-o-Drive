'use client';

import React from 'react';
import Link from 'next/link';
import { IProduct } from '@/types';
import { HeroSlide } from '@/types/common';
import { SiteTheme } from '@/types/theme';
import { HeroSlider } from '@/components/common/HeroSlider';
import { ProductCardAuto } from '@/components/product/ProductCardAuto';
import { HomeServicesSection } from './HomeServicesSection';
import { HomeOfferBanners } from './HomeOfferBanners';
import { HomeCampaignOfferBanner } from './HomeCampaignOfferBanner';
import { HomeStatsSection } from './HomeStatsSection';
import { ThemeIcon } from '@/components/common/ThemeIcon';
import { ProductTabKey, CategorySection } from '@/hooks/useHomePage';
import { CategoryProductsBlock } from './CategoryProductsBlock';
import { HomeCleanCategoryStrip } from './HomeCleanCategoryStrip';
import { Marquee } from '@/components/ui/Marquee';
import { SpotlightCard } from '@/components/ui/SpotlightCard';
import { Megaphone } from 'lucide-react';
import { storefrontAnnouncement } from '@/lib/storefrontTrustCopy';

export interface HomeModernLayoutProps {
  theme: SiteTheme;
  isModernGreen: boolean;
  isCleanWhite: boolean;
  hs: any;
  dynamicHeroSlides: HeroSlide[];
  dynamicOffers: any[];
  activeTab: ProductTabKey;
  setActiveTab: (tab: ProductTabKey) => void;
  filteredProducts: IProduct[];
  tabs: { key: ProductTabKey; label: string }[];
  sliderConfig?: {
    autoPlayMs: number;
    autoPlayEnabled: boolean;
    showArrows: boolean;
    showDots: boolean;
    sliderEngine: 'classic' | 'smooothy' | string;
  };
  categorySections?: CategorySection[];
  cats?: any[];
  products?: IProduct[];
}

export const HomeModernLayout: React.FC<HomeModernLayoutProps> = ({
  theme,
  isModernGreen,
  isCleanWhite,
  hs,
  dynamicHeroSlides,
  dynamicOffers,
  activeTab,
  setActiveTab,
  filteredProducts,
  tabs,
  sliderConfig,
  categorySections,
  cats = [],
  products = [],
}) => {
  const autoPlayMs = sliderConfig?.autoPlayMs ?? 5000;
  const autoPlayEnabled = sliderConfig?.autoPlayEnabled ?? true;
  const showArrows = sliderConfig?.showArrows ?? true;
  const showDots = sliderConfig?.showDots ?? true;
  const sliderEngine = (sliderConfig?.sliderEngine as 'classic' | 'smooothy') || 'smooothy';

  return (
    <div className={isModernGreen ? '' : 'bg-white'}>
      {/* ── Announcement Bar with Infinite Marquee ── */}
      {theme.announcementBarEnabled && (
        <div className="announcement-bar text-white text-center py-2 px-2 overflow-hidden">
          <Marquee speed={32} gap="3.5rem" fadeEdges={false} pauseOnHover>
            <span className="announcement-inner d-inline-flex items-center gap-2">
              <Megaphone className="w-4 h-4 text-amber-400 shrink-0" />
              <span className="leading-normal py-0.5">{storefrontAnnouncement(theme.announcementBarText)}</span>
            </span>
          </Marquee>
        </div>
      )}

      {/* ── Hero Slider ───────────────────────────────── */}
      <section aria-label="Featured Products Carousel">
        <div className="container-fluid px-0">
          <HeroSlider
            slides={dynamicHeroSlides}
            autoPlayMs={autoPlayMs}
            autoPlayEnabled={autoPlayEnabled}
            showArrows={showArrows}
            showDots={showDots}
            engine={sliderEngine}
          />
        </div>
      </section>

      {/* ── High-Conversion Trust & Delivery Infinite Marquee Strip ── */}
      <div
        className="py-2 border-bottom"
        style={{
          background: isModernGreen ? '#0d231d' : '#0f172a',
          color: '#ffffff',
          borderColor: 'rgba(255,255,255,0.08)',
        }}
      >
        <Marquee speed={28} gap="2.5rem" pauseOnHover>
          <div className="d-flex align-items-center gap-2" style={{ fontSize: '0.78rem', fontWeight: 600 }}>
            <span style={{ color: '#22c55e' }}>●</span>
            <span>🇵🇰 Cash on Delivery (COD) Nationwide</span>
          </div>
          <div className="d-flex align-items-center gap-2" style={{ fontSize: '0.78rem', fontWeight: 600 }}>
            <span style={{ color: '#f97316' }}>★</span>
            <span>100% Genuine Car Parts & Accessories</span>
          </div>
          <div className="d-flex align-items-center gap-2" style={{ fontSize: '0.78rem', fontWeight: 600 }}>
            <span style={{ color: '#38bdf8' }}>⚡</span>
            <span>Fast Dispatch via TCS / Trax Express</span>
          </div>
          <div className="d-flex align-items-center gap-2" style={{ fontSize: '0.78rem', fontWeight: 600 }}>
            <span style={{ color: '#a855f7' }}>🛡️</span>
            <span>Inspect Before You Pay Guarantee</span>
          </div>
          <div className="d-flex align-items-center gap-2" style={{ fontSize: '0.78rem', fontWeight: 600 }}>
            <span style={{ color: '#22c55e' }}>💬</span>
            <span>24/7 WhatsApp Order & Support Desk</span>
          </div>
        </Marquee>
      </div>

      {/* ── AutoStore Clean Category Icons Strip ───────────── */}
      <HomeCleanCategoryStrip
        categories={cats}
        products={products}
        primaryColor={theme.primaryColor || '#ea580c'}
      />

      {/* ── Placement Hook: Below Hero Slider ─────────────── */}
      <HomeCampaignOfferBanner placementFilter="below_slider" />

      {/* ══════════════════════════════════════════════
          CATEGORY SECTIONS — PriceOye style with Pak-o-Drive Design
          Organized by Main Parent Categories
      ══════════════════════════════════════════════ */}
      {categorySections && categorySections.length > 0 ? (
        <section className={`${(isModernGreen || isCleanWhite) ? '' : 'bg-white'} py-3 py-lg-4`} aria-label="Products by Category">
          <div style={{ padding: '0 8px' }}>
            <CategoryProductsBlock
              sections={categorySections}
              theme={theme}
              isCleanWhite={isCleanWhite}
              isModernGreen={isModernGreen}
            />
          </div>
        </section>
      ) : (
        <section className={`${(isModernGreen || isCleanWhite) ? '' : 'bg-white'} py-3 py-lg-4`} aria-label="Our Products">
          <div style={{ padding: '0 8px' }}>
            {/* Section header */}
            <div className="mb-3">
              <div className="d-flex align-items-center justify-content-between mb-3">
                <div>
                  <p className="text-uppercase fw-bold mb-1" style={{ fontSize: '0.72rem', letterSpacing: '2px', color: isModernGreen ? '#0d231d' : (isCleanWhite ? '#2563eb' : 'var(--pd-primary-dark, #c2410c)') }}>
                    Handpicked For You
                  </p>
                  <h2 className="fw-bold text-dark mb-0" style={{ fontSize: 'clamp(1.3rem, 3vw, 2rem)', letterSpacing: '-0.3px', color: isModernGreen ? '#0d231d !important' : (isCleanWhite ? '#1e293b !important' : 'inherit') }}>
                    Our Products
                  </h2>
                </div>
                <Link href="/shop" className="d-none d-md-inline-flex align-items-center gap-1 text-decoration-none fw-semibold"
                  style={{ fontSize: '0.85rem', color: isModernGreen ? '#d4af37' : (isCleanWhite ? '#2563eb' : 'var(--pd-primary)'), whiteSpace: 'nowrap' }}>
                  View All
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <line x1="5" y1="12" x2="19" y2="12" /><polyline points="12 5 19 12 12 19" />
                  </svg>
                </Link>
              </div>
              {/* Tabs ── */}
              <div style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch', scrollbarWidth: 'none' }}>
                <div className="d-flex gap-2" style={{ flexWrap: 'nowrap', paddingBottom: '4px', minWidth: 'max-content' }}>
                  {tabs.map(t => (
                    <button
                      key={t.key}
                      onClick={() => setActiveTab(t.key)}
                      className={`tab-btn rounded-pill border-0 ${activeTab === t.key ? 'active' : ((isModernGreen || isCleanWhite) ? '' : 'bg-light text-dark')}`}
                      style={{ fontSize: '0.82rem', padding: '8px 18px', whiteSpace: 'nowrap', flexShrink: 0 }}
                      aria-pressed={activeTab === t.key}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Grid */}
            {filteredProducts.length === 0 ? (
              <div className="text-center py-5 bg-light rounded-4 my-3">
                <i className="fas fa-box-open fa-3x text-muted mb-3 d-block" />
                <p className="text-muted fw-semibold mb-3">No products found in &quot;{tabs.find(t => t.key === activeTab)?.label}&quot;.</p>
                <button
                  type="button"
                  onClick={() => setActiveTab('all')}
                  className="btn btn-sm btn-outline-primary rounded-pill px-3 py-1.5"
                >
                  Show All Products
                </button>
              </div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '10px' }}
                className="products-grid">
                <style>{`
                  @media (min-width: 768px) { .products-grid { grid-template-columns: repeat(3, 1fr) !important; } }
                  @media (min-width: 992px) { .products-grid { grid-template-columns: repeat(4, 1fr) !important; } }
                  @media (min-width: 1400px) { .products-grid { grid-template-columns: repeat(5, 1fr) !important; gap: 14px !important; } }
                `}</style>
                {filteredProducts.map((prod, idx) => (
                  <div
                    key={prod._id}
                    className="product-card-anim"
                    style={{ animationDelay: `${Math.min(idx * 0.04, 0.4)}s` }}
                  >
                    <ProductCardAuto product={prod} />
                  </div>
                ))}
              </div>
            )}

            {/* View all */}
            {filteredProducts.length > 0 && (
              <div className="text-center mt-4 py-2">
                <Link
                  href="/shop"
                  className="btn-gradient"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '8px',
                    textDecoration: 'none',
                    padding: '11px 28px',
                    borderRadius: '6px',
                    fontWeight: 700,
                    fontSize: '0.88rem',
                    whiteSpace: 'nowrap',
                    lineHeight: 'normal',
                  }}
                >
                  View All Products
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
                    <line x1="5" y1="12" x2="19" y2="12" /><polyline points="12 5 19 12 12 19" />
                  </svg>
                </Link>
              </div>
            )}
          </div>
        </section>
      )}

      {/* ── Services Strip ───────────────────────────────── */}
      <HomeServicesSection />

      {/* ── Multi-Product Hybrid Campaign (Middle Promotions Placement) ─ */}
      <HomeCampaignOfferBanner placementFilter="middle_promotions" />

      {/* ── Offer Banners ────────────────────────────────── */}
      <HomeOfferBanners offers={dynamicOffers} />

      {/* ── Stats Counter Strip ──────────────────────────── */}
      <HomeStatsSection />

      {/* ── Placement Hook: Before Why Choose Us ─────────── */}
      <HomeCampaignOfferBanner placementFilter="before_why_us" />

      {/* ── Why Choose Us ────────────────────────────────── */}
      <section
        className="container-fluid py-5"
        style={{
          background: isModernGreen
            ? 'linear-gradient(135deg, #f0ede4 0%, #f7f5ed 100%)'
            : (isCleanWhite ? '#f8fafc' : 'linear-gradient(135deg, color-mix(in srgb, var(--pd-primary) 8%, #fff) 0%, #fffbf5 100%)')
        }}
        aria-label="Why Choose PAKODRIVE"
      >
        <div className="container text-center">
          <p className="text-uppercase text-muted fw-semibold mb-2" style={{ fontSize: '0.78rem', letterSpacing: '2px', color: isModernGreen ? '#0d231d' : (isCleanWhite ? theme.primaryColor : '') }}>Why Us?</p>
          <h2 className="section-title fw-bold text-dark mb-5 d-inline-block" style={{ color: isModernGreen ? '#0d231d !important' : (isCleanWhite ? '#1e293b !important' : '') }}>Why Choose PAKODRIVE</h2>
          <div className="row g-4 mt-2">
            {[
              {
                icon: 'sync',
                title: 'Return & Replacement Support',
                desc: 'Check eligibility, the return window and how to request assistance.',
                href: '/return-policy',
              },
              {
                icon: 'shipping',
                title: 'Free Local Delivery',
                desc: 'Free delivery in Rawalpindi and Islamabad. Other cities have zone-based rates and order-value discounts, shown at checkout.',
              },
              {
                icon: 'shield',
                title: 'Flexible Payment Options',
                desc: 'View available Cash on Delivery and mobile wallet options during checkout.',
              },
              {
                icon: 'star',
                title: 'Product & Fitment Support',
                desc: 'See product details and contact our team if you need help choosing the right accessory.',
              },
            ].map((box, i) => (
              <div key={i} className="col-md-6 col-lg-3 animate-on-scroll">
                <SpotlightCard
                  spotlightColor={isModernGreen ? 'rgba(212, 175, 55, 0.16)' : 'rgba(234, 88, 12, 0.14)'}
                  borderColor={isModernGreen ? 'rgba(212, 175, 55, 0.4)' : 'rgba(234, 88, 12, 0.35)'}
                  className="rounded-4 border bg-white h-100 shadow-sm"
                >
                  <div className="why-us-card p-4 h-100 text-center">
                    <div
                      className="why-us-icon-container rounded-circle d-flex align-items-center justify-content-center mx-auto mb-3"
                      style={{
                        width: '64px',
                        height: '64px',
                        background: isModernGreen
                          ? 'rgba(212, 175, 55, 0.15)'
                          : (isCleanWhite ? 'rgba(37, 99, 235, 0.1)' : 'rgba(234, 88, 12, 0.1)'),
                        color: isModernGreen
                          ? '#d4af37'
                          : (isCleanWhite ? (theme.primaryColor || '#2563eb') : 'var(--pd-primary)'),
                        border: isModernGreen
                          ? '1px solid rgba(212, 175, 55, 0.3)'
                          : '1px solid rgba(234, 88, 12, 0.2)',
                      }}
                    >
                      <ThemeIcon name={box.icon} style={{ fontSize: '24px' }} />
                    </div>
                    <h3 className="fw-bold mb-2" style={{fontSize:"1.05rem"}}>{box.title}</h3>
                    <p className="text-muted mb-0" style={{ fontSize: '0.8rem', lineHeight: 1.5 }}>{box.desc}</p>
                    {box.href && <Link href={box.href} className="d-inline-block mt-2 fw-semibold" style={{ fontSize: '0.8rem' }}>Read return policy</Link>}
                  </div>
                </SpotlightCard>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
};
