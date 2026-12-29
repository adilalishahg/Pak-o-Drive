import { NextResponse } from 'next/server';
import mongoose from 'mongoose';
import dbConnect from '@/lib/mongodb';
import Review from '@/models/Review';
import Product from '@/models/Product';
import { ReviewSubmitSchema } from '@/lib/commerce/validation';
import { verifyReviewInviteToken } from '@/lib/commerce/reviewService';
import { publicProductFilter } from '@/lib/productVisibility';
import { checkRateLimit } from '@/lib/rateLimiter';
import { publicReadCaches } from '@/lib/boundedPublicCache';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const productId = searchParams.get('productId');

    if (!productId || !mongoose.Types.ObjectId.isValid(productId)) {
      return NextResponse.json(
        { success: false, error: 'Valid productId is required' },
        { status: 400 }
      );
    }

    const objectId = new mongoose.Types.ObjectId(productId);
    await dbConnect();
    const product = await Product.findOne({_id:objectId,...publicProductFilter}).select('updatedAt').lean();
    if (!product) return NextResponse.json({success:false,error:'Product not found.'},{status:404});
    // Fresh visibility/version check prevents a hidden/deleted or modified product using an old cache entry.
    const load = async () => {

      const [reviews, statsAggregation] = await Promise.all([
        Review.find({ productId: objectId, isApproved: true })
          .select('userName userCity rating title comment images isVerifiedBuyer orderId createdAt helpfulCount')
          .sort({ createdAt: -1 })
          .limit(50)
          .lean(),
        Review.aggregate([
          { $match: { productId: objectId, isApproved: true } },
          {
            $group: {
              _id: null,
              totalReviews: { $sum: 1 },
              averageRating: { $avg: '$rating' },
              star5: { $sum: { $cond: [{ $eq: ['$rating', 5] }, 1, 0] } },
              star4: { $sum: { $cond: [{ $eq: ['$rating', 4] }, 1, 0] } },
              star3: { $sum: { $cond: [{ $eq: ['$rating', 3] }, 1, 0] } },
              star2: { $sum: { $cond: [{ $eq: ['$rating', 2] }, 1, 0] } },
              star1: { $sum: { $cond: [{ $eq: ['$rating', 1] }, 1, 0] } },
              withPhotos: {
                $sum: {
                  $cond: [
                    {
                      $and: [
                        { $isArray: '$images' },
                        { $gt: [{ $size: '$images' }, 0] },
                      ],
                    },
                    1,
                    0,
                  ],
                },
              },
            },
          },
        ]),
      ]);

      const stats = statsAggregation[0] || {
        totalReviews: 0,
        averageRating: 0,
        star5: 0,
        star4: 0,
        star3: 0,
        star2: 0,
        star1: 0,
        withPhotos: 0,
      };

      return {
        success: true,
        stats: {
          totalReviews: stats.totalReviews,
          averageRating: Number((stats.averageRating || 0).toFixed(1)),
          ratingBreakdown: {
            5: stats.star5,
            4: stats.star4,
            3: stats.star3,
            2: stats.star2,
            1: stats.star1,
          },
          withPhotosCount: stats.withPhotos,
        },
        reviews: reviews.map(({orderId,...review}:any)=>({...review,isVerifiedBuyer:Boolean(review.isVerifiedBuyer && orderId && mongoose.Types.ObjectId.isValid(orderId))})),
      };
    };
    const version = product.updatedAt instanceof Date ? product.updatedAt.toISOString() : '';
    const payload = version ? await publicReadCaches.reviews.get(objectId.toHexString() + ':' + version, load) : await load();
    return NextResponse.json(payload,{headers:{'Cache-Control':'no-store'}});
  } catch (error: any) {
    console.error('Error fetching reviews:', error);
    return NextResponse.json(
      { success: false, error: 'Internal Server Error' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const quota = checkRateLimit(request, {limit: 5, windowMs: 600000, keyPrefix:'review_submit'});
  if (!quota.success) return NextResponse.json({success:false,error:'Too many review attempts. Please try again later.'},{status:429,headers:{'Retry-After':String(quota.reset)}});
  try {
    if (Number(request.headers.get('content-length') || 0) > 32000) return NextResponse.json({success:false,error:'Review too large.'},{status:413});
    const text = await request.text();
    if (text.length > 32000) return NextResponse.json({success:false,error:'Review too large.'},{status:413});
    let body: unknown;
    try { body = JSON.parse(text); } catch { return NextResponse.json({success:false,error:'Invalid review.'},{status:400}); }
    const parsed = ReviewSubmitSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({success:false,error:parsed.error.issues[0]?.message || 'Invalid review.'},{status:400});
    const {productId,userName,userCity,rating,title,comment,images,reviewToken} = parsed.data;
    if (!mongoose.Types.ObjectId.isValid(productId)) return NextResponse.json({success:false,error:'Valid productId is required.'},{status:400});
    await dbConnect();
    if (!(await Product.exists({_id:productId,...publicProductFilter}))) return NextResponse.json({success:false,error:'Product not found.'},{status:404});
    const verification = reviewToken ? await verifyReviewInviteToken({rawToken:reviewToken,productId,consume:true}) : {valid:false,orderId:undefined};
    if (reviewToken && !verification.valid) return NextResponse.json({success:false,error:'Review invitation is invalid or expired.'},{status:400});
    await Review.create({productId,userName,userCity:userCity||'Pakistan',rating,title:title||'',comment,images:images||[],orderId:verification.orderId||'',isVerifiedBuyer:verification.valid,isApproved:false,moderationStatus:'pending'});
    return NextResponse.json({success:true,message:'Review submitted for moderation.'},{status:201});
  } catch (error) {
    console.error('Error submitting review:', error);
    return NextResponse.json({success:false,error:'Failed to submit review.'},{status:500});
  }
}
