import type { CategoryData } from '@/types';
import type { FlattenedCategoryOption } from './categoryTree';

type CategorySelection = { id?: string; _id?: string; slug?: string };

export function normalizeAdminCategory(category: CategoryData): CategoryData {
  return { ...category, id: String(category._id || category.id || category.slug) };
}

/** The hierarchy rows are navigation summaries; never hydrate an editor from one. */
export function findEditableCategory(
  records: readonly CategoryData[], selected: CategorySelection
): CategoryData | undefined {
  const id = selected._id || selected.id;
  return id
    ? records.find(record => (record._id || record.id) === id)
    : records.find(record => record.slug === selected.slug);
}

/** Join full category data to layout-only rows, preserving both images and hierarchy. */
export function buildEditableCategoryRows(
  rows: readonly FlattenedCategoryOption[], records: readonly CategoryData[]
) {
  return rows.flatMap(row => {
    const record = findEditableCategory(records, row);
    return record ? [{ ...row, ...record, depth: row.depth, label: row.label, totalProductCount: row.totalProductCount }] : [];
  });
}

/** A successful PUT/POST response is more authoritative than a cached public list. */
export function mergeSavedCategory(
  records: readonly CategoryData[], saved?: CategoryData
): CategoryData[] {
  const normalized = records.map(normalizeAdminCategory);
  if (!saved) return normalized;
  const current = normalizeAdminCategory(saved);
  const existing = findEditableCategory(normalized, current);
  if (!existing) return [...normalized, current];
  return normalized.map(record => record.id === existing.id
    ? { ...record, ...current, productCount: record.productCount }
    : record);
}

export function categoryEditorValues(category: CategoryData) {
  return {
    name: category.name || '',
    slug: category.slug || '',
    icon: category.icon || 'fas fa-tag',
    image: category.image || '',
    parentCategory: category.parentCategory || '',
    description: (category.description || '').trim(),
    primaryKeyword: (category.primaryKeyword || '').trim(),
    seoTitle: (category.seoTitle || '').trim(),
    seoDescription: (category.seoDescription || '').trim(),
    imageAlt: (category.imageAlt || '').trim(),
    seoNoIndex: Boolean(category.seoNoIndex),
  };
}

/** Preserve untouched fields (including icon, image and indexing flag) on SEO-only edits. */
export function changedCategoryFields(
  original: CategoryData, values: ReturnType<typeof categoryEditorValues>
) {
  const before = categoryEditorValues(original);
  return Object.fromEntries(Object.entries(values).filter(([key, value]) =>
    before[key as keyof typeof before] !== value
  ));
}
