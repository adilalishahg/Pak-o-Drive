import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import Product from '../src/models/Product';
import {
  createCatalogCache,
  MAX_SEARCH_LOG_BODY_BYTES,
  normalizeSearchQuery,
  parseOptionalNumber,
  parseProductPagination,
  readSearchLogBody,
} from '../src/lib/searchSafety';
import { expandSearchQuery } from '../src/lib/searchDictionary';
import { checkSearchRateLimit } from '../src/lib/searchRateLimit';
import { GET as suggestionsGet } from '../src/app/api/search/suggestions/route';
import { POST as searchReport } from '../src/app/api/search/unfulfilled/route';
import { GET as productsGet } from '../src/app/api/products/route';

const url = (route: string, params: Record<string, string> = {}) =>
  'https://example.test/api/' + route + '?' + new URLSearchParams(params);
const request = (route: string, params: Record<string,string> = {}, ip = '198.51.100.21') =>
  new Request(url(route, params), { headers: { 'x-real-ip': ip } });

test('search inputs are bounded, typed, normalized and reject controls', () => {
  assert.equal(normalizeSearchQuery('  car   lights '), 'car lights');
  assert.equal(normalizeSearchQuery('Ｔ１０ LED'), 'T10 LED');
  assert.equal(normalizeSearchQuery('   '), '');
  assert.equal(normalizeSearchQuery('گاڑی کی لائٹ'), 'گاڑی کی لائٹ');
  for (const bad of [null, {}, ['LED'], 'a'.repeat(97), 'a\nb', 'a '.repeat(13)]) {
    assert.equal(normalizeSearchQuery(bad), null);
  }
  assert.doesNotThrow(() => expandSearchQuery('constructor __proto__ toString'));
  assert.ok(expandSearchQuery('sheesha').includes('mirror'));
});

test('catalog pagination and numeric filters reject malformed or excessive work', () => {
  assert.deepEqual(parseProductPagination(new URLSearchParams('page=2&limit=24')), { page: 2, limit: 24, skip: 24 });
  assert.deepEqual(parseProductPagination(new URLSearchParams()), { page: 1, limit: 12, skip: 0 });
  for (const bad of ['page=0', 'limit=0', 'page=1000000&limit=100', 'limit=101', 'limit=12xyz', 'page=1.5']) {
    assert.equal(parseProductPagination(new URLSearchParams(bad)), null);
  }
  assert.equal(parseOptionalNumber('0', 0, 10), 0);
  assert.equal(parseOptionalNumber('4.5', 0, 5), 4.5);
  assert.equal(parseOptionalNumber(null, 0, 5), undefined);
  for (const bad of ['Infinity', 'NaN', '5e0', '-1', '2xyz', '5.1']) {
    assert.equal(parseOptionalNumber(bad, 0, 5), null);
  }
});

test('bounded catalog cache deduplicates cold loads, caches empty results, expires and retries failures', async () => {
  let clock = 0;
  let loads = 0;
  let fail = false;
  const cache = createCatalogCache(100, async () => {
    loads++;
    if (fail) throw new Error('fixture DB failure');
    return [];
  }, () => clock);
  assert.deepEqual(await Promise.all([cache.get(), cache.get(), cache.get()]), [[], [], []]);
  assert.equal(loads, 1);
  await cache.get();
  assert.equal(loads, 1, 'even an empty catalog stays cached');
  clock = 101;
  fail = true;
  await assert.rejects(cache.get());
  assert.equal(loads, 2);
  fail = false;
  assert.deepEqual(await cache.get(), []);
  assert.equal(loads, 3, 'failure did not poison cache or return stale data');
});

test('bounded report reader rejects oversize stream even without content-length', async () => {
  const req = new Request('https://example.test/search', { method: 'POST', body: new TextEncoder().encode('x'.repeat(MAX_SEARCH_LOG_BODY_BYTES + 1)) });
  await assert.rejects(readSearchLogBody(req), /too large/);
  const tiny = new Request('https://example.test/search', { method: 'POST', body: '{"query":"car light"}' });
  assert.deepEqual(await readSearchLogBody(tiny), { query: 'car light' });
});

