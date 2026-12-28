import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import type { CategoryData } from '../src/types';
import { buildCategoryTree, flattenTreeWithIndentation } from '../src/lib/categoryTree';
import { buildEditableCategoryRows, categoryEditorValues, changedCategoryFields, findEditableCategory, mergeSavedCategory } from '../src/lib/adminCategoryEditor';

const parent: CategoryData = { id: '1', name: 'Car Accessories', slug: 'car-accessories', icon: 'fas fa-car', image: '/car.webp', productCount: 5 };
const perfume: CategoryData = { id: '2', name: 'Car Perfumes', slug: 'perfumes', icon: 'fas fa-spray-can', image: '/perfume.webp', parentCategory: 'car-accessories', description: 'Helpful intro', primaryKeyword: 'car perfumes', seoTitle: 'Car Perfumes in Pakistan', seoDescription: 'Actual description', imageAlt: 'Car fragrance', seoNoIndex: true, relatedKeywords: ['solar perfume'], productCount: 3 };

test('All hierarchy rows omit SEO values, but edit lookup joins original full record by ID', () => {
  const records = [parent, perfume];
  const rows = flattenTreeWithIndentation(buildCategoryTree(records));
  const selected = rows.find(row => row.id === perfume.id)!;
  assert.equal('seoTitle' in selected, false);
  assert.equal('image' in selected, false);
  const full = findEditableCategory(records, selected)!;
  assert.deepEqual(categoryEditorValues(full), categoryEditorValues(perfume));
  const hydrated = buildEditableCategoryRows(rows, records).find(row => row.id === perfume.id)!;
  assert.equal(hydrated.depth, 1);
  assert.equal(hydrated.seoTitle, perfume.seoTitle);
  assert.equal(hydrated.image, perfume.image);
  assert.equal(hydrated.seoNoIndex, true);
});

test('a stale public list cannot replace the fields returned by successful save', () => {
  const saved = { ...perfume, _id: '2', seoTitle: 'New title', seoDescription: 'New meta', productCount: 0 };
  const refreshed = mergeSavedCategory([parent, perfume], saved);
  const reopened = categoryEditorValues(findEditableCategory(refreshed, { id: '2' })!);
  assert.equal(reopened.seoTitle, 'New title');
  assert.equal(reopened.seoDescription, 'New meta');
  assert.equal(reopened.image, perfume.image);
  assert.equal(reopened.seoNoIndex, true);
  assert.equal(refreshed.find(row => row.id === '2')!.productCount, 3);
});

test('SEO-only edits send only modified fields and allow intentional clearing', () => {
  const values = categoryEditorValues(perfume);
  assert.deepEqual(changedCategoryFields(perfume, { ...values, seoTitle: 'New title', seoDescription: '' }), { seoTitle: 'New title', seoDescription: '' });
  assert.deepEqual(changedCategoryFields(perfume, values), {});
  assert.deepEqual(changedCategoryFields(perfume, { ...values, name: 'Updated category name' }), { name: 'Updated category name' });
  assert.deepEqual(changedCategoryFields(perfume, { ...values, seoNoIndex: false }), { seoNoIndex: false });
});

test('unknown ID must not accidentally resolve to another category by slug', () => {
  assert.equal(findEditableCategory([parent, perfume], { id: 'missing', slug: 'perfumes' }), undefined);
});


test('category PUT resolves only an explicitly provided icon and image error does not write storage', () => {
  const route = readFileSync(new URL('../src/app/api/categories/[id]/route.ts', import.meta.url), 'utf8');
  assert.match(route, /if \(body\.icon\) \{\s*body\.icon = await resolveCategoryIcon/);
  assert.doesNotMatch(route, /if \(body\.icon \|\| body\.name\)/);
  assert.match(route, /\$set: body/);
  const hook = readFileSync(new URL('../src/hooks/useAdminCategories.ts', import.meta.url), 'utf8');
  const handler = hook.slice(hook.indexOf('const markImageFailed'), hook.indexOf('const handleAutoPickIcon'));
  assert.doesNotMatch(handler, /fetch\(/);
});
