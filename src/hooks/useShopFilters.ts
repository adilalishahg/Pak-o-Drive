'use client';

import { useState, useEffect, useMemo } from 'react';
import { useSearchParams } from 'next/navigation';
import { IProduct } from '@/types';

export interface ShopFiltersHookOptions {
  initialTotal: number;
  initialProducts: IProduct[];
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

export function useShopFilters({ initialProducts, initialTotal }: ShopFiltersHookOptions): ShopFiltersHookReturn {
  const searchParams = useSearchParams();

  const initialCat = searchParams.get('category');
  const initialSearch = searchParams.get('search') || searchParams.get('q') || null;

  const [products, setProducts] = useState<IProduct[]>(initialProducts);
  const [loading, setLoading] = useState(false);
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

  const filters = new URLSearchParams({ view: 'cards', limit: '24' });
  if (selectedCategory) filters.set('category', selectedCategory);
  if (searchQuery) filters.set('search', searchQuery);
  if (priceRange.min > 0) filters.set('minPrice', String(priceRange.min));
  if (priceRange.max < 150000) filters.set('maxPrice', String(priceRange.max));
  if (selectedRating) filters.set('rating', String(selectedRating));
  if (sortBy !== 'default') filters.set('sort', sortBy);
  const key = filters.toString();
  const [position, setPosition] = useState({ key, page: 1 });
  const [total, setTotal] = useState(initialTotal);
  const [error, setError] = useState(false);
  const page = position.key === key ? position.page : 1;
  const go = (page: number) => setPosition({key, page});

  useEffect(() => {
    if (position.key !== key) setPosition({ key, page: 1 });
    setError(false);
    if (page === 1 && key === 'view=cards&limit=24' && initialTotal >= 0) {
      setProducts(initialProducts);
      setTotal(initialTotal);
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    const { signal } = controller;
    setLoading(true);
    const timer = setTimeout(async () => {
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
    }, 180);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [key, page, position, initialProducts, initialTotal]);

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
