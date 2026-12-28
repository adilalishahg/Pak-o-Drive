import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import Product from '../src/models/Product';
import Review from '../src/models/Review';
import { loadShopStart } from '../src/lib/cache';
import { getAllDescendantSlugs } from '../src/lib/categoryTree';
import { DEFAULT_SHOP_FILTER_KEY, SHOP_PAGE_SIZE, hasShopSeed, shopFilterKey } from '../src/lib/shopNavigation';
import { GET } from '../src/app/api/products/route';

test('exact URL seed eliminates duplicate first-page request but never seeds another filter or page', () => {
  const categoryKey = shopFilterKey('car-accessories');
  assert.equal(categoryKey, 'view=cards&limit=24&category=car-accessories');
  assert.equal(hasShopSeed(categoryKey, 1, categoryKey, 22), true);
  assert.equal(hasShopSeed(categoryKey, 1, categoryKey, 0), true);
  assert.equal(hasShopSeed(categoryKey, 1, DEFAULT_SHOP_FILTER_KEY, 22), false);
  assert.equal(hasShopSeed(categoryKey, 2, categoryKey, 22), false);
  assert.equal(hasShopSeed(categoryKey, 1, categoryKey, -1), false);
  assert.equal(hasShopSeed(shopFilterKey('car-accessories', 'light'), 1, categoryKey, 22), false);
});

test('category descendants include grandchildren and terminate on corrupt cyclic records', () => {
  assert.deepEqual(getAllDescendantSlugs('car', [
    { slug: 'lights', parentCategory: 'car' },
    { slug: 'led', parentCategory: 'lights' },
    { slug: 'car', parentCategory: 'led' },
    { slug: 'phone', parentCategory: '' },
  ]), ['lights', 'led']);
});

test('cold category seed selects only public matching cards, counts once when full, uses approved ratings', async () => {
  const oldUri = process.env.MONGODB_URI;
  const oldConn = global.mongoose!.conn;
  process.env.MONGODB_URI = 'mongodb://127.0.0.1:1/fixture';
  global.mongoose!.conn = mongoose;
  const fixture = Array.from({ length: 25 }, (_, i) => ({
    _id: new mongoose.Types.ObjectId(), name: 'Fixture ' + i, category: 'car', price: i + 1,
    stock: 1, rating: 5, reviewsCount: 99,
  }));
  let length = 22;
  const find = mock.method(Product, 'find', ((query: any) => {
    assert.deepEqual(query.status, { $nin: ['draft', 'archived'] });
    assert.deepEqual(query.$or, [{ category: { $in: ['car', 'lights'] } }, { subcategory: { $in: ['car', 'lights'] } }]);
    const chain = {
      select: (projection: string) => { assert.ok(!projection.includes('purchaseCost')); return chain; },
      sort: (order: any) => { assert.deepEqual(order, { createdAt: -1, _id: -1 }); return chain; },
      limit: (n: number) => { assert.equal(n, SHOP_PAGE_SIZE + 1); return chain; },
      maxTimeMS: () => chain,
      lean: async () => fixture.slice(0, length),
    };
    return chain;
  }) as any);
  const count = mock.method(Product, 'countDocuments', (() => ({ maxTimeMS: async () => 27 })) as any);
  const aggregate = mock.method(Review, 'aggregate', ((pipeline: any) => {
    assert.equal(pipeline[0].$match.isApproved, true);
    return { option: async () => [{ _id: fixture[0]._id, average: 4, total: 2 }] };
  }) as any);
  try {
    const small = await loadShopStart(['car', 'lights']);
    assert.equal(small.total, 22);
    assert.equal(small.items.length, 22);
    assert.equal(count.mock.callCount(), 0);
    assert.deepEqual([small.items[0].rating, small.items[0].reviewsCount], [4, 2]);
    assert.deepEqual([small.items[1].rating, small.items[1].reviewsCount], [0, 0]);
    length = 25;
    const full = await loadShopStart(['car', 'lights']);
    assert.equal(full.total, 27);
    assert.equal(full.items.length, 24);
    assert.equal(count.mock.callCount(), 1);
    assert.equal(find.mock.callCount(), 2);
  } finally {
    find.mock.restore(); count.mock.restore(); aggregate.mock.restore();
    global.mongoose!.conn = oldConn;
    if (oldUri === undefined) delete process.env.MONGODB_URI; else process.env.MONGODB_URI = oldUri;
  }
});
