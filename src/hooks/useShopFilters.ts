'use client';

import { useState, useEffect, useMemo, useRef } from 'react';
import { useSearchParams } from 'next/navigation';
import { IProduct } from '@/types';
import { DEFAULT_SHOP_FILTER_KEY, shopFilterKey, hasShopSeed } from '@/lib/shopNavigation';

export interface ShopFiltersHookOptions {
  initialTotal: number;
  initialProducts: IProduct[];
  initialFilterKey?: string;
}

export interface ShopFiltersHookReturn {
  total: number;
  page: number;
  go: (n: number) => void;
  error: boolean;
  products: IProduct[];
  sortedProducts: IProduct[];
  loading: boolean;
  selectedCategory: string | null;
  setSelectedCategory: (cat: string | null) => void;
  searchQuery: string | null;
  setSearchQuery: (query: string | null) => void;
  priceRange: { min: number; max: number };
  setPriceRange: (range: { min: number; max: number }) => void;
  selectedRating: number | null;
  setSelectedRating: (rating: number | null) => void;
  sortBy: string;
  setSortBy: (sort: string) => void;
  keywords: string;
  setKeywords: (kw: string) => void;
  viewMode: 'grid' | 'list';
  setViewMode: (mode: 'grid' | 'list') => void;
  mobileFilterOpen: boolean;
  setMobileFilterOpen: (open: boolean) => void;
  handleReset: () => void;
  hasFilters: boolean;
}

export function useShopFilters({ initialProducts, initialTotal, initialFilterKey = DEFAULT_SHOP_FILTER_KEY }: ShopFiltersHookOptions): ShopFiltersHookReturn {
  const searchParams = useSearchParams();

  const initialCat = searchParams.get('category');
  const initialSearch = searchParams.get('search') || searchParams.get('q') || null;

  const seedMatches = hasShopSeed(shopFilterKey(initialCat, initialSearch), 1, initialFilterKey, initialTotal);
  const [products, setProducts] = useState<IProduct[]>(seedMatches ? initialProducts : []);
  const [loading, setLoading] = useState(!seedMatches);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(initialCat);
  const [searchQuery, setSearchQuery] = useState<string | null>(initialSearch);
  const [priceRange, setPriceRange] = useState({ min: 0, max: 150000 });
  const [selectedRating, setSelectedRating] = useState<number | null>(null);
  const [sortBy, setSortBy] = useState('default');
  const [keywords, setKeywords] = useState(initialSearch || '');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);

  /* Sync URL params */
  useEffect(() => {
    const cat = searchParams.get('category');
    const s = searchParams.get('search') || searchParams.get('q') || null;
    setSelectedCategory(cat);
    setSearchQuery(s);
    setKeywords(s || '');
  }, [searchParams]);

  const filters = new URLSearchParams(shopFilterKey(selectedCategory, searchQuery));
  if (priceRange.min > 0) filters.set('minPrice', String(priceRange.min));
  if (priceRange.max < 150000) filters.set('maxPrice', String(priceRange.max));
  if (selectedRating) filters.set('rating', String(selectedRating));
  if (sortBy !== 'default') filters.set('sort', sortBy);
  const key = filters.toString();
  const [position, setPosition] = useState({ key, page: 1 });
  const [total, setTotal] = useState(seedMatches ? initialTotal : 0);
  const [error, setError] = useState(false);
  const page = position.key === key ? position.page : 1;
  const [retryToken, setRetryToken] = useState(0);
  const go = (nextPage: number) => {
    if (nextPage === page && error) setRetryToken(t => t + 1);
    setPosition({ key, page: nextPage });
  };

  const leftInitialSeed = useRef(false);
  useEffect(() => {
    setPosition(p => p.key === key ? p : { key, page: 1 });
    setError(false);
    if (!leftInitialSeed.current && hasShopSeed(key, page, initialFilterKey, initialTotal)) {
      setProducts(initialProducts);
      setTotal(initialTotal);
      setLoading(false);
      return;
    }
    leftInitialSeed.current = true;
    const controller = new AbortController();
    const { signal } = controller;
    setLoading(true);
    void (async () => {
      try {
        const res = await fetch('/api/products?' + key + '&page=' + page, { signal });
        const data = await res.json();
        if (!res.ok || !data.success) throw Error();
        if (signal.aborted) return;
        if (page > Math.max(1, data.pagination.pages)) {
          setPosition({key, page: Math.max(1, data.pagination.pages)});
          return;
        }
        setProducts(data.data);
        setTotal(data.pagination.total);
      } catch {
        if (!signal.aborted) setError(true);
      } finally {
        if (!signal.aborted) setLoading(false);
      }
    })();
    return () => controller.abort();
  }, [key, page, initialFilterKey, initialProducts, initialTotal, retryToken]);

  const handleReset = () => {
    setSelectedCategory(null);
    setSearchQuery(null);
    setPriceRange({ min: 0, max: 150000 });
    setSelectedRating(null);
    setSortBy('default');
    setKeywords('');
  };

  const sortedProducts = useMemo(() => {
    return [...products].sort((a, b) => {
      if (sortBy === 'price-asc') return a.price - b.price;
      if (sortBy === 'price-desc') return b.price - a.price;
      if (sortBy === 'rating-desc') return b.rating - a.rating;
      return 0;
    });
  }, [products, sortBy]);

  const hasFilters = !!(selectedCategory || selectedRating || priceRange.min > 0 || priceRange.max < 150000 || searchQuery);

  return {
    total, page, go, error,
    products,
    sortedProducts,
    loading,
    selectedCategory,
    setSelectedCategory,
    searchQuery,
    setSearchQuery,
    priceRange,
    setPriceRange,
    selectedRating,
    setSelectedRating,
    sortBy,
    setSortBy,
    keywords,
    setKeywords,
    viewMode,
    setViewMode,
    mobileFilterOpen,
    setMobileFilterOpen,
    handleReset,
    hasFilters,
  };
}
