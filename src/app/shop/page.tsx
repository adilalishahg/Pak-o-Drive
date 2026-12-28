import React from 'react';
import type { Metadata } from 'next';
import { getShopStart } from '../../lib/cache';
import { normalizeSearchQuery } from '@/lib/searchSafety';
import { shopFilterKey } from '@/lib/shopNavigation';
import { ShopClient } from '../../components/shop/ShopClient';
import {
  DEFAULT_SHOP_DESCRIPTION,
  DEFAULT_SHOP_TITLE,
  resolveCanonicalBaseUrl,
} from '../../lib/seo/config';

interface ShopPageProps {
  searchParams?: Promise<{
    category?: string | string[];
    search?: string | string[];
    q?: string | string[];
    sort?: string;
    minPrice?: string;
    maxPrice?: string;
    page?: string;
  }>;
}

export async function generateMetadata({ searchParams }: ShopPageProps): Promise<Metadata> {
  const sp = searchParams ? await searchParams : {};
  const siteUrl = resolveCanonicalBaseUrl();
  const hasFilterOrSearch = Boolean(
    sp.category || sp.search || sp.q || sp.sort || sp.minPrice || sp.maxPrice
  );
  const pageNum = Math.max(1, parseInt(sp.page || '1', 10) || 1);
  const title = pageNum > 1 ? `${DEFAULT_SHOP_TITLE} — Page ${pageNum}` : DEFAULT_SHOP_TITLE;
  const canonical =
    pageNum > 1 ? `${siteUrl}/shop?page=${pageNum}` : `${siteUrl}/shop`;

  return {
    title,
    description: DEFAULT_SHOP_DESCRIPTION,
    robots: hasFilterOrSearch
      ? { index: false, follow: true }
      : { index: true, follow: true, googleBot: { index: true, follow: true, 'max-image-preview': 'large' } },
    openGraph: {
      title,
      description: DEFAULT_SHOP_DESCRIPTION,
      url: canonical,
      type: 'website',
    },
    alternates: {
      canonical,
    },
  };
}

export default async function ShopPage({ searchParams }: ShopPageProps) {
  const sp = searchParams ? await searchParams : {};
  const firstValue = (value?: string | string[]) => Array.isArray(value) ? value[0] : value;
  const category = firstValue(sp.category) || null;
  const search = firstValue(sp.search) || firstValue(sp.q) || null;
  const initialFilterKey = shopFilterKey(category, search);
  let initialProducts: import('@/types').IProduct[] = [];
  let initialTotal = -1;
  // Search URLs use the normal bounded search API. Fetch the real first page for
  // unfiltered and category-only links; never render an unrelated catalog seed.
  if (!search && (!category || normalizeSearchQuery(category) !== null)) {
    try {
      const first = await getShopStart(category);
      initialProducts = first.items;
      initialTotal = first.total;
    } catch {
      // An unavailable data source retries through the API in the browser.
    }
  }
  return <ShopClient key={initialFilterKey} initialTotal={initialTotal}
    initialProducts={initialProducts} initialFilterKey={initialFilterKey} />;
}
