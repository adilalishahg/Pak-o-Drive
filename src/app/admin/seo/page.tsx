'use client';

import React from 'react';
import Link from 'next/link';
import { useAdminSeoDashboard } from '@/hooks/useAdminSeoDashboard';

export default function AdminSeoDashboardPage() {
  const {
    data,
    loading,
    error,
    statusMessage,
    filter,
    setFilter,
    search,
    setSearch,
    bulkLoading,
    preview,
    setPreview,
    filteredProducts,
    loadOverview,
    previewBulkAction,
    executeBulkAction,
    exportCsvReport,
  } = useAdminSeoDashboard();

  if (loading && !data) {
    return (
      <div className="d-flex flex-column align-items-center justify-content-center py-5">
        <div className="spinner-border text-primary mb-2" role="status" />
        <span className="text-muted small">Analyzing catalog SEO health...</span>
      </div>
    );
  }

  const s = data?.summary;

  return (
    <div className="container-fluid px-0 pb-5">
      {/* Header */}
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-3 mb-4">
        <div>
          <h3 className="fw-bold text-dark mb-1">SEO Management Center</h3>
          <p className="text-muted small mb-0">
            Transparent catalog completeness checks (internal guidance only — not a Google ranking score).
          </p>
        </div>
        <div className="d-flex flex-wrap gap-2">
          <a href="/sitemap.xml" target="_blank" rel="noopener noreferrer" className="btn btn-sm btn-outline-secondary rounded-pill">
            <i className="fas fa-sitemap me-1" /> Sitemap Index
          </a>
          <a href="/feeds/google-shopping.xml" target="_blank" rel="noopener noreferrer" className="btn btn-sm btn-outline-secondary rounded-pill">
            <i className="fas fa-rss me-1" /> Merchant Feed
          </a>
          <button type="button" onClick={loadOverview} disabled={loading} className="btn btn-sm btn-dark rounded-pill">
            <i className="fas fa-sync-alt me-1" /> Refresh
          </button>
        </div>
      </div>

      {error && <div className="alert alert-danger border-0 rounded-3 small">{error}</div>}
      {statusMessage && <div className="alert alert-success border-0 rounded-3 small">{statusMessage}</div>}

      {/* KPI Cards */}
      {s && (
        <div className="row g-3 mb-4">
          {[
            { label: 'Published Products', value: s.publishedProducts, tone: 'primary' },
            { label: 'SEO Ready (80%+)', value: s.completeSeoCount, tone: 'success' },
            { label: 'Missing Key Fields', value: s.missingSeoFieldsCount, tone: s.missingSeoFieldsCount > 0 ? 'danger' : 'success' },
            { label: 'Missing Alt Text', value: s.missingAltProductsCount, tone: s.missingAltProductsCount > 0 ? 'warning' : 'success' },
            { label: 'Duplicate Titles', value: s.duplicateTitlesCount, tone: s.duplicateTitlesCount > 0 ? 'danger' : 'success' },
            { label: 'Sitemap Eligible', value: s.sitemapEligibleCount, tone: 'info' },
            { label: 'Feed Eligible', value: s.feedEligibleCount, tone: 'info' },
            { label: 'Cats Missing Desc', value: s.categoriesMissingDescCount, tone: s.categoriesMissingDescCount > 0 ? 'warning' : 'success' },
          ].map((kpi) => (
            <div key={kpi.label} className="col-6 col-md-3">
              <div className="card border-0 shadow-sm rounded-4 h-100">
                <div className="card-body py-3 px-3">
                  <div className="text-muted small fw-semibold">{kpi.label}</div>
                  <div className={`fs-3 fw-bold text-${kpi.tone}`}>{kpi.value}</div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Bulk Actions Bar */}
      <div className="card border-0 shadow-sm rounded-4 mb-4">
        <div className="card-body d-flex flex-wrap align-items-center gap-2">
          <span className="small fw-bold text-secondary me-2">Bulk Actions (Preview First):</span>
          <button
            type="button"
            disabled={bulkLoading}
            onClick={() => previewBulkAction('generate_missing', 'Generate Missing Product SEO')}
            className="btn btn-sm btn-primary rounded-pill"
          >
            Generate Missing SEO
          </button>
          <button
            type="button"
            disabled={bulkLoading}
            onClick={() => previewBulkAction('regenerate_auto', 'Regenerate Unlocked Metadata')}
            className="btn btn-sm btn-outline-primary rounded-pill"
          >
            Regenerate Auto Metadata
          </button>
          <button
            type="button"
            disabled={bulkLoading}
            onClick={() => previewBulkAction('generate_alts', 'Generate Missing Image Alt Text')}
            className="btn btn-sm btn-outline-secondary rounded-pill"
          >
            Fill Missing Alt Text
          </button>
          <button
            type="button"
            disabled={bulkLoading}
            onClick={() => previewBulkAction('generate_category_seo', 'Fill Missing Category SEO')}
            className="btn btn-sm btn-outline-secondary rounded-pill"
          >
            Fill Category SEO
          </button>
          <button
            type="button"
            disabled={bulkLoading}
            onClick={exportCsvReport}
            className="btn btn-sm btn-outline-success rounded-pill ms-auto"
          >
            <i className="fas fa-download me-1" /> Export CSV
          </button>
        </div>
      </div>

      {/* Preview Confirmation Panel */}
      {preview && (
        <div className="card border-2 border-primary shadow-sm rounded-4 mb-4 bg-white">
          <div className="card-body">
            <div className="d-flex justify-content-between align-items-center mb-2">
              <h6 className="fw-bold mb-0">
                Preview: {preview.label} ({preview.affectedCount} record(s) will update)
              </h6>
              <button type="button" className="btn btn-sm btn-link text-muted" onClick={() => setPreview(null)}>
                Cancel
              </button>
            </div>
            {preview.affectedCount === 0 ? (
              <p className="text-muted small mb-0">Nothing to update — all unlocked records are already populated.</p>
            ) : (
              <>
                <div className="table-responsive mb-3" style={{ maxHeight: '220px' }}>
                  <table className="table table-sm small mb-0">
                    <thead>
                      <tr>
                        <th>Name</th>
                        <th>Fields to Update</th>
                      </tr>
                    </thead>
                    <tbody>
                      {preview.changes.map((c) => (
                        <tr key={c.id}>
                          <td className="fw-semibold">{c.name}</td>
                          <td>{c.fields.join(', ')}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <button
                  type="button"
                  disabled={bulkLoading}
                  onClick={executeBulkAction}
                  className="btn btn-sm btn-success rounded-pill px-4"
                >
                  {bulkLoading ? 'Applying...' : `Confirm & Apply (${preview.affectedCount})`}
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* Search Console & Feed Diagnostics */}
      {data && (
        <div className="row g-3 mb-4">
          <div className="col-12 col-md-6">
            <div className="card border-0 shadow-sm rounded-4 h-100">
              <div className="card-body">
                <h6 className="fw-bold mb-2">
                  Google Search Console{' '}
                  <span className={`badge ${data.gsc.connected ? 'bg-success' : 'bg-secondary'} ms-1`}>
                    {data.gsc.connected ? 'Credentials Set' : 'Not Connected'}
                  </span>
                </h6>
                <p className="small text-muted mb-0">{data.gsc.message}</p>
              </div>
            </div>
          </div>
          <div className="col-12 col-md-6">
            <div className="card border-0 shadow-sm rounded-4 h-100">
              <div className="card-body">
                <h6 className="fw-bold mb-2">Google Merchant Feed Diagnostics</h6>
                <div className="row g-2 small text-muted">
                  <div className="col-6">Eligible Items: <strong className="text-dark">{data.feedDiagnostics.eligibleItems}</strong></div>
                  <div className="col-6">Draft/NoIndex Excluded: <strong className="text-dark">{data.feedDiagnostics.excludedDraftOrNoIndex}</strong></div>
                  <div className="col-6">Missing Brand: <strong className="text-dark">{data.feedDiagnostics.missingBrandCount}</strong></div>
                  <div className="col-6">Missing GTIN/MPN: <strong className="text-dark">{data.feedDiagnostics.missingGtinOrMpnCount}</strong></div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Product SEO Table */}
      <div className="card border-0 shadow-sm rounded-4">
        <div className="card-header bg-white border-0 py-3 px-4 d-flex flex-wrap align-items-center justify-content-between gap-2">
          <div className="btn-group btn-group-sm">
            {(['all', 'issues', 'complete', 'noindex'] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setFilter(f)}
                className={`btn ${filter === f ? 'btn-dark' : 'btn-outline-secondary'} text-capitalize`}
              >
                {f}
              </button>
            ))}
          </div>
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter products..."
            className="form-control form-control-sm"
            style={{ maxWidth: '240px' }}
          />
        </div>
        <div className="table-responsive">
          <table className="table table-hover align-middle small mb-0">
            <thead className="table-light">
              <tr>
                <th>Product</th>
                <th>Category</th>
                <th>Completeness</th>
                <th>Eligibility</th>
                <th>Top Issues</th>
                <th className="text-end">Action</th>
              </tr>
            </thead>
            <tbody>
              {filteredProducts.map((p) => {
                const issues = p.audit.checks.filter((c) => c.status !== 'pass').slice(0, 2);
                return (
                  <tr key={p.id}>
                    <td>
                      <div className="fw-semibold text-dark">{p.name}</div>
                      <div className="text-muted font-monospace" style={{ fontSize: '0.72rem' }}>
                        /product/{p.slug || p.id}
                      </div>
                    </td>
                    <td>{p.subcategory || p.category}</td>
                    <td>
                      <span className={`badge bg-${p.audit.percentage >= 80 ? 'success' : p.audit.percentage >= 50 ? 'warning text-dark' : 'danger'}`}>
                        {p.audit.percentage}%
                      </span>
                    </td>
                    <td>
                      <span className={`badge ${p.audit.isSitemapEligible ? 'bg-info-subtle text-info' : 'bg-secondary-subtle text-secondary'} me-1`}>
                        {p.audit.isSitemapEligible ? 'Sitemap' : 'Excluded'}
                      </span>
                      <span className={`badge ${p.audit.isFeedEligible ? 'bg-success-subtle text-success' : 'bg-secondary-subtle text-secondary'}`}>
                        {p.audit.isFeedEligible ? 'Feed' : 'No Feed'}
                      </span>
                    </td>
                    <td className="text-muted" style={{ maxWidth: '280px' }}>
                      {issues.length === 0 ? 'All checks passed' : issues.map((i) => i.label).join(' · ')}
                    </td>
                    <td className="text-end">
                      <Link href={`/admin/products/${p.id}`} className="btn btn-sm btn-outline-primary rounded-pill">
                        Edit SEO
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
