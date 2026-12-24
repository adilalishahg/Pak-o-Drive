'use client';

import React, { useMemo, useState } from 'react';
import { SpecInput, VariantInput } from '../../../hooks/useProductForm';
import {
  evaluateProductSeoCompleteness,
  generateDeterministicProductSeo,
  type GeneratedProductSeo,
} from '@/lib/seo/productEngine';
import { BRAND_NAME, CANONICAL_SITE_URL } from '@/lib/seo/config';

interface ProductSeoDetailsProps {
  name: string;
  setName: (v: string) => void;
  description: string;
  setDescription: (v: string) => void;
  price: string;
  originalPrice: string;
  stock?: string;
  category: string;
  subcategory?: string;
  image: string;
  images: string[];
  video: string;
  specs: SpecInput[];
  variants: VariantInput[];
  seoTitle: string;
  setSeoTitle: (v: string) => void;
  seoDescription: string;
  setSeoDescription: (v: string) => void;
  seoKeywords: string;
  setSeoKeywords: (v: string) => void;
  slug?: string;
  setSlug?: (v: string) => void;
  status?: 'published' | 'draft' | 'archived';
  setStatus?: (v: 'published' | 'draft' | 'archived') => void;
  seoNoIndex?: boolean;
  setSeoNoIndex?: (v: boolean) => void;
  brand?: string;
  setBrand?: (v: string) => void;
  sku?: string;
  setSku?: (v: string) => void;
  gtin?: string;
  setGtin?: (v: string) => void;
  mpn?: string;
  setMpn?: (v: string) => void;
  primaryKeyword?: string;
  setPrimaryKeyword?: (v: string) => void;
  relatedKeywords?: string;
  setRelatedKeywords?: (v: string) => void;
  canonicalUrl?: string;
  setCanonicalUrl?: (v: string) => void;
  ogTitle?: string;
  setOgTitle?: (v: string) => void;
  ogDescription?: string;
  setOgDescription?: (v: string) => void;
  ogImage?: string;
  setOgImage?: (v: string) => void;
  imageAlts?: string[];
  setImageAlts?: (v: string[]) => void;
  seoManualOverrides?: string[];
  setSeoManualOverrides?: (v: string[]) => void;
  markSeoManual?: (field: string) => void;
}

