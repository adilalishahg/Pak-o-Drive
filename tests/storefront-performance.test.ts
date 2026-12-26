import assert from 'node:assert/strict';
import test from 'node:test';
import { cloudinaryLoader, responsiveCloudinarySrcSet } from '../src/lib/responsiveCloudinary.ts';
import { calculateDeliveryFee } from '../src/lib/shippingRates.ts';

test('Cloudinary uses different responsive widths without cropping the product', () => {
  const url = 'https://res.cloudinary.com/example/image/upload/v123/mother-led.webp';
  const set = responsiveCloudinarySrcSet(url)!;
  for (const width of [160, 320, 640, 1280, 1600]) {
    assert.ok(set.includes(`c_limit,w_${width},fl_immutable_cache/v123/mother-led.webp ${width}w`));
  }
  assert.ok(set.includes('f_auto'));
  assert.ok(!set.includes('c_fill'));
});
test('non-Cloudinary, signed and already optimized image URLs are unchanged', () => {
  for (const url of ['/img/example.png', 'https://res.cloudinary.com/example/image/upload/s--signature--/v1/a.png', 'https://res.cloudinary.com/example/image/upload/f_auto,w_320/v1/a.png']) {
    assert.equal(cloudinaryLoader({src:url,width:480}), url);
    assert.equal(responsiveCloudinarySrcSet(url), undefined);
  }
});
test('shipping remains free for local buyers, with regional thresholds preserved', () => {
  assert.equal(calculateDeliveryFee('Rawalpindi', 299).rate, 0);
  assert.equal(calculateDeliveryFee('Islamabad', 299).rate, 0);
  assert.equal(calculateDeliveryFee('Lahore', 4999).rate, 200);
  assert.equal(calculateDeliveryFee('Lahore', 5000).rate, 0);
  assert.equal(calculateDeliveryFee('Karachi', 5000).rate, 150);
  assert.equal(calculateDeliveryFee('Karachi', 8000).rate, 0);
  assert.equal(calculateDeliveryFee('Quetta', 5000).rate, 175);
});

test('rendered product image has responsive source candidates and fill geometry', async () => {
  const { createElement } = await import('react');
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { OptimizedImage } = await import('../src/components/common/OptimizedImage');
  const markup = renderToStaticMarkup(createElement(OptimizedImage, {
    src:'https://res.cloudinary.com/example/image/upload/v1/product.webp',
    alt:'Product', fill:true, sizes:'50vw', priority:true, style:{objectFit:'contain'}
  }));
  assert.match(markup, /srcSet=/);
  assert.match(markup, /160w/);
  assert.match(markup, /1600w/);
  assert.match(markup, /position:absolute/);
  assert.match(markup, /fetchPriority="high"/);
});
