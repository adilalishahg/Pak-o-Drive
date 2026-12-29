// Bounded, process-local cache: no disk writes on read-only hosting.
// Expired entries are never served; failed loads are never cached.
export function createBoundedPublicCache<T>(capacity: number, ttlMs: number, now = Date.now) {
  const entries = new Map<string, { promise: Promise<T>; expiresAt: number }>();
  return {
    get(key: string, load: () => Promise<T>): Promise<T> {
      const existing = entries.get(key);
      if (existing && existing.expiresAt > now()) return existing.promise;
      entries.delete(key);
      const entry = { promise: Promise.resolve().then(load), expiresAt: Infinity };
      entries.set(key, entry);
      while (entries.size > capacity) entries.delete(entries.keys().next().value!);
      entry.promise = entry.promise.then(value => {
        entry.expiresAt = now() + ttlMs;
        return value;
      }, error => {
        if (entries.get(key) === entry) entries.delete(key);
        throw error;
      });
      return entry.promise;
    },
    clear() { entries.clear(); },
  };
}

type PublicCache = ReturnType<typeof createBoundedPublicCache<unknown>>;
const holder = globalThis as typeof globalThis & { pakodrivePublicReadCaches?: { categories: PublicCache; reviews: PublicCache } };
export const publicReadCaches = holder.pakodrivePublicReadCaches ??=
  { categories: createBoundedPublicCache(1, 30_000), reviews: createBoundedPublicCache(64, 30_000) };

export function invalidatePublicReadCaches(tags: readonly string[]) {
  if (tags.some(t => t === 'categories' || t === 'products' || t.startsWith('product-'))) publicReadCaches.categories.clear();
  if (tags.some(t => t === 'reviews' || t === 'products' || t.startsWith('product-'))) publicReadCaches.reviews.clear();
}
