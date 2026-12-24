import { NextResponse } from 'next/server';
import { isAdminAuthenticated } from '@/lib/adminAuth';
import dbConnect from '@/lib/mongodb';
import Product from '@/models/Product';
import Category from '@/models/Category';
import { evaluateProductSeoCompleteness } from '@/lib/seo/productEngine';
import { stripBrandSuffix } from '@/lib/seo/config';
import { buildGoogleMerchantFeed } from '@/lib/seo/merchantFeed';
import { getGscConnectionStatus } from '@/lib/seo/gscClient';

export async function GET() {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }

  try {
    await dbConnect();
    const [products, categories, feedResult] = await Promise.all([
      Product.find({}).sort({ updatedAt: -1 }).lean<any[]>(),
      Category.find({}).sort({ name: 1 }).lean<any[]>(),
      buildGoogleMerchantFeed(),
    ]);

    const validCategorySlugs = new Set<string>(
      categories.flatMap((c) => [String(c.slug || '').toLowerCase(), String(c.name || '').toLowerCase()])
    );

    // Count duplicate titles, descriptions & slugs across catalog
    const titleCounts = new Map<string, number>();
    const descCounts = new Map<string, number>();
    const slugCounts = new Map<string, number>();

    for (const p of products) {
      const t = stripBrandSuffix(p.seoTitle || '').toLowerCase();
      if (t) titleCounts.set(t, (titleCounts.get(t) || 0) + 1);
      const d = (p.seoDescription || '').trim().toLowerCase();
      if (d) descCounts.set(d, (descCounts.get(d) || 0) + 1);
      const s = (p.slug || '').trim().toLowerCase();
      if (s) slugCounts.set(s, (slugCounts.get(s) || 0) + 1);
    }

    const duplicateTitles = new Set(
      Array.from(titleCounts.entries()).filter(([, c]) => c > 1).map(([k]) => k)
    );
    const duplicateDescriptions = new Set(
      Array.from(descCounts.entries()).filter(([, c]) => c > 1).map(([k]) => k)
    );
    const duplicateSlugs = new Set(
      Array.from(slugCounts.entries()).filter(([, c]) => c > 1).map(([k]) => k)
    );

    const productReports = products.map((p) => {
      const specsObj = p.specifications instanceof Map
        ? Object.fromEntries(p.specifications)
        : (p.specifications || {});
      const audit = evaluateProductSeoCompleteness(
        { ...p, specifications: specsObj },
        { duplicateTitles, duplicateSlugs, validCategorySlugs }
      );
      const totalImgs = (p.image ? 1 : 0) + (Array.isArray(p.images) ? p.images.length : 0);
      const filledAlts = (Array.isArray(p.imageAlts) ? p.imageAlts : []).filter((a: string) => a?.trim()).length;

      return {
        id: String(p._id),
        name: p.name,
        slug: p.slug || '',
        status: p.status || 'published',
        category: p.category || '',
        subcategory: p.subcategory || '',
        seoTitle: p.seoTitle || '',
        seoDescription: p.seoDescription || '',
        seoNoIndex: Boolean(p.seoNoIndex),
        manualOverrides: Array.isArray(p.seoManualOverrides) ? p.seoManualOverrides : [],
        price: p.price,
        stock: p.stock,
        missingAlts: Math.max(0, totalImgs - filledAlts),
        updatedAt: p.updatedAt,
        audit,
      };
    });

    const published = productReports.filter((r) => r.status === 'published');
    const completeSeo = published.filter((r) => r.audit.percentage >= 80);
    const missingSeoFields = published.filter((r) =>
      r.audit.checks.some((c) => c.status === 'fail' && ['seoTitle', 'seoDescription', 'slug', 'description'].includes(c.key))
    );
    const missingAltProducts = published.filter((r) => r.missingAlts > 0);
    const noIndexProducts = productReports.filter((r) => r.seoNoIndex || r.status !== 'published');
    const sitemapEligible = productReports.filter((r) => r.audit.isSitemapEligible);
    const categoriesMissingDesc = categories.filter((c) => !c.description || !c.description.trim());

    return NextResponse.json({
      success: true,
      data: {
        summary: {
          totalProducts: products.length,
          publishedProducts: published.length,
          completeSeoCount: completeSeo.length,
          missingSeoFieldsCount: missingSeoFields.length,
          duplicateTitlesCount: duplicateTitles.size,
          duplicateDescriptionsCount: duplicateDescriptions.size,
          duplicateSlugsCount: duplicateSlugs.size,
          missingAltProductsCount: missingAltProducts.length,
          categoriesTotal: categories.length,
          categoriesMissingDescCount: categoriesMissingDesc.length,
          noIndexExcludedCount: noIndexProducts.length,
          sitemapEligibleCount: sitemapEligible.length,
          feedEligibleCount: feedResult.diagnostics.eligibleItems,
          lastProductUpdate: products[0]?.updatedAt || null,
        },
        duplicates: {
          titles: Array.from(duplicateTitles),
          descriptions: Array.from(duplicateDescriptions),
          slugs: Array.from(duplicateSlugs),
        },
        feedDiagnostics: feedResult.diagnostics,
        gsc: getGscConnectionStatus(),
        categoriesMissingDesc: categoriesMissingDesc.map((c) => ({
          id: String(c._id),
          name: c.name,
          slug: c.slug,
        })),
        products: productReports,
      },
    });
  } catch (error: any) {
    console.error('Admin SEO overview error:', error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
