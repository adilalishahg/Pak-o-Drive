import mongoose from 'mongoose';
import { NextResponse } from 'next/server';
import dbConnect from '@/lib/mongodb';
import Review from '@/models/Review';
import { isAdminAuthenticated } from '@/lib/adminAuth';
import { purgeCacheTags } from '@/lib/cache';
import { recalculateProductRatings } from '@/lib/commerce/reviewService';

export async function GET(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }
  try {
    await dbConnect();
    const { searchParams } = new URL(request.url);
    const status = searchParams.get('status') || 'pending';
    const limit = Math.min(100, Math.max(1, parseInt(searchParams.get('limit') || '50', 10) || 50));

    const query: Record<string, unknown> = {};
    if (['pending', 'approved', 'rejected'].includes(status)) {
      query.$or = [{ moderationStatus: status },
        { moderationStatus: { $exists: false }, isApproved: status === 'approved' }];
      if (status === 'rejected') query.$or = [{ moderationStatus: 'rejected' }];
    }

    const reviews = await Review.find(query).sort({ createdAt: -1 }).limit(limit).lean();
    return NextResponse.json({ success: true, data: reviews });
  } catch (error) {
    console.error('Error loading admin reviews:', error);
    return NextResponse.json({ success: false, error: 'Failed to load reviews.' }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }
  try {
    await dbConnect();
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ success: false, error: 'Invalid request body.' }, { status: 400 });
    }
    const { reviewId, action, rejectionReason } = body as Record<string, unknown>;
    if (typeof reviewId !== 'string' || !mongoose.Types.ObjectId.isValid(reviewId)) {
      return NextResponse.json({ success: false, error: 'Valid reviewId is required.' }, { status: 400 });
    }
    if (action !== 'approve' && action !== 'reject') {
      return NextResponse.json({ success: false, error: 'Action must be "approve" or "reject".' }, { status: 400 });
    }

    const review = await Review.findByIdAndUpdate(
      reviewId,
      {
        $set: {
          isApproved: action === 'approve',
          moderationStatus: action === 'approve' ? 'approved' : 'rejected',
          moderatedAt: new Date(),
          moderatedBy: 'admin',
          rejectionReason: action === 'reject' && typeof rejectionReason === 'string' ? rejectionReason.trim().slice(0, 500) : undefined,
        },
      },
      { new: true }
    );

    if (!review) {
      return NextResponse.json({ success: false, error: 'Review not found.' }, { status: 404 });
    }

    // Clear public reads even if the derived rating refresh fails.
    purgeCacheTags(['reviews', 'products', 'product-' + String(review.productId)]);
    const stats = await recalculateProductRatings(review.productId);
    purgeCacheTags(['reviews', 'products', 'product-' + String(review.productId)]);
    return NextResponse.json({ success: true, data: review, productStats: stats });
  } catch (error) {
    console.error('Error moderating review:', error);
    return NextResponse.json({ success: false, error: 'Failed to moderate review.' }, { status: 500 });
  }
}
