/** Shared bounded-input rules for the public catalog/search routes. */
export const MAX_SEARCH_QUERY_LENGTH = 96;
export const MAX_SEARCH_TOKENS = 12;
export const MAX_SEARCH_LOG_BODY_BYTES = 1024;
export const MAX_PRODUCT_PAGE_SIZE = 100;
export const MAX_PRODUCT_SKIP = 20_000;

export function normalizeSearchQuery(input: unknown): string | null {
  if (typeof input !== 'string' || input.length > MAX_SEARCH_QUERY_LENGTH || /[\u0000-\u001F\u007F]/.test(input)) return null;
  const normalized = input.normalize('NFKC').trim().replace(/\s+/g, ' ');
  if (normalized.length > MAX_SEARCH_QUERY_LENGTH) return null;
  const tokens = normalized.match(/[\p{L}\p{N}]+/gu) || [];
  return tokens.length <= MAX_SEARCH_TOKENS ? normalized : null;
}

export function parseProductPagination(params: URLSearchParams): { page: number; limit: number; skip: number } | null {
  const parse = (value: string | null, fallback: number) => {
    if (value === null) return fallback;
    if (!/^\d{1,6}$/.test(value)) return NaN;
    return Number(value);
  };
  const page = parse(params.get('page'), 1);
  const limit = parse(params.get('limit'), 12);
  const skip = (page - 1) * limit;
  if (!Number.isSafeInteger(page) || !Number.isSafeInteger(limit) || page < 1 || limit < 1 || limit > MAX_PRODUCT_PAGE_SIZE || skip > MAX_PRODUCT_SKIP) return null;
  return { page, limit, skip };
}

export function parseOptionalNumber(raw: string | null, minimum: number, maximum: number): number | undefined | null {
  if (raw === null || raw === '') return undefined;
  if (raw.length > 20 || !/^\d+(?:\.\d+)?$/.test(raw)) return null;
  const number = Number(raw);
  return Number.isFinite(number) && number >= minimum && number <= maximum ? number : null;
}

/** A bounded reader keeps unknown/chunked transfer bodies from being buffered in full. */
export async function readSearchLogBody(request: Request): Promise<unknown> {
  const claimed = request.headers.get('content-length');
  if (claimed !== null && (!/^\d+$/.test(claimed) || Number(claimed) > MAX_SEARCH_LOG_BODY_BYTES)) throw new Error('too large');
  if (!request.body) throw new Error('missing body');
  const reader = request.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let size = 0;
  let raw = '';
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_SEARCH_LOG_BODY_BYTES) {
        await reader.cancel();
        throw new Error('too large');
      }
      raw += decoder.decode(value, { stream: true });
    }
    raw += decoder.decode();
    return JSON.parse(raw);
  } finally {
    reader.releaseLock();
  }
}

/** Never keep a stale catalog indefinitely; failures are propagated, not cached. */
export function createCatalogCache<T>(ttlMs: number, load: () => Promise<T>, now: () => number = Date.now) {
  let value: T | undefined;
  let expiresAt = 0;
  let inFlight: Promise<T> | undefined;
  return {
    get(): Promise<T> {
      if (value !== undefined && now() < expiresAt) return Promise.resolve(value);
      if (inFlight) return inFlight;
      inFlight = Promise.resolve().then(load).then(result => {
        value = result;
        expiresAt = now() + ttlMs;
        return result;
      }).finally(() => {
        inFlight = undefined;
      });
      return inFlight;
    },
  };
}
