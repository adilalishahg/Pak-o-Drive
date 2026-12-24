/**
 * Dry-run reconciliation script for legacy product ratings & review counts.
 * Read-only by default — NEVER modifies production data unless --apply is explicitly passed
 * after written owner approval.
 *
 * Usage:
 *   npx tsx scripts/dry-run-reconcile-reviews.ts
 */
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import Product from '../src/models/Product';
import Review from '../src/models/Review';

dotenv.config({ path: '.env' });

async function main() {
  const apply = process.argv.includes('--apply');
  const uri = process.env.TEST_MONGODB_URI || process.env.MONGODB_URI;
  if (!uri) {
    console.error('Missing TEST_MONGODB_URI / MONGODB_URI.');
    process.exit(1);
  }
  if (apply && !process.env.ALLOW_DATA_CORRECTION) {
    console.error('Refusing --apply without explicit ALLOW_DATA_CORRECTION=1 approval.');
    process.exit(1);
  }

  await mongoose.connect(uri);
  const products = await Product.find({}).select('name slug rating reviewsCount').lean();

  let mismatched = 0;
  let unsupportedRatings = 0;
  let totalApprovedReviews = 0;

  for (const p of products) {
    const agg = await Review.aggregate([
      { $match: { productId: p._id, isApproved: true } },
      { $group: { _id: null, count: { $sum: 1 }, avg: { $avg: '$rating' } } },
    ]);
    const realCount = agg[0]?.count || 0;
    const realAvg = realCount > 0 ? Number(agg[0].avg.toFixed(1)) : 0;
    totalApprovedReviews += realCount;

    if (p.reviewsCount !== realCount || p.rating !== realAvg) {
      mismatched++;
      if (realCount === 0 && (p.rating > 0 || p.reviewsCount > 0)) {
        unsupportedRatings++;
      }
      console.log(
        `[MISMATCH] ${p.slug || p._id}: stored=(rating=${p.rating}, reviewsCount=${p.reviewsCount}) vs real=(rating=${realAvg}, reviewsCount=${realCount})`
      );
      if (apply) {
        await Product.findByIdAndUpdate(p._id, {
          $set: { rating: realAvg, reviewsCount: realCount },
        });
      }
    }
  }

  console.log('\n--- Summary ---');
  console.log(`Mode: ${apply ? 'APPLY' : 'DRY-RUN (no writes)'}`);
  console.log(`Products scanned: ${products.length}`);
  console.log(`Total approved reviews: ${totalApprovedReviews}`);
  console.log(`Mismatched products: ${mismatched}`);
  console.log(`Products with unsupported ratings (0 real reviews): ${unsupportedRatings}`);

  await mongoose.disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
