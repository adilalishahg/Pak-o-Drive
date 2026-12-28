import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {shopCategoryLabel} from '../src/lib/shopCategoryLabel';
const source = (path: string) => readFileSync(path, 'utf8');

test('category labels are readable and retain acronym capitalization', () => {
  assert.equal(shopCategoryLabel('car-accessories'), 'Car Accessories');
  assert.equal(shopCategoryLabel('car_care-polish'), 'Car Care Polish');
  assert.equal(shopCategoryLabel('rgb-led-lights'), 'RGB LED Lights');
});
test('mobile navigation does not obscure merchandise and chat entry remains available', () => {
  const css = source('src/app/globals.css');
  assert.match(css, /header\.pd-storefront-header\.sticky[\s\S]*?background-color: #fff !important/);
  assert.match(css, /body:has\(\.pd-storefront-header\) \.floating-cart-btn-pill,[\s\S]*?\.chat-widget-root:not\(\.is-open\) \{ display: none !important/);
  assert.match(source('src/components/layout/MobileNavDrawer.tsx'), /pakodrive:open-product-chat/);
});
test('related carousel only scrolls when a third card exists and tap targets remain 44px', () => {
  const css = source('src/app/globals.css');
  assert.match(css, /data-scrollable="no".*overflow-x: visible/);
  assert.match(css, /\.product-card-btn \{ min-height: var\(--pd-target-min\) !important/);
  assert.match(source('src/styles/design-tokens.css'), /--pd-target-min: 44px/);
  assert.match(source('src/components/product/RelatedProductsSection.tsx'), /data-scrollable=\{relatedProducts\.length > 2/);
});
test('home cards use approved review summaries instead of imported counters', () => {
  const cache = source('src/lib/cache.ts');
  assert.match(cache, /getCachedHomeProducts[\s\S]*?withApprovedRatings\(list\)/);
  assert.match(cache, /home-products-curated-v4/);
});
