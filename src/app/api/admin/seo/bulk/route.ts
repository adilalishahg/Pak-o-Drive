import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { isAdminAuthenticated } from '@/lib/adminAuth';
import { purgeCacheTags } from '@/lib/cache';
import dbConnect from '@/lib/mongodb';
import Product from '@/models/Product';
import Category from '@/models/Category';
import {
  evaluateProductSeoCompleteness,
  generateDeterministicProductSeo,
  generateImageAlts,
  mergeSeoRespectingManualOverrides,
} from '@/lib/seo/productEngine';
import { generateDeterministicCategorySeo } from '@/lib/seo/categoryEngine';

type BulkAction =
  | 'generate_missing'
  | 'regenerate_auto'
  | 'generate_alts'
  | 'generate_category_seo'
  | 'export_csv';

function csvCell(val: unknown): string {
  const s = String(val ?? '');
  return `"${s.replace(/"/g, '""')}"`;
}

export async function POST(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }

  try {
    await dbConnect();
    const body = await request.json();
    const action = body.action as BulkAction;
    const mode = body.mode === 'execute' ? 'execute' : 'preview';

    if (action === 'export_csv') {
      const products = await Product.find({}).sort({ name: 1 }).lean<any[]>();
      const categories = await Category.find({}).lean<any[]>();
      const validCats = new Set(categories.flatMap((c) => [String(c.slug).toLowerCase(), String(c.name).toLowerCase()]));
      const header = [
        'Name', 'Slug', 'Status', 'Category', 'Subcategory', 'Price', 'Stock',
        'SEO Title', 'SEO Description', 'Primary Keyword', 'Completeness %',
        'Sitemap Eligible', 'Feed Eligible', 'NoIndex', 'Warnings',
      ].join(',');

      const rows = products.map((p) => {
        const specsObj = p.specifications instanceof Map ? Object.fromEntries(p.specifications) : (p.specifications || {});
        const audit = evaluateProductSeoCompleteness({ ...p, specifications: specsObj }, { validCategorySlugs: validCats });
        const warnings = audit.checks.filter((c) => c.status !== 'pass').map((c) => `${c.label}: ${c.message}`).join(' | ');
        return [
          p.name, p.slug, p.status || 'published', p.category, p.subcategory || '',
          p.price, p.stock, p.seoTitle || '', p.seoDescription || '', p.primaryKeyword || '',
          `${audit.percentage}%`, audit.isSitemapEligible ? 'Yes' : 'No', audit.isFeedEligible ? 'Yes' : 'No',
          p.seoNoIndex ? 'Yes' : 'No', warnings,
        ].map(csvCell).join(',');
      });

      return new NextResponse([header, ...rows].join('\n'), {
        status: 200,
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="pakodrive-seo-audit-${new Date().toISOString().split('T')[0]}.csv"`,
        },
      });
    }

    if (action === 'generate_category_seo') {
      const categories = await Category.find({}).lean<any[]>();
      const changes: Array<{ id: string; name: string; fields: string[] }> = [];
      const errors: Array<{ id: string; error: string }> = [];

      for (const c of categories) {
        const auto = generateDeterministicCategorySeo({
          name: c.name,
          slug: c.slug,
          parentCategory: c.parentCategory,
        });
        const locked = new Set<string>(Array.isArray(c.seoManualOverrides) ? c.seoManualOverrides : []);
        const update: Record<string, any> = {};

        if (!locked.has('description') && !c.description?.trim()) update.description = auto.description;
        if (!locked.has('seoTitle') && !c.seoTitle?.trim()) update.seoTitle = auto.seoTitle;
        if (!locked.has('seoDescription') && !c.seoDescription?.trim()) update.seoDescription = auto.seoDescription;
        if (!locked.has('primaryKeyword') && !c.primaryKeyword?.trim()) update.primaryKeyword = auto.primaryKeyword;
        if (!locked.has('relatedKeywords') && !(c.relatedKeywords?.length)) update.relatedKeywords = auto.relatedKeywords;
        if (!locked.has('imageAlt') && !c.imageAlt?.trim()) update.imageAlt = auto.imageAlt;

        const fieldNames = Object.keys(update);
        if (fieldNames.length > 0) {
          changes.push({ id: String(c._id), name: c.name, fields: fieldNames });
          if (mode === 'execute') {
            try {
              await Category.updateOne({ _id: c._id }, { $set: update });
            } catch (e: any) {
              errors.push({ id: String(c._id), error: e.message });
            }
          }
        }
      }

      if (mode === 'execute' && changes.length > 0) {
        purgeCacheTags(['categories']);
        revalidatePath('/sitemap.xml');
        revalidatePath('/sitemap-categories.xml');
      }

      return NextResponse.json({ success: true, mode, action, affectedCount: changes.length, changes, errors });
    }

    if (!['generate_missing', 'regenerate_auto', 'generate_alts'].includes(action)) {
      return NextResponse.json({ success: false, error: 'Unsupported bulk action' }, { status: 400 });
    }

    const products = await Product.find({}).lean<any[]>();
    const changes: Array<{ id: string; name: string; fields: string[]; preview?: Record<string, any> }> = [];
    const errors: Array<{ id: string; error: string }> = [];

    for (const p of products) {
      const specsObj = p.specifications instanceof Map ? Object.fromEntries(p.specifications) : (p.specifications || {});
      const brand = p.brand || specsObj.Brand || '';
      const locked = new Set<string>(Array.isArray(p.seoManualOverrides) ? p.seoManualOverrides : []);
      let update: Record<string, any> = {};

      if (action === 'generate_alts') {
        if (!locked.has('imageAlts')) {
          const totalImgs = (p.image ? 1 : 0) + (Array.isArray(p.images) ? p.images.length : 0);
          const autoAlts = generateImageAlts(p.name, totalImgs, p.subcategory || p.category, brand);
          const existingAlts = Array.isArray(p.imageAlts) ? p.imageAlts : [];
          const merged = autoAlts.map((a, i) => (existingAlts[i]?.trim() ? existingAlts[i].trim() : a));
          if (JSON.stringify(merged) !== JSON.stringify(existingAlts)) {
            update.imageAlts = merged;
          }
        }
      } else {
        const generated = generateDeterministicProductSeo({
          name: p.name,
          slug: p.slug,
          brand,
          price: p.price,
          originalPrice: p.originalPrice,
          stock: p.stock,
          category: p.category,
          subcategory: p.subcategory,
          description: p.description,
          image: p.image,
          images: p.images,
          imageAlts: p.imageAlts,
          seoManualOverrides: Array.from(locked),
        });

        const forceUnlocked = action === 'regenerate_auto';
        const merged = mergeSeoRespectingManualOverrides(
          {
            name: p.name,
            slug: p.slug,
            seoTitle: p.seoTitle,
            seoDescription: p.seoDescription,
            primaryKeyword: p.primaryKeyword,
            relatedKeywords: p.relatedKeywords,
            image: p.image,
            images: p.images,
            imageAlts: p.imageAlts,
            seoManualOverrides: Array.from(locked),
          },
          generated,
          false
        );

        if (forceUnlocked) {
          if (!locked.has('seoTitle') && generated.seoTitle !== p.seoTitle) update.seoTitle = generated.seoTitle;
          if (!locked.has('seoDescription') && generated.seoDescription !== p.seoDescription) update.seoDescription = generated.seoDescription;
          if (!locked.has('primaryKeyword') && generated.primaryKeyword !== p.primaryKeyword) update.primaryKeyword = generated.primaryKeyword;
          if (!locked.has('relatedKeywords')) update.relatedKeywords = generated.relatedKeywords;
          if (!locked.has('imageAlts')) update.imageAlts = generated.imageAlts;
        } else {
          update = { ...merged };
        }
      }

      const fields = Object.keys(update);
      if (fields.length > 0) {
        changes.push({
          id: String(p._id),
          name: p.name,
          fields,
          preview: mode === 'preview' ? update : undefined,
        });
        if (mode === 'execute') {
          try {
            await Product.updateOne({ _id: p._id }, { $set: update });
          } catch (e: any) {
            errors.push({ id: String(p._id), error: e.message });
          }
        }
      }
    }

    if (mode === 'execute' && changes.length > 0) {
      purgeCacheTags(['products']);
      revalidatePath('/sitemap.xml');
      revalidatePath('/sitemap-products.xml');
      revalidatePath('/feeds/google-shopping.xml');
    }

    return NextResponse.json({
      success: true,
      mode,
      action,
      affectedCount: changes.length,
      changes,
      errors,
    });
  } catch (error: any) {
    console.error('Admin SEO bulk action error:', error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
