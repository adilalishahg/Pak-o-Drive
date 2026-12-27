'use client';
import type { RECENT_SALES_NOTIFICATIONS } from '../lib/constants';
// No simulated sales. Only enable when an anonymized verified-sales source exists.
export function useRecentSales() {
  return { currentSale: null as typeof RECENT_SALES_NOTIFICATIONS[number] | null, visible: false, dismiss: () => {} };
}
