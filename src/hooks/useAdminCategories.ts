'use client';

import { useState, useEffect, useMemo } from 'react';
import { CategoryData } from '@/types';
import { buildEditableCategoryRows, categoryEditorValues, changedCategoryFields, findEditableCategory, mergeSavedCategory } from '@/lib/adminCategoryEditor';
import { optimizeImageBeforeUpload } from '@/utils/imageOptimizer';
import { getBestCategoryIcon } from '@/lib/categoryIconService';
import {
  buildCategoryTree,
  flattenTreeWithIndentation,
  validateNoCircularParent,
  CategoryTreeNode,
  FlattenedCategoryOption,
} from '@/lib/categoryTree';

export function useAdminCategories() {
  const [categories, setCategories] = useState<CategoryData[]>([]);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [icon, setIcon] = useState('fas fa-tag');
  const [image, setImage] = useState('');
  const [parentCategory, setParentCategory] = useState('');
  const [description, setDescription] = useState('');
  const [primaryKeyword, setPrimaryKeyword] = useState('');
  const [seoTitle, setSeoTitle] = useState('');
  const [seoDescription, setSeoDescription] = useState('');
  const [imageAlt, setImageAlt] = useState('');
  const [seoNoIndex, setSeoNoIndex] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [editingCategory, setEditingCategory] = useState<CategoryData | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; name: string; productCount?: number } | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [filterMode, setFilterMode] = useState<'all' | 'roots' | 'subs'>('all');
  const [seeding, setSeeding] = useState(false);
  const [iconPaletteOpen, setIconPaletteOpen] = useState(false);

  useEffect(() => {
    fetchCategories();
  }, []);

  async function fetchCategories(savedCategory?: CategoryData) {
    try {
      setLoading(true);
      const res = await fetch('/api/categories', { cache: 'no-store' });
      const json = await res.json();
      if (json.success) {
        setCategories(mergeSavedCategory(json.data || [], savedCategory));
      } else {
        throw new Error(json.error || 'Failed to fetch categories');
      }
    } catch (err: any) {
      setError(err.message || 'Error loading categories.');
    } finally {
      setLoading(false);
    }
  }

  const generateSlug = (val: string) =>
    val.toLowerCase().trim().replace(/[^a-z0-9\s-]/g, '').replace(/\s+/g, '-');

  const handleNameChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setName(val);
    if (!editingCategory) {
      setSlug(generateSlug(val));
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    setError('');
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('folder', 'categories');

      const res = await fetch('/api/upload', {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();
      if (data.url) {
        setImage(data.url);
      } else {
        throw new Error(data.error || 'Upload failed');
      }
    } catch (err: any) {
      setError(err.message || 'Image upload error');
    } finally {
      setUploading(false);
    }
  };

  const markImageFailed = (catId: string) => {
    if (!catId) return;
    setFailedImages((prev) => ({ ...prev, [catId]: true }));
    // A transient image fetch failure must never erase the stored image URL.
    // Keep the fallback icon for this view; administrators can explicitly edit the image.
  };

  const handleAutoPickIcon = () => {
    const suggested = getBestCategoryIcon(name);
    setIcon(suggested || 'fas fa-tag');
  };

  const scrollToForm = () => {
    setTimeout(() => {
      const formCard = document.getElementById('category-form-card');
      if (formCard) {
        formCard.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 50);
  };

  const handleStartEdit = (selection: Pick<CategoryData, 'id' | '_id' | 'slug'>) => {
    const cat = findEditableCategory(categories, selection);
    if (!cat) {
      setError('Category is no longer available. Refresh the list and try again.');
      return;
    }
    setError('');
    const values = categoryEditorValues(cat);
    setEditingCategory(cat);
    setName(values.name);
    setSlug(values.slug);
    setIcon(values.icon);
    setImage(values.image);
    setParentCategory(values.parentCategory);
    setDescription(values.description);
    setPrimaryKeyword(values.primaryKeyword);
    setSeoTitle(values.seoTitle);
    setSeoDescription(values.seoDescription);
    setImageAlt(values.imageAlt);
    setSeoNoIndex(values.seoNoIndex);
    scrollToForm();
  };

  const handleQuickAddSubcategory = (parentCatSlug: string) => {
    setEditingCategory(null);
    setName('');
    setSlug('');
    setIcon('fas fa-tag');
    setImage('');
    setParentCategory(parentCatSlug);
    setDescription('');
    setPrimaryKeyword('');
    setSeoTitle('');
    setSeoDescription('');
    setImageAlt('');
    setSeoNoIndex(false);
    scrollToForm();
  };

  const handleCancelEdit = () => {
    setEditingCategory(null);
    setName('');
    setSlug('');
    setIcon('fas fa-tag');
    setImage('');
    setParentCategory('');
    setDescription('');
    setPrimaryKeyword('');
    setSeoTitle('');
    setSeoDescription('');
    setImageAlt('');
    setSeoNoIndex(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name || !slug) return;
    setSaving(true);
    setError('');

    // Prevent circular parenting
    if (editingCategory && parentCategory) {
      const isValidParent = validateNoCircularParent(editingCategory.slug, parentCategory, categories);
      if (!isValidParent) {
        setError('Cannot set a category or any of its subcategories as its own parent.');
        setSaving(false);
        return;
      }
    }

    try {
      const payload = {
        name,
        slug,
        icon: icon || 'fas fa-tag',
        image,
        parentCategory: parentCategory || '',
        description: description.trim(),
        primaryKeyword: primaryKeyword.trim(),
        seoTitle: seoTitle.trim(),
        seoDescription: seoDescription.trim(),
        imageAlt: imageAlt.trim(),
        seoNoIndex,
      };

      let res: Response;
      if (editingCategory) {
        const changes = changedCategoryFields(editingCategory, payload);
        if (Object.keys(changes).length === 0) {
          handleCancelEdit();
          return;
        }
        res = await fetch(`/api/categories/${editingCategory._id || editingCategory.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(changes),
        });
      } else {
        res = await fetch('/api/categories', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
      }

      const json = await res.json();
      if (res.ok && json.success && json.data) {
        const saved = json.data as CategoryData;
        setCategories(current => mergeSavedCategory(current, saved));
        await fetchCategories(saved);
        handleCancelEdit();
      } else {
        throw new Error(json.error || 'Failed to save category');
      }
    } catch (err: any) {
      setError(err.message || 'Error saving category.');
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleteLoading(true);
    try {
      const res = await fetch(`/api/categories/${deleteTarget.id}`, {
        method: 'DELETE',
      });
      const json = await res.json();
      if (json.success) {
        await fetchCategories();
        setDeleteTarget(null);
      } else {
        throw new Error(json.error || 'Failed to delete category');
      }
    } catch (err: any) {
      setError(err.message || 'Error deleting category.');
    } finally {
      setDeleteLoading(false);
    }
  };

  const handleSeedDefaults = async () => {
    setSeeding(true);
    setError('');
    try {
      const res = await fetch('/api/categories', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'seed_defaults' }),
      });
      const json = await res.json();
      if (json.success) {
        await fetchCategories();
      } else {
        throw new Error(json.error || 'Failed to seed categories');
      }
    } catch (err: any) {
      setError(err.message || 'Failed to seed categories.');
    } finally {
      setSeeding(false);
    }
  };

  const categoryTree = useMemo(() => buildCategoryTree(categories), [categories]);
  const flattenedHierarchy = useMemo(() => flattenTreeWithIndentation(categoryTree), [categoryTree]);
  const editableHierarchy = useMemo(() => buildEditableCategoryRows(flattenedHierarchy, categories), [flattenedHierarchy, categories]);

  // Available parent options (excluding currently edited category and its descendants)
  const availableParentOptions = useMemo(() => {
    if (!editingCategory) return flattenedHierarchy;
    return flattenedHierarchy.filter((opt) =>
      validateNoCircularParent(editingCategory.slug, opt.slug, categories)
    );
  }, [flattenedHierarchy, editingCategory, categories]);

  const rootCategories = categories.filter((c) => !c.parentCategory);
  const subCategories = categories.filter((c) => Boolean(c.parentCategory));

  const displayedCategories = useMemo(() => {
    if (filterMode === 'roots') return categories.filter((c) => !c.parentCategory);
    if (filterMode === 'subs') return categories.filter((c) => Boolean(c.parentCategory));
    return categories;
  }, [categories, filterMode]);

  return {
    categories,
    categoryTree,
    flattenedHierarchy,
    editableHierarchy,
    availableParentOptions,
    displayedCategories,
    rootCategories,
    subCategories,
    failedImages,
    markImageFailed,
    name,
    setName,
    slug,
    setSlug,
    icon,
    setIcon,
    iconPaletteOpen,
    setIconPaletteOpen,
    image,
    setImage,
    parentCategory,
    setParentCategory,
    description,
    setDescription,
    primaryKeyword,
    setPrimaryKeyword,
    seoTitle,
    setSeoTitle,
    seoDescription,
    setSeoDescription,
    imageAlt,
    setImageAlt,
    seoNoIndex,
    setSeoNoIndex,
    uploading,
    loading,
    saving,
    error,
    editingCategory,
    deleteTarget,
    setDeleteTarget,
    deleteLoading,
    filterMode,
    setFilterMode,
    seeding,
    handleFileChange,
    handleNameChange,
    handleStartEdit,
    handleQuickAddSubcategory,
    handleCancelEdit,
    handleSubmit,
    confirmDelete,
    handleSeedDefaults,
    handleAutoPickIcon,
  };
}