export function ProductSeoDetails(props: ProductSeoDetailsProps) {
  const {
    name,
    description,
    price,
    originalPrice,
    stock = '10',
    category,
    subcategory = '',
    image,
    images,
    specs,
    seoTitle,
    setSeoTitle,
    seoDescription,
    setSeoDescription,
    seoKeywords,
    setSeoKeywords,
    slug = '',
    setSlug,
    status = 'published',
    setStatus,
    seoNoIndex = false,
    setSeoNoIndex,
    brand = '',
    setBrand,
    sku = '',
    setSku,
    gtin = '',
    setGtin,
    mpn = '',
    setMpn,
    primaryKeyword = '',
    setPrimaryKeyword,
    relatedKeywords = '',
    setRelatedKeywords,
    canonicalUrl = '',
    setCanonicalUrl,
    ogTitle = '',
    setOgTitle,
    ogDescription = '',
    setOgDescription,
    ogImage = '',
    setOgImage,
    imageAlts = [],
    setImageAlts,
    seoManualOverrides = [],
    setSeoManualOverrides,
    markSeoManual,
  } = props;

  const [regenPreview, setRegenPreview] = useState<GeneratedProductSeo | null>(null);

  const specsRecord = useMemo(() => {
    const out: Record<string, string> = {};
    specs.forEach((s) => {
      if (s.key.trim() && s.value.trim()) out[s.key.trim()] = s.value.trim();
    });
    return out;
  }, [specs]);

  const audit = useMemo(
    () =>
      evaluateProductSeoCompleteness({
        name,
        slug,
        brand: brand || specsRecord.Brand,
        category,
        subcategory,
        description,
        price: Number(price) || 0,
        originalPrice: Number(originalPrice) || undefined,
        stock: Number(stock) || 0,
        image,
        images,
        imageAlts,
        sku,
        gtin,
        mpn,
        specifications: specsRecord,
        seoTitle,
        seoDescription,
        primaryKeyword,
        canonicalUrl,
        seoNoIndex,
        status,
      }),
    [name, slug, brand, specsRecord, category, subcategory, description, price, originalPrice, stock, image, images, imageAlts, sku, gtin, mpn, seoTitle, seoDescription, primaryKeyword, canonicalUrl, seoNoIndex, status]
  );

  const allImgs = useMemo(() => [image, ...images].filter(Boolean), [image, images]);

  const handleOpenPreview = () => {
    const generated = generateDeterministicProductSeo({
      name,
      brand: brand || specsRecord.Brand,
      price: Number(price) || undefined,
      originalPrice: Number(originalPrice) || undefined,
      stock: Number(stock) || 0,
      category,
      subcategory,
      description,
      image,
      images,
    });
    setRegenPreview(generated);
  };

  const applyPreview = (resetLocks: boolean) => {
    if (!regenPreview) return;
    const locked = new Set(resetLocks ? [] : seoManualOverrides);
    if (!locked.has('slug') && setSlug) setSlug(regenPreview.slug);
    if (!locked.has('seoTitle')) setSeoTitle(regenPreview.seoTitle);
    if (!locked.has('seoDescription')) setSeoDescription(regenPreview.seoDescription);
    if (!locked.has('primaryKeyword') && setPrimaryKeyword) setPrimaryKeyword(regenPreview.primaryKeyword);
    if (!locked.has('relatedKeywords') && setRelatedKeywords) {
      setRelatedKeywords(regenPreview.relatedKeywords.join(', '));
    }
    setSeoKeywords(regenPreview.relatedKeywords.join(', '));
    if (!locked.has('ogTitle') && setOgTitle) setOgTitle(regenPreview.ogTitle);
    if (!locked.has('ogDescription') && setOgDescription) setOgDescription(regenPreview.ogDescription);
    if (!locked.has('imageAlts') && setImageAlts) setImageAlts(regenPreview.imageAlts);
    if (resetLocks && setSeoManualOverrides) setSeoManualOverrides([]);
    setRegenPreview(null);
  };

  const isLocked = (field: string) => seoManualOverrides.includes(field);
  const previewTitle = `${(seoTitle || name || 'Product Title').trim()} | ${BRAND_NAME}`;
  const previewDesc = (seoDescription || description || 'Product description summary appears here.').trim().slice(0, 160);
  const previewUrl = `${CANONICAL_SITE_URL}/product/${slug || 'product-slug'}`;

  return (
    <div className="card border-0 shadow-sm rounded-4 mb-4">
      <div className="card-header bg-transparent border-0 py-3 px-4 d-flex flex-wrap align-items-center justify-content-between gap-2">
        <h6 className="fw-bold mb-0 text-dark d-flex align-items-center gap-2">
          <i className="fas fa-search text-primary" /> Search Engine Optimization (SEO)
        </h6>
        <div className="d-flex gap-2">
          <button
            type="button"
            onClick={handleOpenPreview}
            className="btn btn-sm btn-outline-primary rounded-pill px-3"
          >
            <i className="fas fa-magic me-1" /> Preview Auto-Generate SEO
          </button>
        </div>
      </div>

      <div className="card-body p-4 pt-0">
        {/* Completeness Bar */}
        <div className="rounded-3 bg-light p-3 mb-3 border">
          <div className="d-flex justify-content-between align-items-center mb-1">
            <span className="small fw-bold text-dark">
              SEO Completeness Checklist ({audit.completedCount}/{audit.totalChecks} checks)
            </span>
            <span className={`badge bg-${audit.percentage >= 80 ? 'success' : audit.percentage >= 50 ? 'warning text-dark' : 'danger'}`}>
              {audit.percentage}%
            </span>
          </div>
          <div className="progress mb-2" style={{ height: '6px' }}>
            <div
              className={`progress-bar bg-${audit.percentage >= 80 ? 'success' : audit.percentage >= 50 ? 'warning' : 'danger'}`}
              style={{ width: `${audit.percentage}%` }}
            />
          </div>
          <div className="text-muted" style={{ fontSize: '0.72rem' }}>
            Internal completeness guide only — not a Google ranking prediction.
          </div>
        </div>

        {/* Google Search Snippet Preview */}
        <div className="rounded-3 border bg-white p-3 mb-3">
          <div className="text-muted text-uppercase fw-bold mb-1" style={{ fontSize: '0.68rem' }}>
            Search Snippet Preview
          </div>
          <div className="text-success small text-truncate">{previewUrl}</div>
          <div className="fw-semibold text-primary" style={{ fontSize: '0.98rem' }}>
            {previewTitle}
          </div>
          <div className="text-muted small">{previewDesc}</div>
        </div>

        {/* Regenerate Preview Panel */}
        {regenPreview && (
          <div className="alert alert-info border-0 rounded-3 mb-3 small">
            <div className="fw-bold mb-2">Preview Generated SEO Defaults (Nothing overwritten yet)</div>
            <div><strong>Slug:</strong> {regenPreview.slug}</div>
            <div><strong>Title:</strong> {regenPreview.seoTitle}</div>
            <div><strong>Description:</strong> {regenPreview.seoDescription}</div>
            <div><strong>Primary Keyword:</strong> {regenPreview.primaryKeyword}</div>
            <div className="d-flex flex-wrap gap-2 mt-2">
              <button type="button" onClick={() => applyPreview(false)} className="btn btn-sm btn-primary rounded-pill">
                Apply (Keep Manual Edits)
              </button>
              <button type="button" onClick={() => applyPreview(true)} className="btn btn-sm btn-warning rounded-pill">
                Reset All to Defaults
              </button>
              <button type="button" onClick={() => setRegenPreview(null)} className="btn btn-sm btn-link text-muted">
                Cancel
              </button>
            </div>
          </div>
        )}

        <div className="row g-3">
          {/* Publishing & Search Visibility */}
          {setStatus && (
            <div className="col-6">
              <label className="form-label small fw-bold text-muted">Product Status</label>
              <select
                className="form-select form-select-sm"
                value={status}
                onChange={(e) => setStatus(e.target.value as 'published' | 'draft' | 'archived')}
              >
                <option value="published">Published (Live)</option>
                <option value="draft">Draft (Hidden)</option>
                <option value="archived">Archived</option>
              </select>
            </div>
          )}
          {setSeoNoIndex && (
            <div className="col-6 d-flex align-items-end">
              <div className="form-check form-switch mb-1">
                <input
                  id="seoNoIndexToggle"
                  type="checkbox"
                  className="form-check-input"
                  checked={!seoNoIndex}
                  onChange={(e) => setSeoNoIndex(!e.target.checked)}
                />
                <label className="form-check-label small fw-semibold" htmlFor="seoNoIndexToggle">
                  Allow search indexing
                </label>
              </div>
            </div>
          )}

          {/* Brand & Identifiers */}
          {setBrand && (
            <div className="col-6">
              <label className="form-label small fw-bold text-muted">Brand (Genuine Only)</label>
              <input type="text" className="form-control form-control-sm" placeholder="e.g. Flamingo, 3M, 7CF" value={brand} onChange={(e) => setBrand(e.target.value)} />
            </div>
          )}
          {setSku && (
            <div className="col-6">
              <label className="form-label small fw-bold text-muted">SKU</label>
              <input type="text" className="form-control form-control-sm" placeholder="Optional SKU" value={sku} onChange={(e) => setSku(e.target.value)} />
            </div>
          )}
          {setGtin && (
            <div className="col-6">
              <label className="form-label small fw-bold text-muted">GTIN / Barcode</label>
              <input type="text" className="form-control form-control-sm" placeholder="Never fabricate" value={gtin} onChange={(e) => setGtin(e.target.value)} />
            </div>
          )}
          {setMpn && (
            <div className="col-6">
              <label className="form-label small fw-bold text-muted">MPN</label>
              <input type="text" className="form-control form-control-sm" placeholder="Manufacturer Part #" value={mpn} onChange={(e) => setMpn(e.target.value)} />
            </div>
          )}

          {/* Primary & Related Keywords */}
          {setPrimaryKeyword && (
            <div className="col-12">
              <label className="form-label small fw-bold text-muted">
                Primary Search Keyword {isLocked('primaryKeyword') && <span className="badge bg-secondary ms-1">Manual</span>}
              </label>
              <input
                type="text"
                className="form-control form-control-sm"
                placeholder="e.g. solar car perfume in Pakistan"
                value={primaryKeyword}
                onChange={(e) => {
                  setPrimaryKeyword(e.target.value);
                  markSeoManual?.('primaryKeyword');
                }}
              />
            </div>
          )}
          {setRelatedKeywords && (
            <div className="col-12">
              <label className="form-label small fw-bold text-muted">
                Related Search Phrases (Comma-separated) {isLocked('relatedKeywords') && <span className="badge bg-secondary ms-1">Manual</span>}
              </label>
              <input
                type="text"
                className="form-control form-control-sm"
                placeholder="e.g. car air freshener, dashboard perfume"
                value={relatedKeywords}
                onChange={(e) => {
                  setRelatedKeywords(e.target.value);
                  setSeoKeywords(e.target.value);
                  markSeoManual?.('relatedKeywords');
                }}
              />
            </div>
          )}

          {/* Slug & Title */}
          {setSlug && (
            <div className="col-12">
              <label className="form-label small fw-bold text-muted">
                URL Slug {isLocked('slug') && <span className="badge bg-secondary ms-1">Manual</span>}
              </label>
              <input
                type="text"
                className="form-control form-control-sm font-monospace"
                placeholder="auto-generated-from-product-name"
                value={slug}
                onChange={(e) => {
                  setSlug(e.target.value);
                  markSeoManual?.('slug');
                }}
              />
              <div className="form-text" style={{ fontSize: '0.7rem' }}>
                Changing an existing slug automatically adds a permanent 308 redirect from the old URL.
              </div>
            </div>
          )}

          <div className="col-12">
            <label className="form-label small fw-bold text-muted d-flex justify-content-between">
              <span>SEO Title {isLocked('seoTitle') && <span className="badge bg-secondary ms-1">Manual</span>}</span>
              <span className="fw-normal">{seoTitle.length} chars (guide: 40–60)</span>
            </label>
            <input
              type="text"
              className="form-control form-control-sm"
              placeholder="Title without trailing | Pakodrive"
              value={seoTitle}
              onChange={(e) => {
                setSeoTitle(e.target.value);
                markSeoManual?.('seoTitle');
              }}
            />
          </div>

          <div className="col-12">
            <label className="form-label small fw-bold text-muted d-flex justify-content-between">
              <span>Meta Description {isLocked('seoDescription') && <span className="badge bg-secondary ms-1">Manual</span>}</span>
              <span className="fw-normal">{seoDescription.length} chars (guide: 120–160)</span>
            </label>
            <textarea
              rows={3}
              className="form-control form-control-sm"
              placeholder="Accurate product summary with PKR price and availability..."
              value={seoDescription}
              onChange={(e) => {
                setSeoDescription(e.target.value);
                markSeoManual?.('seoDescription');
              }}
            />
          </div>

          {/* Canonical & OG */}
          {setCanonicalUrl && (
            <div className="col-12">
              <label className="form-label small fw-bold text-muted">Canonical URL Override (Advanced)</label>
              <input
                type="url"
                className="form-control form-control-sm"
                placeholder="Leave blank for default self-canonical"
                value={canonicalUrl}
                onChange={(e) => setCanonicalUrl(e.target.value)}
              />
            </div>
          )}
          {setOgTitle && (
            <div className="col-6">
              <label className="form-label small fw-bold text-muted">Open Graph Title</label>
              <input type="text" className="form-control form-control-sm" value={ogTitle} onChange={(e) => { setOgTitle(e.target.value); markSeoManual?.('ogTitle'); }} />
            </div>
          )}
          {setOgImage && (
            <div className="col-6">
              <label className="form-label small fw-bold text-muted">Social Image Override URL</label>
              <input type="url" className="form-control form-control-sm" value={ogImage} onChange={(e) => setOgImage(e.target.value)} />
            </div>
          )}
          {setOgDescription && (
            <div className="col-12">
              <label className="form-label small fw-bold text-muted">Open Graph Description</label>
              <textarea rows={2} className="form-control form-control-sm" value={ogDescription} onChange={(e) => { setOgDescription(e.target.value); markSeoManual?.('ogDescription'); }} />
            </div>
          )}

          {/* Image Alt Texts */}
          {setImageAlts && allImgs.length > 0 && (
            <div className="col-12">
              <label className="form-label small fw-bold text-muted">
                Image Alt Text ({allImgs.length} image{allImgs.length > 1 ? 's' : ''})
              </label>
              <div className="d-flex flex-column gap-2">
                {allImgs.map((imgUrl, idx) => (
                  <div key={idx} className="d-flex align-items-center gap-2">
                    <span className="badge bg-light text-dark border" style={{ minWidth: '58px' }}>
                      {idx === 0 ? 'Main' : `#${idx + 1}`}
                    </span>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      placeholder={`Describe image ${idx + 1} accurately...`}
                      value={imageAlts[idx] || ''}
                      onChange={(e) => {
                        const next = [...imageAlts];
                        next[idx] = e.target.value;
                        setImageAlts(next);
                        markSeoManual?.('imageAlts');
                      }}
                    />
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Validation Checklist */}
        <div className="mt-4 pt-3 border-top">
          <div className="small fw-bold text-secondary mb-2">Validation Checks</div>
          <div className="d-flex flex-column gap-1.5">
            {audit.checks.map((c) => (
              <div key={c.key} className="d-flex align-items-start justify-content-between gap-2 small">
                <span className={c.status === 'pass' ? 'text-success' : c.status === 'warn' ? 'text-warning' : 'text-danger'}>
                  <i className={`fas fa-${c.status === 'pass' ? 'check-circle' : c.status === 'warn' ? 'exclamation-triangle' : 'times-circle'} me-1`} />
                  {c.label}
                </span>
                <span className="text-muted text-end" style={{ fontSize: '0.72rem' }}>{c.message}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
