'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useSiteInfo } from '../components/common/SiteInfoProvider';
import { useBackToClose } from './useBackToClose';
import { normalizeSearchQuery } from '@/lib/searchSafety';

export interface SmartSearchResultProduct {
  id: string;
  name: string;
  slug: string;
  price: number;
  originalPrice?: number;
  image: string;
  category: string;
}

export function useMobileSmartSearch() {
  const router = useRouter();
  const { info } = useSiteInfo();

  const [isOpen, setIsOpen] = useState(false);

  // Intercept mobile back button to close search modal instead of leaving page
  useBackToClose({
    isOpen,
    onClose: useCallback(() => setIsOpen(false), []),
    key: 'mobile_search',
  });

  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState<SmartSearchResultProduct[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isAiAssisted, setIsAiAssisted] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [searchError, setSearchError] = useState('');

  // Phone normalization for WhatsApp inquiry
  const rawPhone = info?.whatsapp || info?.phone || process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || '+923218827748';
  const cleanDigits = rawPhone.replace(/\D/g, '');
  const formattedWhatsapp = cleanDigits.startsWith('92') ? cleanDigits : `92${cleanDigits.replace(/^0/, '')}`;

  const lastLoggedQueryRef = useRef<string>('');

  // Cancel old suggestions immediately on input/close; only the current query
  // may render results or record an unfulfilled search.
  useEffect(() => {
    setSuggestions([]);
    setCategories([]);
    setIsAiAssisted(false);
    setHasSearched(false);
    setSearchError('');
    const normalized = normalizeSearchQuery(query);
    if (!isOpen || normalized === '' || (normalized !== null && normalized.length < 2)) {
      setIsLoading(false);
      return;
    }
    if (normalized === null) {
      setIsLoading(false);
      setSearchError('Please enter a shorter product search.');
      return;
    }

    const controller = new AbortController();
    const signal = controller.signal;
    setIsLoading(true);
    let timeout: ReturnType<typeof setTimeout> | undefined;
    const debounce = setTimeout(async () => {
      timeout = setTimeout(() => {
        if (signal.aborted) return;
        setSearchError('Search timed out. Try the shop instead.');
        setIsLoading(false);
        controller.abort();
      }, 8000);
      try {
        const res = await fetch(`/api/search/suggestions?q=${encodeURIComponent(normalized)}`, { signal });
        const json = await res.json();
        if (signal.aborted) return;
        if (!res.ok || !json.success) {
          setSearchError(res.status === 429 ? 'Too many searches. Please try again shortly.' : 'Search temporarily unavailable. Try the shop instead.');
          return;
        }

        setSuggestions(Array.isArray(json.products) ? json.products : []);
        setCategories(Array.isArray(json.categories) ? json.categories : []);
        setIsAiAssisted(Boolean(json.isAiAssisted));
        setHasSearched(true);

        if (Array.isArray(json.products) && json.products.length === 0 && normalized.length >= 3 && lastLoggedQueryRef.current !== normalized) {
          lastLoggedQueryRef.current = normalized;
          fetch('/api/search/unfulfilled', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ query: normalized }),
            signal,
          }).catch(() => {});
        }
      } catch {
        if (!signal.aborted) setSearchError('Search temporarily unavailable. Try the shop instead.');
      } finally {
        clearTimeout(timeout);
        if (!signal.aborted) setIsLoading(false);
      }
    }, 220);

    return () => {
      clearTimeout(debounce);
      clearTimeout(timeout);
      controller.abort();
    };
  }, [isOpen, query]);

  // WhatsApp Pre-filled Lead Link
  const getWhatsappInquiryUrl = useCallback(
    (customQuery?: string) => {
      const q = customQuery || query || 'product';
      const text = `Hello Pak-o-Drive Support! I was searching for "${q}" on your website and could not find it. Could you please check your central warehouse inventory and let me know if it is available? Thank you!`;
      return `https://wa.me/${formattedWhatsapp}?text=${encodeURIComponent(text)}`;
    },
    [formattedWhatsapp, query]
  );

  const handleSubmitSearch = useCallback(
    (e?: React.FormEvent) => {
      if (e) e.preventDefault();
      const q = normalizeSearchQuery(query);
      if (!q) return;

      setIsOpen(false);
      router.push(`/shop?search=${encodeURIComponent(q)}`);
    },
    [query, router]
  );

  const handleSelectProduct = useCallback(
    (slugOrId: string) => {
      setIsOpen(false);
      router.push(`/product/${slugOrId}`);
    },
    [router]
  );

  const handleSelectCategory = useCallback(
    (category: string) => {
      setIsOpen(false);
      router.push(`/shop?category=${encodeURIComponent(category)}`);
    },
    [router]
  );

  const handleClear = useCallback(() => {
    setQuery('');
    setSuggestions([]);
    setCategories([]);
    setHasSearched(false);
    setSearchError('');
  }, []);

  return {
    isOpen,
    setIsOpen,
    query,
    setQuery,
    suggestions,
    categories,
    isLoading,
    isAiAssisted,
    hasSearched,
    searchError,
    getWhatsappInquiryUrl,
    handleSubmitSearch,
    handleSelectProduct,
    handleSelectCategory,
    handleClear,
  };
}
