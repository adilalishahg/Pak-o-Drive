import React from 'react';
import type { Metadata } from 'next';
import { getShopStart } from '../../lib/cache';
import { ShopClient } from '../../components/shop/ShopClient';
import {
  DEFAULT_SHOP_DESCRIPTION,
  DEFAULT_SHOP_TITLE,
  resolveCanonicalBaseUrl,
} from '../../lib/seo/config';

interface ShopPageProps {
  searchParams?: Promise<{
    category?: string;
    search?: string;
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
    sp.category || sp.search || sp.sort || sp.minPrice || sp.maxPrice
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

export default async function ShopPage() {
  let initialProducts: import('@/types').IProduct[] = [];
  let initialTotal = -1;
  try {
    const first = await getShopStart();
    initialProducts = first.items;
    initialTotal = first.total;
  } catch {
    // Build without MongoDB retries through API in browser.
  }

  return (
    <>
      <div className="bg-white border-b border-slate-100">
        <div className="max-w-[1440px] mx-auto px-3 sm:px-4 pt-3 pb-1">
          <h1 className="text-lg sm:text-xl font-extrabold text-slate-900 m-0 leading-normal py-0.5">
            Shop All Products in Pakistan
          </h1>
        </div>
      </div>
      <ShopClient initialTotal={initialTotal} initialProducts={initialProducts} />
    </>
  );
}
