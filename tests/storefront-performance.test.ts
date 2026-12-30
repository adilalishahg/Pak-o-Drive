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
test('shipping remains free for local buyers, with the approved nationwide threshold', () => {
  assert.equal(calculateDeliveryFee('Rawalpindi', 299).rate, 0);
  assert.equal(calculateDeliveryFee('Islamabad', 299).rate, 0);
  assert.equal(calculateDeliveryFee('Lahore', 4999).rate, 200);
  assert.equal(calculateDeliveryFee('Lahore', 5000).rate, 0);
  assert.equal(calculateDeliveryFee('Karachi', 5000).rate, 0);
  assert.equal(calculateDeliveryFee('Karachi', 8000).rate, 0);
  assert.equal(calculateDeliveryFee('Quetta', 5000).rate, 0);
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

test('home strip uses responsive category images without starting motion for reduced-motion visitors', async () => {
  const { readFileSync } = await import('node:fs');
  const source = readFileSync('src/components/home/HomeCleanCategoryStrip.tsx', 'utf8');
  assert.match(source, /<OptimizedImage\s+src=\{cat\.image\}/);
  assert.match(source, /sizes="205px"/);
  assert.match(source, /prefers-reduced-motion: reduce/);
});

test('local guidance covers existing categories with category-specific advice', async () => {
  const { LOCAL_CATEGORY_CONTENT } = await import('../src/lib/seo/localCategoryContent.ts');
  for (const slug of ['car-accessories', 'car-lights', 'car-care-polish', 'perfumes', 'exterior-mirrors']) {
    assert.match(LOCAL_CATEGORY_CONTENT[slug].heading, /Rawalpindi & Islamabad/);
    assert.ok(LOCAL_CATEGORY_CONTENT[slug].tip.length > 40);
  }
  assert.match(LOCAL_CATEGORY_CONTENT['car-lights'].body, /H4, H7, H11 and 9005/);
  assert.match(LOCAL_CATEGORY_CONTENT['exterior-mirrors'].body, /Mehran/);
});

test('sitemap index has fixed child maps and does not need database connection', async () => {
  const { readFileSync } = await import('node:fs');
  const source = readFileSync('src/lib/seo/sitemapBuilder.ts', 'utf8');
  const body = source.split('export async function buildSitemapIndexXml')[1].split('export async function buildPagesSitemapXml')[0];
  assert.doesNotMatch(body, /await dbConnect|findOne/);
  for (const path of ['sitemap-pages.xml','sitemap-categories.xml','sitemap-products.xml','sitemap-blog.xml']) assert.ok(body.includes(path));
});

test('optional icon libraries are conditional, while admin preview keeps all options', async () => {
  const { iconStylesheetsFor } = await import('../src/lib/iconStylesheets.ts');
  assert.equal(iconStylesheetsFor('fontawesome').length, 0);
  assert.equal(iconStylesheetsFor('remix').length, 1);
  assert.equal(iconStylesheetsFor('phosphor').length, 2);
  assert.equal(iconStylesheetsFor('fontawesome', true).length, 4);
});
test('bundle recommendation thumbnails are responsive and legacy missing assets exist', async () => {
  const { readFileSync, existsSync } = await import('node:fs');
  const source = readFileSync('src/components/product/FrequentlyBoughtTogether.tsx', 'utf8');
  assert.equal((source.match(/<OptimizedImage/g)||[]).length, 2);
  assert.equal((source.match(/sizes="54px"/g)||[]).length, 2);
  assert.ok(existsSync('public/7cf-bundle-deal.webp'));
  assert.ok(existsSync('public/img/product-placeholder.png'));
});
test('hero renders with a stable initial track and accessible dot controls', async () => {
  const { readFileSync } = await import('node:fs');
  const source = readFileSync('src/components/common/SmooothyHeroSlider.tsx', 'utf8');
  assert.match(source, /left: isLoopable \? '-100%' : '0'/);
  assert.match(source, /minHeight: '24px'/);
  assert.match(source, /aria-current/);
  assert.match(source, /prefers-reduced-motion/);
  const engine = readFileSync('src/lib/smooothy.ts', 'utf8');
  assert.match(engine, /relativeX === 0 \? 'none'/);
});


test('gallery alt text follows image URL rather than repeating cover caption', async () => {
  const { buildGalleryImageAltMap } = await import('../src/lib/galleryImageAlts.ts');
  const alts = buildGalleryImageAltMap('/cover.webp', ['/side.webp', '/cover.webp', '/back.webp'], ['Cover', 'Side', 'Duplicate', 'Back']);
  assert.deepEqual(alts, { '/cover.webp': 'Cover', '/side.webp': 'Side', '/back.webp': 'Back' });
  assert.deepEqual(buildGalleryImageAltMap('/cover.webp', ['/side.webp'], ['  ', 'Side']), { '/side.webp': 'Side' });
});

test('gallery requests full-sized image only for selected media and never preloads raw URLs', async () => {
  const { readFileSync } = await import('node:fs');
  const hook = readFileSync('src/hooks/useProductImageGallery.ts', 'utf8');
  assert.doesNotMatch(hook, /new window\.Image/);
  const gallery = readFileSync('src/components/product/ProductImageGallery.tsx','utf8');
  assert.match(gallery, /if \(!isItemActive\) return null/);
  assert.match(gallery, /imageAltByUrl\[item\.url\]/);
  assert.match(gallery, /sizes="60px"/);
});

test('initial paint avoids native scroll reset, raw desktop Lenis bundle and entry animations', async () => {
  const { readFileSync } = await import('node:fs');
  const scroll = readFileSync('src/components/common/SmoothScrollProvider.tsx','utf8');
  assert.ok(scroll.indexOf('if (previousPathnameRef.current === pathname) return;') < scroll.indexOf('window.scrollTo({ top: 0'));
  assert.match(scroll, /void import\('lenis'\)/);
  const css=readFileSync('src/app/globals.css','utf8');
  assert.match(css, /\.product-card-anim \{[^}]*opacity: 1;[^}]*transform: none;/s);
  const home=readFileSync('src/components/home/CategoryProductsBlock.tsx','utf8');
  assert.doesNotMatch(home, /priority=\{secIdx/);
});

test('storefront fonts are WOFF2, and stock message uses actual count without fabricated viewers', async () => {
  const { readFileSync } = await import('node:fs');
  for (const weight of ['Regular','Bold']) {
    const file = readFileSync(`src/lib/fonts/Inter-${weight}.woff2`);
    assert.equal(file.subarray(0,4).toString(), 'wOF2');
    assert.ok(file.length < readFileSync(`src/lib/fonts/Inter-${weight}.ttf`).length);
  }
  const stock = readFileSync('src/components/product/StockUrgencyBanner.tsx','utf8');
  assert.doesNotMatch(stock, /14 people|High Demand|Selling Fast/);
  assert.match(stock, /stock === 1/);
});
