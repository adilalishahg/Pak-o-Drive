import { test } from 'node:test';
import assert from 'node:assert/strict';
import { guideProductSlugs, PRODUCT_SLUGS, selectCuratedProducts, TWIN_CITIES_PRODUCT_SHORTCUTS, type CuratedProduct } from '../src/lib/seo/guideShopping';

test('existing fragrance guide receives related in-catalog perfume alternatives', () => {
  assert.deepEqual(guideProductSlugs('solar-powered-car-air-fresheners-vs-traditional-perfume-sprays-9677'), [
    PRODUCT_SLUGS.perfumeTank, PRODUCT_SLUGS.perfumeBike, PRODUCT_SLUGS.perfumeDucks, PRODUCT_SLUGS.perfumeSpray,
  ]);
});

test('cleaning and paint guides have relevant, distinct items', () => {
  assert.deepEqual(guideProductSlugs('complete-diy-car-interior-deep-cleaning-guide'), [PRODUCT_SLUGS.foam, PRODUCT_SLUGS.dashboard, PRODUCT_SLUGS.microfiber]);
  assert.deepEqual(guideProductSlugs('car-paint-swirl-marks-scratch-repair-polishing-vs-ceramic-wax'), [PRODUCT_SLUGS.wax, PRODUCT_SLUGS.microfiber]);
});

test('no unrelated products on alignment, emergency tools, tyre blowout and fog guides', () => {
  for (const topic of [
    'wheel-balancing-alignment-suspension-noises-pakistani-roads-6947',
    'top-7-essential-car-emergency-tools-family-vehicle-pakistan',
    'preventing-highway-tyre-blowouts-extreme-summer-psi-formula-4927',
    'm2-motorway-smog-driving-rules-fog-lights-defogger-2227',
    'fog-led-headlight-upgrade-emergency-guide',
  ]) assert.deepEqual(guideProductSlugs(topic), []);
});

test('lighting and mounting tape match exact distinct types', () => {
  assert.deepEqual(guideProductSlugs('led-headlights-for-your-car'), [PRODUCT_SLUGS.headlight]);
  assert.deepEqual(guideProductSlugs('daytime-running-lights-guide'), [PRODUCT_SLUGS.drl]);
  assert.deepEqual(guideProductSlugs('parking-lights-guide'), [PRODUCT_SLUGS.parking]);
  assert.deepEqual(guideProductSlugs('double-sided-foam-tape-guide'), [PRODUCT_SLUGS.tape]);
});

test('shortcuts include perfume, lighting and tape with no duplicates', () => {
  assert.equal(new Set(TWIN_CITIES_PRODUCT_SHORTCUTS).size, TWIN_CITIES_PRODUCT_SHORTCUTS.length);
  assert.ok(TWIN_CITIES_PRODUCT_SHORTCUTS.includes(PRODUCT_SLUGS.tape));
  assert.ok(TWIN_CITIES_PRODUCT_SHORTCUTS.includes(PRODUCT_SLUGS.drl));
  assert.ok(TWIN_CITIES_PRODUCT_SHORTCUTS.includes(PRODUCT_SLUGS.perfumeBike));
});

function product(slug: string, changes: Partial<CuratedProduct> = {}): CuratedProduct {
  return { _id: slug, slug, name: slug, stock: 1, price: 100, status: 'published', ...changes };
}

test('curated selection preserves order and excludes hidden, unavailable and duplicate products', () => {
  const candidates = [product('e'), product('b', {status:'draft'}), product('a'), product('c', {stock:0}), product('d', {seoNoIndex:true}), product('f', {status:'archived'}), product('g', {status:undefined}), product('h', {price:NaN})];
  assert.deepEqual(selectCuratedProducts(['a','b','c','d','f','g','a','e','h'], candidates, 9).map(x => x.slug), ['a','g','e']);
  assert.deepEqual(selectCuratedProducts(['a','g','e'], candidates, 2).map(x => x.slug), ['a','g']);
});
