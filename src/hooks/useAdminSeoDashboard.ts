'use client';

import { useState, useEffect, useCallback } from 'react';

export interface SeoDashboardData {
  summary: {
    totalProducts: number;
    publishedProducts: number;
    completeSeoCount: number;
    missingSeoFieldsCount: number;
    duplicateTitlesCount: number;
    duplicateDescriptionsCount: number;
    duplicateSlugsCount: number;
    missingAltProductsCount: number;
    categoriesTotal: number;
    categoriesMissingDescCount: number;
    noIndexExcludedCount: number;
    sitemapEligibleCount: number;
    feedEligibleCount: number;
    lastProductUpdate: string | null;
  };
  duplicates: {
    titles: string[];
    descriptions: string[];
    slugs: string[];
  };
  feedDiagnostics: {
    totalProducts: number;
    eligibleItems: number;
    excludedDraftOrNoIndex: number;
    excludedMissingImageOrPrice: number;
    missingBrandCount: number;
    missingGtinOrMpnCount: number;
  };
  gsc: {
    connected: boolean;
    siteUrl: string | null;
    message: string;
  };
  categoriesMissingDesc: Array<{ id: string; name: string; slug: string }>;
  products: Array<{
    id: string;
    name: string;
    slug: string;
    status: string;
    category: string;
    subcategory: string;
    seoTitle: string;
    seoDescription: string;
    seoNoIndex: boolean;
    manualOverrides: string[];
    price: number;
    stock: number;
    missingAlts: number;
    updatedAt: string;
    audit: {
      completedCount: number;
      totalChecks: number;
      percentage: number;
      checks: Array<{ key: string; label: string; status: 'pass' | 'warn' | 'fail'; message: string }>;
      isSitemapEligible: boolean;
      isFeedEligible: boolean;
    };
  }>;
}

export interface BulkPreviewState {
  action: string;
  label: string;
  affectedCount: number;
  changes: Array<{ id: string; name: string; fields: string[]; preview?: Record<string, any> }>;
  errors: Array<{ id: string; error: string }>;
}

export function useAdminSeoDashboard() {
  const [data, setData] = useState<SeoDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [filter, setFilter] = useState<'all' | 'issues' | 'complete' | 'noindex'>('all');
  const [search, setSearch] = useState('');
  const [bulkLoading, setBulkLoading] = useState(false);
  const [preview, setPreview] = useState<BulkPreviewState | null>(null);

  const loadOverview = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const res = await fetch('/api/admin/seo/overview', { cache: 'no-store' });
      const json = await res.json();
      if (!json.success) throw new Error(json.error || 'Failed to load SEO overview');
      setData(json.data);
    } catch (err: any) {
      setError(err.message || 'Error loading SEO overview');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const previewBulkAction = useCallback(async (action: string, label: string) => {
    try {
      setBulkLoading(true);
      setError('');
      setStatusMessage('');
      const res = await fetch('/api/admin/seo/bulk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, mode: 'preview' }),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error || 'Preview failed');
      setPreview({
        action,
        label,
        affectedCount: json.affectedCount,
        changes: json.changes || [],
        errors: json.errors || [],
      });
    } catch (err: any) {
      setError(err.message || 'Bulk preview error');
    } finally {
      setBulkLoading(false);
    }
  }, []);

  const executeBulkAction = useCallback(async () => {
    if (!preview) return;
    try {
      setBulkLoading(true);
      setError('');
      const res = await fetch('/api/admin/seo/bulk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: preview.action, mode: 'execute' }),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error || 'Bulk update failed');
      const errCount = json.errors?.length || 0;
      setStatusMessage(
        `${preview.label} completed: ${json.affectedCount} record(s) updated${errCount > 0 ? `, ${errCount} error(s)` : ''}.`
      );
      setPreview(null);
      await loadOverview();
    } catch (err: any) {
      setError(err.message || 'Bulk execution error');
    } finally {
      setBulkLoading(false);
    }
  }, [preview, loadOverview]);

  const exportCsvReport = useCallback(async () => {
    try {
      setBulkLoading(true);
      const res = await fetch('/api/admin/seo/bulk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'export_csv', mode: 'execute' }),
      });
      if (!res.ok) throw new Error('Export failed');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `pakodrive-seo-audit-${new Date().toISOString().split('T')[0]}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setStatusMessage('SEO audit CSV exported.');
    } catch (err: any) {
      setError(err.message || 'CSV export failed');
    } finally {
      setBulkLoading(false);
    }
  }, []);

  const filteredProducts = (data?.products || []).filter((p) => {
    if (filter === 'issues' && p.audit.percentage >= 80) return false;
    if (filter === 'complete' && p.audit.percentage < 80) return false;
    if (filter === 'noindex' && !p.seoNoIndex && p.status === 'published') return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        p.name.toLowerCase().includes(q) ||
        p.slug.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
      );
    }
    return true;
  });

  return {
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
  };
}
