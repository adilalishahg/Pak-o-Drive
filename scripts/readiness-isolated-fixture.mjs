/** Seed the dedicated, empty QA catalog inside the offline GitHub Docker namespace. */
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { ensureCatalogIndexes } from './ensure-catalog-indexes.mjs';

const expectedUri = 'mongodb://127.0.0.1:27017/readiness_qa_catalog?replicaSet=readiness-qa';
assert.equal(process.env.READINESS_SEED_CONFIRM, 'ISOLATED_SYNTHETIC_ONLY');
assert.equal(process.env.MONGODB_URI, expectedUri, 'Only disposable local readiness catalog is accepted');
await mongoose.connect(expectedUri, { serverSelectionTimeoutMS: 10_000 });
try {
  const db = mongoose.connection.db;
  assert.equal(db.databaseName, 'readiness_qa_catalog');
  const hello = await db.admin().command({ hello: 1 });
  assert.equal(hello.setName, 'readiness-qa');
  assert.equal(hello.isWritablePrimary, true);
  assert.equal((await db.listCollections({}, { nameOnly: true }).toArray()).length, 0, 'Refusing to seed nonempty DB');
  const category = 'qa-accessories';
  const total = 120;
  const products = Array.from({ length: total }, (_, i) => ({
    name: 'QA Accessory ' + (i + 1),
    slug: 'qa-product-' + (i + 1),
    description: 'Synthetic product fixture for isolated checkout and storefront readiness testing.',
    price: 500 + i * 25,
    originalPrice: 600 + i * 25,
    category,
    subcategory: '',
    image: '/img/product-placeholder.png',
    images: ['/img/product-placeholder.png'],
    imageAlts: ['Synthetic placeholder'],
    variants: [],
    features: ['Synthetic test only'],
    stock: 20,
    status: 'published',
    seoNoIndex: false,
    rating: 0,
    reviewsCount: 0,
    isNewArrival: i < 12,
    isFeatured: i < 8,
    isTopSelling: i >= 8 && i < 16,
    createdAt: new Date(1_700_000_000_000 + i * 1000),
    updatedAt: new Date(1_700_000_000_000 + i * 1000),
  }));
  const collection = db.collection('products');
  await collection.insertMany(products);
  await ensureCatalogIndexes(collection);
  await db.collection('categories').insertOne({
    name: 'QA Accessories', slug: category, icon: 'fas fa-tag', parentCategory: '',
    image: '/img/product-placeholder.png', description: 'Synthetic fixture category',
    isActive: true, productCount: total,
  });
  await db.collection('siteinfos').insertOne({
    siteName: 'Pakodrive QA', siteTagline: 'Isolated synthetic storefront test',
    website: 'http://127.0.0.1:3578', logoText: 'Pakodrive QA',
    seoTitle: 'Pakodrive QA', seoDescription: 'Synthetic isolated test, not a live shop.',
    city: 'Rawalpindi', country: 'Pakistan',
    phone: '', whatsapp: '', facebook: '', instagram: '', tiktok: '',
    shippingPolicy: '## Shipping Policy\n\n### Shipping Charges\n- Free shipping on orders above PKR 5,000\n- Standard shipping: PKR 200 for orders below PKR 5,000\n\n### Tracking\nSynthetic tracking copy',
    returnPolicy: '## Return Policy\n\nWe offer a hassle-free **30-day return policy**.\n\n- Product not as described\n\n1. Contact us via WhatsApp or email within 30 days\n2. Share your order ID and reason for return',
    termsConditions: '## Terms & Conditions\n\n### Returns\n- 30-day return policy on all products\n- Items must be in original condition and packaging',
  });
  assert.equal(await collection.countDocuments({ status: 'published' }), total);
  assert.equal(await db.collection('orders').countDocuments(), 0);
  console.log(JSON.stringify({ syntheticPublishedProducts: total, orders: 0, category, sampleSlug: 'qa-product-1' }));
} finally {
  await mongoose.disconnect();
}
