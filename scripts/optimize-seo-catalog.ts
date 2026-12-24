/**
 * Safe, non-destructive SEO optimization script for existing Pakodrive products & categories.
 *
 * Usage:
 *   npx tsx scripts/optimize-seo-catalog.ts --dry-run
 *   npx tsx scripts/optimize-seo-catalog.ts --apply
 *
 * Safety guarantees:
 * - NEVER modifies prices, originalPrice, stock, reviews, ratings, orders, or image URLs.
 * - NEVER changes existing product slugs (preserves indexed URLs).
 * - NEVER deletes any product or category.
 * - NEVER overwrites fields listed in seoManualOverrides.
 */

import 'dotenv/config';
import dbConnect from '../src/lib/mongodb';
import Product from '../src/models/Product';
import Category from '../src/models/Category';
import SiteInfo from '../src/models/SiteInfo';
import { generateDeterministicProductSeo } from '../src/lib/seo/productEngine';
import { generateDeterministicCategorySeo } from '../src/lib/seo/categoryEngine';
import {
  DEFAULT_HOME_DESCRIPTION,
  DEFAULT_HOME_TITLE,
  DEFAULT_SHOP_DESCRIPTION,
  DEFAULT_SHOP_TITLE,
} from '../src/lib/seo/config';

const apply = process.argv.includes('--apply');

const CATEGORY_NORMALIZATIONS: Record<string, { category: string; subcategory: string }> = {
  'safety-and-style-led-lighting-combo': {
    category: 'car-accessories',
    subcategory: 'car-lights',
  },
  'bushin-solar-powered-motorcycle-model-dashboard-perfume-diff-1030': {
    category: 'car-accessories',
    subcategory: 'perfumes',
  },
  '3m-heavy-duty-double-sided-foam-tape-car-home-fix-waterproof': {
    category: 'car-accessories',
    subcategory: '',
  },
};

async function run() {
  await dbConnect();
  console.log(`\n=== Pakodrive Catalog SEO Optimization (${apply ? 'APPLY' : 'DRY RUN'}) ===\n`);

  // 1. Products
  const products = await Product.find({}).lean<any[]>();
  let prodUpdated = 0;

  for (const p of products) {
    const specsObj =
      p.specifications instanceof Map
        ? Object.fromEntries(p.specifications)
        : p.specifications || {};
    const verifiedBrand = String(p.brand || specsObj.Brand || specsObj.brand || '').trim();
    const catFix = CATEGORY_NORMALIZATIONS[p.slug];
    const targetCategory = catFix ? catFix.category : p.category;
    const targetSubcategory = catFix ? catFix.subcategory : (p.subcategory || '');
    const locked = new Set<string>(Array.isArray(p.seoManualOverrides) ? p.seoManualOverrides : []);

    const generated = generateDeterministicProductSeo({
      name: p.name,
      slug: p.slug,
      brand: verifiedBrand,
      price: p.price,
      originalPrice: p.originalPrice,
      stock: p.stock,
      category: targetCategory,
      subcategory: targetSubcategory,
      description: p.description,
      image: p.image,
      images: p.images,
    });

    const update: Record<string, any> = {};
    if (!p.status) update.status = 'published';
    if (catFix && (p.category !== targetCategory || (p.subcategory || '') !== targetSubcategory)) {
      update.category = targetCategory;
      update.subcategory = targetSubcategory;
    }
    if (verifiedBrand && !p.brand) update.brand = verifiedBrand;
    if (!locked.has('primaryKeyword')) update.primaryKeyword = generated.primaryKeyword;
    if (!locked.has('relatedKeywords')) update.relatedKeywords = generated.relatedKeywords;
    if (!locked.has('seoTitle')) update.seoTitle = generated.seoTitle;
    if (!locked.has('seoDescription')) update.seoDescription = generated.seoDescription;
    if (!locked.has('imageAlts')) update.imageAlts = generated.imageAlts;

    if (Object.keys(update).length > 0) {
      prodUpdated++;
      console.log(`[PRODUCT] ${p.name}`);
      console.log(`  slug (preserved): ${p.slug}`);
      if (update.category) console.log(`  category fix: ${p.category}/${p.subcategory} -> ${update.category}/${update.subcategory}`);
      if (update.seoTitle) console.log(`  seoTitle: ${update.seoTitle}`);
      if (update.imageAlts) console.log(`  imageAlts: ${update.imageAlts.length} alt(s)`);
      if (apply) {
        await Product.updateOne({ _id: p._id }, { $set: update });
      }
    }
  }

  // 2. Categories
  const categories = await Category.find({}).lean<any[]>();
  let catUpdated = 0;

  for (const c of categories) {
    const locked = new Set<string>(Array.isArray(c.seoManualOverrides) ? c.seoManualOverrides : []);
    const auto = generateDeterministicCategorySeo({
      name: c.name,
      slug: c.slug,
      parentCategory: c.parentCategory,
    });

    const update: Record<string, any> = {};
    if (c.isActive === undefined) update.isActive = true;
    if (!locked.has('description') && !c.description?.trim()) update.description = auto.description;
    if (!locked.has('primaryKeyword') && !c.primaryKeyword?.trim()) update.primaryKeyword = auto.primaryKeyword;
    if (!locked.has('relatedKeywords') && !(c.relatedKeywords?.length)) update.relatedKeywords = auto.relatedKeywords;
    if (!locked.has('seoTitle') && !c.seoTitle?.trim()) update.seoTitle = auto.seoTitle;
    if (!locked.has('seoDescription') && !c.seoDescription?.trim()) update.seoDescription = auto.seoDescription;
    if (!locked.has('imageAlt') && !c.imageAlt?.trim()) update.imageAlt = auto.imageAlt;

    if (Object.keys(update).length > 0) {
      catUpdated++;
      console.log(`[CATEGORY] ${c.name} (${c.slug}) -> ${Object.keys(update).join(', ')}`);
      if (apply) {
        await Category.updateOne({ _id: c._id }, { $set: update });
      }
    }
  }

  // 3. SiteInfo cleanup (remove "#1" claims & double-brand siteName)
  const siteInfo = await SiteInfo.findOne({}).lean<any>();
  if (siteInfo) {
    const siteUpdate: Record<string, any> = {
      siteName: 'Pakodrive',
      siteTagline: 'Car, Bike, Mobile Accessories & Everyday Gadgets in Pakistan',
      seoTitle: DEFAULT_HOME_TITLE,
      seoDescription: DEFAULT_HOME_DESCRIPTION,
      h1Heading: 'Pakodrive Pakistan — Car, Bike, Mobile Accessories & Everyday Gadgets',
      shopSeoTitle: DEFAULT_SHOP_TITLE,
      shopSeoDescription: DEFAULT_SHOP_DESCRIPTION,
      aboutSeoTitle: 'About Pakodrive Pakistan',
    };
    console.log(`[SITEINFO] Updating branding/meta defaults (preserving phone, email, address, policies)`);
    if (apply) {
      await SiteInfo.updateOne({ _id: siteInfo._id }, { $set: siteUpdate });
    }
  }

  console.log(`\nSummary: ${prodUpdated} product(s), ${catUpdated} category(ies) ${apply ? 'UPDATED' : 'planned (dry-run)'}.\n`);
  process.exit(0);
}

run().catch((err) => {
  console.error('Optimization script error:', err);
  process.exit(1);
});
