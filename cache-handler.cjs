'use strict';

/**
 * Bounded In-Memory Next.js 16 Cache Handler for Read-Only Filesystems (Appwrite SSR).
 *
 * Eliminates EACCES errors when Next.js attempts to write ISR / prerender / fetch /
 * route cache entries into the read-only `/app/.next/server/app` or `/app/.next/cache`
 * directories at runtime.
 *
 * Bounded by MAX_ENTRIES so free-tier container RAM stays strictly predictable.
 */

const MAX_ENTRIES = 250;
const cacheStore = new Map();
const tagIndex = new Map();

function touch(key, entry) {
  cacheStore.delete(key);
  cacheStore.set(key, entry);
  while (cacheStore.size > MAX_ENTRIES) {
    const oldestKey = cacheStore.keys().next().value;
    if (oldestKey === undefined) break;
    const removed = cacheStore.get(oldestKey);
    cacheStore.delete(oldestKey);
    if (removed && Array.isArray(removed.tags)) {
      for (const tag of removed.tags) {
        const set = tagIndex.get(tag);
        if (set) {
          set.delete(oldestKey);
          if (set.size === 0) tagIndex.delete(tag);
        }
      }
    }
  }
}

module.exports = class MemoryCacheHandler {
  constructor(options) {
    this.options = options || {};
  }

  async get(key) {
    const entry = cacheStore.get(key);
    if (!entry) return null;
    if (entry.expiresAt && Date.now() > entry.expiresAt) {
      cacheStore.delete(key);
      return null;
    }
    // Promote to most-recently-used
    touch(key, entry);
    return entry.record;
  }

  async set(key, data, ctx) {
    const tags = Array.isArray(ctx?.tags)
      ? ctx.tags
      : Array.isArray(data?.tags)
        ? data.tags
        : [];
    const revalidate =
      typeof ctx?.revalidate === 'number'
        ? ctx.revalidate
        : typeof data?.revalidate === 'number'
          ? data.revalidate
          : 0;
    const expiresAt = revalidate > 0 ? Date.now() + revalidate * 1000 : 0;

    const record = {
      value: data,
      lastModified: Date.now(),
      tags,
    };

    touch(key, { record, tags, expiresAt });

    for (const tag of tags) {
      let set = tagIndex.get(tag);
      if (!set) {
        set = new Set();
        tagIndex.set(tag, set);
      }
      set.add(key);
    }
  }

  async revalidateTag(tags) {
    const list = Array.isArray(tags) ? tags : [tags];
    for (const tag of list) {
      const keys = tagIndex.get(tag);
      if (!keys) continue;
      for (const key of keys) {
        cacheStore.delete(key);
      }
      tagIndex.delete(tag);
    }
  }

  resetRequestCache() {
    // No per-request disk cache to reset
  }
};

