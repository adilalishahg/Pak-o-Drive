/**
 * Read-only migration safety audit script.
 * Checks for duplicate slugs, negative stock, duplicate order idempotency keys,
 * and expired active campaign offers BEFORE adding indexes or promoting policies.
 *
 * Usage:
 *   npx tsx scripts/dry-run-check-migration.ts
 */
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import Product from '../src/models/Product';
import Order from '../src/models/Order';
import CampaignOffer from '../src/models/CampaignOffer';

dotenv.config({ path: '.env' });

async function main() {
  const uri = process.env.TEST_MONGODB_URI || process.env.MONGODB_URI;
  if (!uri) {
    console.error('Missing TEST_MONGODB_URI / MONGODB_URI.');
    process.exit(1);
  }

  await mongoose.connect(uri);

  const [dupSlugs, negStock, negVariantStock, dupIdemp, expiredActiveOffers] = await Promise.all([
    Product.aggregate([
      { $match: { slug: { $exists: true, $ne: '' } } },
      { $group: { _id: '$slug', count: { $sum: 1 } } },
      { $match: { count: { $gt: 1 } } },
    ]),
    Product.countDocuments({ stock: { $lt: 0 } }),
    Product.countDocuments({ 'variants.stock': { $lt: 0 } }),
    Order.aggregate([
      { $match: { idempotencyKey: { $exists: true, $ne: null } } },
      { $group: { _id: '$idempotencyKey', count: { $sum: 1 } } },
      { $match: { count: { $gt: 1 } } },
    ]),
    CampaignOffer.countDocuments({ isActive: true, expiryDate: { $lt: new Date() } }),
  ]);

  console.log('--- Phase 1 Migration Safety Audit (DRY-RUN, read-only) ---');
  console.log(`Duplicate product slugs: ${dupSlugs.length}`);
  console.log(`Products with negative stock: ${negStock}`);
  console.log(`Products with negative variant stock: ${negVariantStock}`);
  console.log(`Duplicate order idempotencyKeys: ${dupIdemp.length}`);
  console.log(`Active but expired campaign offers: ${expiredActiveOffers}`);

  await mongoose.disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
