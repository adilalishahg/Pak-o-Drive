import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { ProductCardModern } from '../src/components/product/ProductCardModern';
import { ProductCardCleanWhite } from '../src/components/product/ProductCardCleanWhite';
import { buildProductOrGroupJsonLd } from '../src/lib/seo/structuredData';
import type { IProduct } from '../src/types';

const product = {
  _id: '123456789012345678901234',
  name: 'QA Accessory',
  slug: 'qa-accessory',
  description: 'Synthetic product detail.',
  price: 799,
  originalPrice: 799,
  stock: 50,
  image: '/img/product-placeholder.png',
  category: 'car-accessories',
  images: [],
} as IProduct;
const noop = () => {};
const props = {
  product,
  formattedId: product.slug!,
  adding: false,
  displayImage: product.image,
  discountPercent: 0,
  inWishlist: false,
  handleAddToCart: noop,
  handleMouseEnter: noop,
  handleMouseLeave: noop,
  handleCardClick: noop,
  handleToggleWishlist: noop,
  handleImageError: noop,
};

for (const [name, Card] of [['Modern', ProductCardModern], ['CleanWhite', ProductCardCleanWhite]] as const) {
  test(name + ' card retains name, real price, image alt, link and purchase action without partial microdata', () => {
    const markup = renderToStaticMarkup(createElement(Card, props));
    assert.match(markup, /<article/);
    assert.match(markup, /href="\/product\/qa-accessory"/);
    assert.match(markup, /alt="QA Accessory"/);
    assert.match(markup, /799/);
    assert.match(markup, /Add to Cart/);
    assert.doesNotMatch(markup, /\b(?:itemscope|itemtype|itemprop)\b/i);
  });
}

test('List card retains semantic article, purchase button and canonical link without partial microdata', () => {
  // The list card depends on browser context/router; the real 360px list-view
  // DOM is separately exercised by the isolated storefront UI QA harness.
  const src = readFileSync('src/components/product/ProductCardList.tsx', 'utf8');
  assert.match(src, /<article/);
  assert.match(src, /href=\{\x60\/product\/\$\{formattedId\}\x60\}/);
  assert.match(src, /alt=\{product.name\}/);
  assert.match(src, /product.price.toLocaleString\(\)/);
  assert.match(src, /handleAddToCart/);
  assert.doesNotMatch(src, /\b(?:itemScope|itemType|itemProp)\b/);
});

test('detail Product JSON-LD preserves genuine offer and does not fabricate reviews', () => {
  const schema = buildProductOrGroupJsonLd(product);
  assert.equal(schema['@type'], 'Product');
  assert.equal(schema.offers?.price, 799);
  assert.equal(schema.offers?.priceCurrency, 'PKR');
  assert.equal(schema.offers?.availability, 'https://schema.org/InStock');
  assert.equal(schema.aggregateRating, undefined);
  assert.equal(schema.review, undefined);
});
