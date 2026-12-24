import { createHash, randomBytes } from 'node:crypto';
import mongoose from 'mongoose';
import Order from '@/models/Order';
import Product from '@/models/Product';
import Review from '@/models/Review';
import ReviewInvite from '@/models/ReviewInvite';

const DEFAULT_INVITE_TTL_DAYS = 30;

export function hashReviewToken(rawToken: string): string {
  return createHash('sha256').update(rawToken).digest('hex');
}

/**
 * Creates a single-use, expiring review invitation token strictly for a Delivered order item.
 */
export async function issueReviewInvite(params: {
  orderId: string;
  productId: string;
  ttlDays?: number;
}): Promise<{ rawToken: string; expiresAt: Date }> {
  if (!mongoose.Types.ObjectId.isValid(params.orderId) || !mongoose.Types.ObjectId.isValid(params.productId)) {
    throw new Error('Invalid orderId or productId for review invite.');
  }
  const order = await Order.findById(params.orderId).lean();
  if (!order) throw new Error('Order not found.');
  if (order.status !== 'Delivered') {
    throw new Error('Review invitations can only be issued for Delivered orders.');
  }

  const containsProduct = (order.items || []).some((item: { productId: string }) => {
    return String(item.productId) === String(params.productId);
  });
  if (!containsProduct) {
    throw new Error('Order does not include this product.');
  }

  const rawToken = randomBytes(24).toString('hex');
  const expiresAt = new Date(Date.now() + (params.ttlDays ?? DEFAULT_INVITE_TTL_DAYS) * 24 * 60 * 60 * 1000);

  await ReviewInvite.create({
    tokenHash: hashReviewToken(rawToken),
    orderId: new mongoose.Types.ObjectId(params.orderId),
    productId: new mongoose.Types.ObjectId(params.productId),
    customerPhoneNormalized: order.phoneNormalized || undefined,
    expiresAt,
    usedAt: null,
  });

  return { rawToken, expiresAt };
}

/**
 * Verifies a review invitation token against a Delivered order containing the product.
 * Marks token used atomically on verification when `consume` is true.
 */
export async function verifyReviewInviteToken(params: {
  rawToken: string;
  productId: string;
  consume?: boolean;
}): Promise<{ valid: boolean; orderId?: string; reason?: string }> {
  if (!params.rawToken || params.rawToken.length < 16) {
    return { valid: false, reason: 'Invalid review invitation token.' };
  }
  const tokenHash = hashReviewToken(params.rawToken);
  const now = new Date();
  const query = {
    tokenHash,
    productId: new mongoose.Types.ObjectId(params.productId),
    usedAt: null,
    expiresAt: { $gt: now },
  };

  const invite = params.consume
    ? await ReviewInvite.findOneAndUpdate(query, { $set: { usedAt: now } }, { new: true })
    : await ReviewInvite.findOne(query).lean();

  if (!invite) {
    return { valid: false, reason: 'Review invitation token is invalid, expired, or already used.' };
  }

  const order = await Order.findById(invite.orderId).select('status').lean();
  if (!order || order.status !== 'Delivered') {
    return { valid: false, reason: 'Linked order is not in Delivered status.' };
  }

  return { valid: true, orderId: invite.orderId.toString() };
}

/**
 * Recalculates Product.rating and Product.reviewsCount strictly from APPROVED real Review documents.
 * Zero approved reviews MUST produce rating: 0 and reviewsCount: 0 (never 5.0 or fabricated counts).
 * Fixes the legacy typo bug where `reviews/route.ts` wrote `reviewCount` instead of `reviewsCount`.
 */
export async function recalculateProductRatings(productId: string | mongoose.Types.ObjectId): Promise<{
  rating: number;
  reviewsCount: number;
}> {
  const objectId = typeof productId === 'string' ? new mongoose.Types.ObjectId(productId) : productId;

  const aggregate = await Review.aggregate([
    { $match: { productId: objectId, isApproved: true } },
    {
      $group: {
        _id: '$productId',
        average: { $avg: '$rating' },
        count: { $sum: 1 },
      },
    },
  ]);

  const rating = aggregate.length > 0 ? Number(aggregate[0].average.toFixed(1)) : 0;
  const reviewsCount = aggregate.length > 0 ? Number(aggregate[0].count) : 0;

  await Product.findByIdAndUpdate(objectId, {
    $set: {
      rating,
      reviewsCount,
    },
  });

  return { rating, reviewsCount };
}
