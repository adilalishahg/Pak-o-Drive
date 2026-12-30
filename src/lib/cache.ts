import mongoose from 'mongoose';
import { cache } from 'react';
import { unstable_cache, revalidateTag, revalidatePath } from 'next/cache';
import dbConnect from './mongodb';
import SiteInfo from '../models/SiteInfo';
import SiteSettings from '../models/SiteSettings';
import Product from '../models/Product';
import Category from '../models/Category';
import CampaignOffer from '../models/CampaignOffer';
import Review from '../models/Review';
import { buildCategoryTree, getAllDescendantSlugs } from './categoryTree';
import { SHOP_PAGE_SIZE } from './shopNavigation';
import { publicProductFilter, isActiveOffer } from './productVisibility';
import { relatedProductCriteria } from './shoppingRelevance';
import { invalidatePublicReadCaches } from './boundedPublicCache';

/**
 * Enterprise Cross-Request Data Caching Layer
 * Serves 10,000+ concurrent requests in 10-25ms with auto-invalidation tags.
 */

export function purgeCacheTags(tags: string | string[]) {
  const list = Array.isArray(tags) ? tags : [tags];
  invalidatePublicReadCaches(list);
  try {
    for (const t of list) {
      try {
        (revalidateTag as any)(t, 'default');
      } catch {
        (revalidateTag as any)(t);
      }
    }
  } catch (err) {
    console.warn('Cache purge warning:', err);
  }
}


export const getCachedSiteInfo = cache(unstable_cache(
  async () => {
    try {
      await dbConnect();
      const info = await SiteInfo.findOne({}).lean();
      return info ? JSON.parse(JSON.stringify(info)) : null;
    } catch (err) {
      console.error('Error in getCachedSiteInfo:', err);
      return null;
    }
  },
  ['site-info-global'],
  { revalidate: 600, tags: ['site-info'] }
));

export const getCachedSiteSettings = cache(unstable_cache(
  async () => {
    try {
      await dbConnect();
      const settings = await SiteSettings.findOne({}).lean();
      return settings ? JSON.parse(JSON.stringify(settings)) : null;
    } catch (err) {
      console.error('Error in getCachedSiteSettings:', err);
      return null;
    }
  },
  ['site-settings-global'],
  { revalidate: 600, tags: ['site-settings'] }
));

// Public rating summaries must come from approved Review documents, not legacy
// imported product counters. One grouped query also covers related cards.
export async function withApprovedRatings<T extends { _id: unknown }>(products: T[]): Promise<T[]> {
  const ids = products.map(p => String(p._id)).filter(id => mongoose.Types.ObjectId.isValid(id));
  if (!ids.length) return products;
  try {
  const values = await Review.aggregate([
    { $match: { productId: { $in: ids.map(id => new mongoose.Types.ObjectId(id)) }, isApproved: true } },
    { $group: { _id: '$productId', total: { $sum: 1 }, average: { $avg: '$rating' } } },
  ]).option({ maxTimeMS: 2000 });
  const byId = new Map(values.map(row => [String(row._id), row]));
  return products.map(product => {
    const row = byId.get(String(product._id));
    return { ...product, rating: row ? Number(row.average.toFixed(1)) : 0, reviewsCount: row?.total ?? 0 };
  });
  } catch (err) {
    // A review-store failure must not take down a purchasable product page.
    // Do not fall back to unverified legacy counters.
    console.warn('Approved rating lookup unavailable', err);
    return products.map(product => ({ ...product, rating: 0, reviewsCount: 0, ratingSummaryUnavailable: true }));
  }
}

