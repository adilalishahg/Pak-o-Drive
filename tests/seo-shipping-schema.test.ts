import assert from 'node:assert/strict';
import test from 'node:test';
import { buildProductOrGroupJsonLd } from '../src/lib/seo/structuredData';
import { calculateDeliveryFee } from '../src/lib/shippingRates';
import type { IProduct } from '../src/types';

const siteUrl = 'https://www.pakodrive.pk';
const charger = {
  _id: '6b33849cca40af38ed852f10',
  name: 'QA 3-Port Car Charger',
  slug: 'qa-charger',
  description: 'Synthetic charger fixture for shipping schema regression.',
  price: 799,
  category: 'car-accessories',
  stock: 50,
  image: '/img/product-placeholder.png',
  images: [],
} as IProduct;

test('charger Offer preserves price, stock and return policy but omits optional nationwide shipping markup', () => {
  const { offers } = buildProductOrGroupJsonLd(charger, siteUrl, { returnWindowDays: 7 });
  assert.ok(offers);
  assert.equal(offers.price, 799);
  assert.equal(offers.priceCurrency, 'PKR');
  assert.equal(offers.availability, 'https://schema.org/InStock');
  assert.equal(offers.hasMerchantReturnPolicy.merchantReturnDays, 7);
  assert.equal(Object.hasOwn(offers, 'shippingDetails'), false);
  assert.equal(calculateDeliveryFee('Rawalpindi', 799).rate, 0);
  assert.equal(calculateDeliveryFee('Islamabad', 799).rate, 0);
  assert.equal(calculateDeliveryFee('Lahore', 799).rate, 200);
  assert.equal(calculateDeliveryFee('Karachi', 799).rate, 300);
});

test('no false nationwide rate/free-shipping promise at subtotal thresholds', () => {
  for (const price of [4999, 5000, 7999, 8000]) {
    const { offers } = buildProductOrGroupJsonLd({ ...charger, price }, siteUrl);
    assert.ok(offers);
    assert.equal(offers.price, price);
    assert.equal(Object.hasOwn(offers, 'shippingDetails'), false);
  }
  assert.equal(calculateDeliveryFee('Lahore', 5000).rate, 0);
  assert.equal(calculateDeliveryFee('Karachi', 5000).rate, 150);
  assert.equal(calculateDeliveryFee('Karachi', 8000).rate, 0);
});

test('variant offers also omit false rates while preserving actual price and stock state', () => {
  const group = buildProductOrGroupJsonLd({
    ...charger,
    variants: [
      { name: 'Black', price: 799, stock: 50 },
      { name: 'White', price: 899, stock: 0 },
    ],
  }, siteUrl, { returnWindowDays: 5 });
  assert.equal(group['@type'], 'ProductGroup');
  assert.ok(group.hasVariant);
  assert.deepEqual(group.hasVariant.map(v => v.offers.price), [799, 899]);
  assert.deepEqual(group.hasVariant.map(v => v.offers.availability), [
    'https://schema.org/InStock', 'https://schema.org/OutOfStock',
  ]);
  for (const variant of group.hasVariant) {
    assert.equal(Object.hasOwn(variant.offers, 'shippingDetails'), false);
    assert.equal(variant.offers.hasMerchantReturnPolicy.merchantReturnDays, 5);
  }
});
