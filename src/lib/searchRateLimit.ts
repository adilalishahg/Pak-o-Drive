import { checkRateLimit } from '@/lib/rateLimiter';

const limits = {
  suggestions: { client: 90, total: 600 },
  unfulfilled: { client: 10, total: 120 },
  products: { client: 120, total: 1000 },
} as const;
type SearchRoute = keyof typeof limits;
const windows = new Map<SearchRoute, { count: number; resetAt: number }>();
const WINDOW_MS = 60_000;

/** IP limits plus a bounded process-wide ceiling, even across changing IP headers.
 * This is a local safeguard; a multi-instance deployment still needs a shared limit at the edge.
 */
export function checkSearchRateLimit(request: Request, route: SearchRoute): { allowed: boolean; retryAfter: number } {
  const config = limits[route];
  const now = Date.now();
  let window = windows.get(route);
  if (!window || window.resetAt <= now) {
    window = { count: 0, resetAt: now + WINDOW_MS };
    windows.set(route, window);
  }
  if (window.count >= config.total) {
    return { allowed: false, retryAfter: Math.max(1, Math.ceil((window.resetAt - now) / 1000)) };
  }
  // Consult the global budget first, so once capped, varying spoofed headers
  // cannot fill the shared IP store with thousands of denied request keys.
  const client = checkRateLimit(request, { keyPrefix: `search-${route}`, limit: config.client, windowMs: WINDOW_MS });
  if (!client.success) return { allowed: false, retryAfter: Math.max(1, client.reset) };

  window.count++;
  return { allowed: true, retryAfter: 0 };
}