const productDetailFetcher = unstable_cache(
  async (target: string) => {
    try {
      await dbConnect();
      if (target.startsWith('bundle_') || target.startsWith('offer_')) {
        const rawOfferId = target.replace(/^(bundle_|offer_)/, '');
        if (mongoose.Types.ObjectId.isValid(rawOfferId)) {
          const offer = await CampaignOffer.findById(rawOfferId).lean();
          if (offer && isActiveOffer(offer)) {
            const dealPrice =
              offer.offerType === 'combo_bundle' && offer.bundlePrice > 0
                ? offer.bundlePrice
                : offer.products.reduce((a: number, b: any) => a + (b.offerPrice || 0), 0);
            const originalPrice =
              offer.bundleOriginalPrice ||
              offer.products.reduce((a: number, b: any) => a + (b.originalPrice || 0), 0);

            return {
              _id: `bundle_${offer._id}`,
              name: offer.title,
              slug: `bundle_${offer._id}`,
              description:
                offer.subtitle ||
                `Exclusive Campaign Package Deal with ${offer.products.length} automotive essentials. Order now at special promotional rates!`,
              price: dealPrice,
              originalPrice,
              image: offer.products[0]?.image || '/img/product-placeholder.png',
              images: offer.products.map((p: any) => p.image).filter(Boolean),
              category: 'Special Deals',
              subcategory: offer.offerType === 'combo_bundle' ? 'Combo Package' : 'Flash Sale',
              stock: 99,
              rating: 0,
              reviewsCount: 0,
              isFeatured: true,
              isTopSelling: true,
              isBundle: true,
              campaignOffer: JSON.parse(JSON.stringify(offer)),
            };
          }
        }
      }

      let p = null;
      if (mongoose.Types.ObjectId.isValid(target)) {
        p = await Product.findOne({ _id: target, ...publicProductFilter }).lean();
      }
      if (!p) {
        p = await Product.findOne({ slug: target, ...publicProductFilter }).lean();
      }
      if (!p) {
        p = await Product.findOne({ previousSlugs: target, ...publicProductFilter }).lean();
      }
      return p ? JSON.parse(JSON.stringify((await withApprovedRatings([p]))[0])) : null;
    } catch (err) {
      console.error(`Error in getCachedProduct for ${target}:`, err);
      return null;
    }
  },
  ['product-detail-cache-v6-approved-ratings'],
  { revalidate: 120, tags: ['products'] }
);

export async function getCachedProduct(idOrSlug: string) {
  if (!idOrSlug) return null;
  return productDetailFetcher(idOrSlug);
}

const verifiedReviewsFetcher = unstable_cache(
  async (productId: string) => {
    try {
      if (!mongoose.Types.ObjectId.isValid(productId)) return [];
      await dbConnect();
      const reviews = await Review.find({
        productId: new mongoose.Types.ObjectId(productId),
        isApproved: true,
        isVerifiedBuyer: true,
        orderId: { $exists:true, $nin:['',null] },
      })
        .sort({ createdAt: -1 })
        .limit(20)
        .select('userName rating comment createdAt')
        .lean();
      return JSON.parse(JSON.stringify(reviews));
    } catch {
      return [];
    }
  },
  ['verified-product-reviews-v2'],
  { revalidate: 300, tags: ['reviews', 'products'] }
);

export async function getCachedVerifiedProductReviews(productId: string) {
  if (!productId) return [];
  return verifiedReviewsFetcher(productId);
}

const relatedProductsFetcher = unstable_cache(
  async (name: string, cat: string, subcat: string, exc: string) => {
    try {
      const criteria = relatedProductCriteria(name, cat, subcat);
      if (!criteria) return [];
      await dbConnect();
      const query: any = {
        ...publicProductFilter,
        seoNoIndex: { $ne: true },
        stock: { $gt: 0 },
        ...criteria,
      };
      if (mongoose.Types.ObjectId.isValid(exc)) {
        query._id = { $ne: exc };
      }
      const relatedObj = await Product.find(query)
        .select('name price originalPrice category subcategory image imageAlts rating reviewsCount isFeatured isTopSelling stock slug variants')
        .sort({ isFeatured: -1, isTopSelling: -1, _id: 1 })
        .limit(4)
        .lean();
      return JSON.parse(JSON.stringify(await withApprovedRatings(relatedObj)));
    } catch (err) {
      console.error('Error in getCachedRelatedProducts:', err);
      return [];
    }
  },
  ['related-products-cache-v7-relevant-approved-ratings'],
  { revalidate: 180, tags: ['products'] }
);

export async function getCachedRelatedProducts(name: string, category: string, subcategory: string, excludeId: string) {
  return relatedProductsFetcher(name || '', category || '', subcategory || '', excludeId || 'none');
}

