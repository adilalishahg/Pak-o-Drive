import dbConnect from '@/lib/mongodb';
import Product from '@/models/Product';
import { serializeCatalog, type SocialProduct } from '@/lib/product-social/content';
export const dynamic = 'force-dynamic';
export async function GET() {
  try {
    await dbConnect();
    const products = await Product.find({$and:[{$or:[{status:'published'},{status:{$exists:false}}]},{seoNoIndex:{$ne:true}}]})
      .select('name slug description price stock status seoNoIndex image brand variants').lean();
    return new Response(serializeCatalog(products as unknown as SocialProduct[]), {headers:{'Content-Type':'text/csv; charset=utf-8','Cache-Control':'public, max-age=60, s-maxage=60'}});
  } catch {
    return new Response('Catalog unavailable', {status:503, headers:{'Cache-Control':'no-store'}});
  }
}
