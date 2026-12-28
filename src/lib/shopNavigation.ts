// Shared first-page navigation contract; no server-only dependencies.
export const SHOP_PAGE_SIZE = 24;
export const DEFAULT_SHOP_FILTER_KEY = 'view=cards&limit=24';

export function shopFilterKey(category?: string | null, search?: string | null): string {
  const filters = new URLSearchParams(DEFAULT_SHOP_FILTER_KEY);
  if (category) filters.set('category', category);
  if (search) filters.set('search', search);
  return filters.toString();
}

export function hasShopSeed(key: string, page: number, initialFilterKey: string, initialTotal: number): boolean {
  return page === 1 && key === initialFilterKey && initialTotal >= 0;
}