test('public suggestions filter drafts and recheck fresh visibility/price before returning cached matches', async () => {
  const oldUri = process.env.MONGODB_URI;
  const cachedConnection = global.mongoose!.conn;
  process.env.MONGODB_URI = 'mongodb://127.0.0.1:1/test-never-connect';
  global.mongoose!.conn = mongoose;
  const first = { _id: '111111111111111111111111', status: 'published', name: 'Car Mirror', price: 100, slug: 'old-mirror', category: 'car' };
  const second = { _id: '222222222222222222222222', status: 'published', name: 'Car Mirror II', price: 200, slug: 'car-mirror-ii', category: 'car' };
  const draft = { _id: '333333333333333333333333', status: 'draft', name: 'Car Mirror Secret', price: 1, slug: 'draft', category: 'car' };
  let calls = 0;
  const m = mock.method(Product, 'find', ((filter: any) => {
    calls++;
    assert.deepEqual(filter.status, { $nin: ['draft', 'archived'] });
    const result = calls === 1
      ? [first, second, draft].filter(p => !filter.status.$nin.includes(p.status))
      : [{...second, price: 250}, {...first, status: 'archived'}].filter(p => !filter.status.$nin.includes(p.status) && filter._id.$in.includes(p._id));
    const chain = {
      select: () => chain,
      sort: () => chain,
      limit: (n: number) => { assert.equal(n, 2000); return chain; },
      maxTimeMS: (ms: number) => { assert.equal(ms, 2000); return chain; },
      lean: async () => result,
    };
    return chain;
  }) as any);
  try {
    const result = await suggestionsGet(request('search/suggestions', { q: 'car mirror' }));
    assert.equal(result.status, 200);
    const json = await result.json();
    assert.equal(json.isAiAssisted, false);
    assert.equal(result.headers.get('cache-control'), 'no-store');
    assert.deepEqual(json.products.map((p: any) => [p.id, p.price]), [[second._id, 250]]);
    assert.ok(!('searchKeywords' in json.products[0]));
    assert.equal(calls, 2);

    // A second suggestion within the TTL serves no stale cached result.
    const again = await suggestionsGet(request('search/suggestions', { q: 'car mirror' }));
    assert.equal((await again.json()).products[0].price, 250);
    assert.equal(calls, 3, 'catalog load reused, result visibility and price checked again');
  } finally {
    m.mock.restore();
    global.mongoose!.conn = cachedConnection;
    if (oldUri === undefined) delete process.env.MONGODB_URI;
    else process.env.MONGODB_URI = oldUri;
  }
});

test('bad public queries and malformed catalog filters return 400 without touching DB', async () => {
  const m = mock.method(Product, 'find', (() => { throw Error('unexpected DB query'); }) as any);
  try {
    const bad = await suggestionsGet(request('search/suggestions', { q: 'a'.repeat(97) }));
    assert.equal(bad.status, 400);
    assert.equal((await bad.json()).success, false);
    const empty = await suggestionsGet(request('search/suggestions'));
    assert.equal(empty.status, 200);
    for (const params of [
      { search: 'a'.repeat(97) }, { page: '1000000' }, { minPrice: 'abc' }, { minPrice: '12', maxPrice: '5' }, { rating: '9' },
    ]) {
      const result = await productsGet(request('products', params as Record<string,string>));
      assert.equal(result.status, 400, JSON.stringify(params));
    }
    assert.equal(m.mock.callCount(), 0);
  } finally { m.mock.restore(); }
});

test('unfulfilled reports validate content-type/body; skip accidental contact data and duplicate reports', async () => {
  const post = (body: unknown, contentType = 'application/json') => searchReport(new Request('https://example.test/api/search/unfulfilled', {
    method: 'POST', headers: { 'content-type': contentType, 'x-real-ip': '198.51.100.22' }, body: JSON.stringify(body),
  }));
  assert.equal((await post({ query: 'car' }, 'text/plain')).status, 415);
  assert.equal((await post({ query: 'x'.repeat(97) })).status, 400);
  assert.equal((await post({ query: ['car'] })).status, 400);
  assert.equal((await post({ query: 'customer@example.test' })).status, 200);
  assert.equal((await (await post({ query: '0300-1234567' })).json()).logged, false);
  assert.equal((await (await post({ query: 'specific test mirror', extra: 'ignored' })).json()).logged, true);
  assert.equal((await (await post({ query: 'Specific test mirror' })).json()).logged, false);
});

test('IP budget rejects excessive public requests with Retry-After', async () => {
  const ip = '198.51.100.23';
  for (let i = 0; i < 90; i++) {
    const result = await suggestionsGet(request('search/suggestions', {}, ip));
    assert.equal(result.status, 200);
  }
  const denied = await suggestionsGet(request('search/suggestions', {}, ip));
  assert.equal(denied.status, 429);
  assert.ok(Number(denied.headers.get('retry-after')) > 0);
});

test('global catalog budget also stops requests across rotating client IPs', () => {
  // Five earlier invalid requests count toward the total, so stop at first denial.
  let denied = false;
  let accepted = 0;
  for (let i = 0; i < 1010; i++) {
    const ip = `10.77.${Math.floor(i / 250)}.${i % 250 + 1}`;
    const result = checkSearchRateLimit(request('products', {}, ip), 'products');
    if (!result.allowed) {
      denied = true;
      assert.ok(result.retryAfter > 0);
      break;
    }
    accepted++;
  }
  assert.equal(denied, true);
  assert.ok(accepted > 900 && accepted <= 1000);
});
