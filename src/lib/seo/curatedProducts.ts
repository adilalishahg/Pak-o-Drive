import { unstable_cache } from 'next/cache';
import dbConnect from '@/lib/mongodb';
import Product from '@/models/Product';
import { selectCuratedProducts, type CuratedProduct } from './guideShopping';

/** A bounded catalog read; no stale embedded blog prices or draft/noindex inventory. */
const fetchCuratedProducts = unstable_cache(async (slugs: string[]) => {
  await dbConnect();
  const products = await Product.find({
    slug: { $in: slugs },
    $or: [{ status: 'published' }, { status: { $exists: false } }],
    seoNoIndex: { $ne: true },
    stock: { $gt: 0 },
  }).select('_id name slug price originalPrice image images stock status seoNoIndex category')
    .limit(slugs.length)
    .lean();
  return JSON.parse(JSON.stringify(products)) as CuratedProduct[];
}, ['seo-curated-catalog-v1'], { revalidate: 120, tags: ['products'] });

export async function getCuratedProducts(slugs: readonly string[], limit = 6): Promise<CuratedProduct[]> {
  const wanted = [...new Set(slugs)].slice(0, 12);
  if (!wanted.length) return [];
  try {
    const products = await fetchCuratedProducts(wanted);
    return selectCuratedProducts(wanted, products, limit);
  } catch (error) {
    console.warn('Curated product lookup unavailable:', error instanceof Error ? error.name : 'Unknown error');
    // Category links on the local landing remain usable; never substitute unrelated stock.
    return [];
  }
}