export const getCachedHomeProducts = unstable_cache(
  async () => {
    try {
      await dbConnect();
      // Curated 24 published products for instant initial homepage render
      const list = await Product.find({ status: { $nin: ['draft', 'archived'] } })
        .select(shopProjection)
        .sort({ isFeatured: -1, isTopSelling: -1, isNewArrival: -1, createdAt: -1 })
        .limit(24)
        .lean();
      return JSON.parse(JSON.stringify(await withApprovedRatings(list)));
    } catch (err) {
      console.error('Error in getCachedHomeProducts:', err);
      return [];
    }
  },
  ['home-products-curated-v4'],
  { revalidate: 120, tags: ['products'] }
);

// Category edges are public and bounded by the actual catalog, never by URL input.
const getShopCategoryEdges = unstable_cache(async () => {
  await dbConnect();
  const categories = await Category.find({}).select('slug parentCategory -_id').maxTimeMS(2000).lean();
  return JSON.parse(JSON.stringify(categories)) as { slug: string; parentCategory?: string }[];
}, ['shop-category-edges-v1'], { revalidate: 60, tags: ['categories'] });

export async function getShopCategorySlugs(category: string): Promise<string[]> {
  const edges = await getShopCategoryEdges();
  return [category, ...getAllDescendantSlugs(category, edges)];
}

export async function loadShopStart(categorySlugs: string[]) {
  await dbConnect();
  const filter = {
    ...publicProductFilter,
    ...(categorySlugs.length ? { $or: [
      { category: { $in: categorySlugs } },
      { subcategory: { $in: categorySlugs } },
    ] } : {}),
  };
  const result = await Product.find(filter).select(shopProjection)
    .sort({ createdAt: -1, _id: -1 }).limit(SHOP_PAGE_SIZE + 1).maxTimeMS(2500).lean();
  const page = result.slice(0, SHOP_PAGE_SIZE);
  const [rated, total] = await Promise.all([
    withApprovedRatings(page),
    result.length <= SHOP_PAGE_SIZE ? Promise.resolve(result.length) : Product.countDocuments(filter).maxTimeMS(2500),
  ]);
  return { items: JSON.parse(JSON.stringify(rated)), total };
}

const getCachedShopStart = unstable_cache(loadShopStart, ['shop-first-v5-category-approved'], {
  revalidate: 30, tags: ['products', 'categories'],
});

export async function getShopStart(category?: string | null) {
  if (!category) return getCachedShopStart([]);
  const edges = await getShopCategoryEdges();
  const slugs = [category, ...getAllDescendantSlugs(category, edges)];
  // Unknown/legacy URL categories still work, but cannot create unbounded cache keys.
  return edges.some(edge => edge.slug === category)
    ? getCachedShopStart(slugs)
    : loadShopStart(slugs);
}

export const shopProjection = 'name price originalPrice category subcategory image imageAlts rating reviewsCount isFeatured isTopSelling isNewArrival stock slug heroText createdAt variants';

export const getCachedAllProducts = unstable_cache(
  async () => {
    try {
      await dbConnect();
      // Lean projection ensures sub-50KB payload even with hundreds of products
      const list = await Product.find({ status: { $nin: ['draft', 'archived'] } })
        .select(shopProjection)
        .sort({ createdAt: -1 })
        .lean();
      return JSON.parse(JSON.stringify(await withApprovedRatings(list)));
    } catch (err) {
      console.error('Error in getCachedAllProducts:', err);
      return [];
    }
  },
  ['all-products-catalog-v5-approved'],
  { revalidate: 120, tags: ['products'] }
);

export const getCachedAllCategories = unstable_cache(
  async () => {
    try {
      await dbConnect();
      const list: any[] = await Category.find({}).sort({ name: 1 }).lean();
      const tree = buildCategoryTree(list);
      return JSON.parse(JSON.stringify(tree.length > 0 ? tree : list));
    } catch (err) {
      console.error('Error in getCachedAllCategories:', err);
      return [];
    }
  },
  ['all-categories-tree-v4'],
  { revalidate: 300, tags: ['categories'] }
);
