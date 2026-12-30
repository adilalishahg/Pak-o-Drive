import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { relatedProductCriteria, categoryGuideCriteria, FRAGRANCE_GUIDE_SLUG } from '../src/lib/shoppingRelevance';

test('charger candidates match real product type instead of broad automotive category', () => {
  const result = relatedProductCriteria('3-Port Car Quick Charger – QC 3.0 & USB-C PD 20W', 'car-accessories', '')!;
  const pattern = result.name!;
  assert.ok(pattern.test('USB-C Wall Charger'));
  assert.ok(!pattern.test('7CF Leather & Tyre Wax Polish Spray'));
  assert.ok(!pattern.test('3M Heavy Duty Double Sided Foam Tape'));
  assert.ok(!pattern.test('Solar Horse Car Perfume'));
});

test('fragrance candidates accommodate real title variants without arbitrary spray matching', () => {
  const pattern = relatedProductCriteria('Solar Dual Ring Rotating Car Air Freshner Blue Ducks', 'car-accessories', 'perfumes')!.name!;
  for (const name of ['Vintage Hot Rod Solar Car Perfume', 'Al Arabia Aseel Luxury Room & Car Spray', 'BUSHIN Dashboard Perfume Diffuser']) assert.ok(pattern.test(name));
  assert.ok(!pattern.test('Aim High Gloss Multi Purpose Spray Paint'));
});

test('unknown type uses exact subcategory or parent category; empty gives no query', () => {
  assert.deepEqual(relatedProductCriteria('Unrecognized accessory', 'car-accessories', 'specific-type'), {$or:[{category:'specific-type'},{subcategory:'specific-type'}]});
  assert.deepEqual(relatedProductCriteria('Unrecognized accessory', 'car-accessories', ''), {$or:[{category:'car-accessories'},{subcategory:'car-accessories'}]});
  assert.equal(relatedProductCriteria('', '', ''), null);
});

test('perfume category only links the audited published fragrance guide, not generic car tags', () => {
  assert.deepEqual(categoryGuideCriteria('perfumes','Car Perfumes & Fresheners'), {hub:'auto',slug:FRAGRANCE_GUIDE_SLUG});
  const route = readFileSync(new URL('../src/app/category/[slug]/page.tsx',import.meta.url),'utf8');
  assert.match(route,/BlogPost.find\(\{ isPublished: true, \.\.\.guideCriteria \}\)/);
});

test('related list preserves public filtering, positive stock, self exclusion and approved ratings', () => {
  const cache = readFileSync(new URL('../src/lib/cache.ts',import.meta.url),'utf8');
  const related = cache.slice(cache.indexOf('const relatedProductsFetcher'),cache.indexOf('export const getCachedHomeProducts'));
  assert.match(related,/\.\.\.publicProductFilter/);
  assert.match(related,/seoNoIndex: \{ \$ne: true \}/);
  assert.match(related,/stock: \{ \$gt: 0 \}/);
  assert.match(related,/query\._id = \{ \$ne: exc \}/);
  assert.match(related,/\.limit\(4\)/);
  assert.match(related,/withApprovedRatings\(relatedObj\)/);
});
test('shared template cannot imply author verification, testing or technician credentials', () => {
  const source = readFileSync(new URL('../src/components/blog/BlogPostTemplate.tsx',import.meta.url),'utf8');
  assert.doesNotMatch(source,/verified automotive specialist|verified editorial lead|automotive technician|roads & heat certified|tested and verified|senior technical researcher|instant fitment check/i);
  assert.match(source,/post\.author \|\| 'Pak-o-Drive Editorial'/);
  assert.match(source,/WhatsApp product enquiries/);
});
