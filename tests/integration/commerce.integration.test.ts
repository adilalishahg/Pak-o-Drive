import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import mongoose from 'mongoose';
import {
  clearTestDatabase,
  startTestReplicaSet,
  stopTestReplicaSet,
} from '../helpers/mongoReplSet';
import Product from '@/models/Product';
import Order from '@/models/Order';
import CampaignOffer from '@/models/CampaignOffer';
import InventoryMovement from '@/models/InventoryMovement';
import Review from '@/models/Review';
import CommercePolicy from '@/models/CommercePolicy';
import { placeOrder } from '@/lib/commerce/checkoutService';
import {
  CommerceError,
  recordDamagedReturnWriteoff,
  restoreOrderStockOnce,
} from '@/lib/commerce/inventoryService';
import {
  issueReviewInvite,
  recalculateProductRatings,
  verifyReviewInviteToken,
} from '@/lib/commerce/reviewService';
import { buildProposedDraftPolicy } from '@/lib/commerce/policyService';

const makeCustomer = (phone = '0300-1234567', city = 'Lahore') => ({
  name: 'Ali Tester',
  phone,
  address: 'House 12, Street 4, Model Town',
  city,
});

describe('Phase 1 Integration Suite (MongoMemoryReplSet with real ACID transactions)', () => {
  beforeAll(async () => {
    await startTestReplicaSet();
    await Promise.all([
      Product.init(),
      Order.init(),
      CampaignOffer.init(),
      InventoryMovement.init(),
      Review.init(),
      CommercePolicy.init(),
    ]);
  });

  beforeEach(async () => {
    await clearTestDatabase();
  });

  afterAll(async () => {
    await stopTestReplicaSet();
  });

  it('prevents partial stock loss when a multi-product order fails on the second item (#1)', async () => {
    const p1 = await Product.create({
      name: 'Microfiber Cloth',
      slug: 'microfiber-cloth',
      description: 'Car drying towel',
      price: 800,
      originalPrice: 1000,
      category: 'car-care',
      image: '/img/p1.png',
      stock: 5,
    });
    const p2 = await Product.create({
      name: 'Ceramic Spray',
      slug: 'ceramic-spray',
      description: 'Gloss spray',
      price: 2200,
      originalPrice: 2600,
      category: 'car-care',
      image: '/img/p2.png',
      stock: 1,
    });

    await expect(
      placeOrder({
        customerDetails: makeCustomer(),
        items: [
          { productId: p1._id.toString(), quantity: 2 },
          { productId: p2._id.toString(), quantity: 3 }, // exceeds stock 1
        ],
      })
    ).rejects.toThrow(CommerceError);

    expect((await Product.findById(p1._id).lean())?.stock).toBe(5);
    expect((await Product.findById(p2._id).lean())?.stock).toBe(1);
    expect(await Order.countDocuments()).toBe(0);
    expect(await InventoryMovement.countDocuments()).toBe(0);
  });

  it('prevents overselling and negative stock under concurrent flash-sale orders (#2, #3)', async () => {
    const product = await Product.create({
      name: 'Solar Perfume',
      slug: 'solar-perfume',
      description: 'Dashboard car fragrance',
      price: 1500,
      originalPrice: 1900,
      category: 'fragrances',
      image: '/img/perfume.png',
      stock: 3,
    });

    const attempts = await Promise.allSettled(
      Array.from({ length: 10 }, (_, idx) =>
        placeOrder({
          customerDetails: makeCustomer(`0300-123456${idx}`),
          items: [{ productId: product._id.toString(), quantity: 1 }],
        })
      )
    );

    const succeeded = attempts.filter((a) => a.status === 'fulfilled').length;
    const finalStock = (await Product.findById(product._id).lean())?.stock;

    expect(succeeded).toBe(3);
    expect(finalStock).toBe(0);
    expect(await Order.countDocuments()).toBe(3);
    expect(await InventoryMovement.countDocuments({ productId: product._id })).toBe(3);
  });

  it('validates and deducts variant-level stock and ledger records accurately (#4, #5)', async () => {
    const product = await Product.create({
      name: 'H4 LED Bulbs',
      slug: 'h4-led-bulbs',
      description: 'Headlight kit',
      price: 3500,
      originalPrice: 4000,
      category: 'lighting',
      image: '/img/led.png',
      stock: 10,
      variants: [
        { name: '6000K White', price: 3800, stock: 2, image: '' },
        { name: '3000K Yellow', price: 3600, stock: 4, image: '' },
      ],
    });
    const whiteVariantId = product.variants![0]._id!.toString();

    const { order } = await placeOrder({
      customerDetails: makeCustomer(),
      items: [{ productId: product._id.toString(), variantId: whiteVariantId, quantity: 2 }],
    });

    const refreshed = await Product.findById(product._id).lean();
    expect(refreshed?.variants?.[0].stock).toBe(0);
    expect(refreshed?.variants?.[1].stock).toBe(4);
    expect(order.items[0].unitPrice).toBe(3800);

    const ledger = await InventoryMovement.findOne({ orderId: order._id }).lean();
    expect(ledger?.quantity).toBe(-2);
    expect(ledger?.previousStock).toBe(2);
    expect(ledger?.resultingStock).toBe(0);
  });

  it('validates active/expiry dates and deducts bundle component stock combined with direct items (#6–#10)', async () => {
    const p1 = await Product.create({
      name: 'Dash Cleaner',
      slug: 'dash-cleaner',
      description: 'Interior spray',
      price: 1000,
      originalPrice: 1200,
      category: 'car-care',
      image: '/img/c1.png',
      stock: 3,
    });
    const p2 = await Product.create({
      name: 'Foam Pad',
      slug: 'foam-pad',
      description: 'Applicator',
      price: 500,
      originalPrice: 600,
      category: 'car-care',
      image: '/img/c2.png',
      stock: 5,
    });

    const expiredOffer = await CampaignOffer.create({
      title: 'Expired Combo',
      offerType: 'combo_bundle',
      isActive: true,
      expiryDate: new Date(Date.now() - 86_400_000),
      bundlePrice: 1200,
      products: [
        { productId: p1._id.toString(), name: p1.name, slug: p1.slug, image: p1.image, originalPrice: 1000, offerPrice: 700, quantity: 1 },
        { productId: p2._id.toString(), name: p2.name, slug: p2.slug, image: p2.image, originalPrice: 500, offerPrice: 500, quantity: 1 },
      ],
    });
    await expect(
      placeOrder({
        customerDetails: makeCustomer(),
        items: [{ productId: `bundle_${expiredOffer._id.toString()}`, quantity: 1 }],
      })
    ).rejects.toThrow(/expired/i);

    const inactiveOffer = await CampaignOffer.create({
      title: 'Inactive Combo',
      offerType: 'combo_bundle',
      isActive: false,
      bundlePrice: 1200,
      products: [
        { productId: p1._id.toString(), name: p1.name, slug: p1.slug, image: p1.image, originalPrice: 1000, offerPrice: 700, quantity: 1 },
        { productId: p2._id.toString(), name: p2.name, slug: p2.slug, image: p2.image, originalPrice: 500, offerPrice: 500, quantity: 1 },
      ],
    });
    await expect(
      placeOrder({
        customerDetails: makeCustomer(),
        items: [{ productId: `bundle_${inactiveOffer._id.toString()}`, quantity: 1 }],
      })
    ).rejects.toThrow(/no longer active/i);

    const activeOffer = await CampaignOffer.create({
      title: 'Interior Kit',
      offerType: 'combo_bundle',
      isActive: true,
      expiryDate: new Date(Date.now() + 86_400_000),
      bundlePrice: 1250,
      products: [
        { productId: p1._id.toString(), name: p1.name, slug: p1.slug, image: p1.image, originalPrice: 1000, offerPrice: 800, quantity: 1 },
        { productId: p2._id.toString(), name: p2.name, slug: p2.slug, image: p2.image, originalPrice: 500, offerPrice: 450, quantity: 2 },
      ],
    });

    // Combined demand for p1 = 2 (direct) + 2 (bundle x2) = 4 > stock 3 => rejected!
    await expect(
      placeOrder({
        customerDetails: makeCustomer(),
        items: [
          { productId: p1._id.toString(), quantity: 2 },
          { productId: `bundle_${activeOffer._id.toString()}`, quantity: 2 },
        ],
      })
    ).rejects.toThrow(CommerceError);
    expect((await Product.findById(p1._id).lean())?.stock).toBe(3);

    // Valid combined order: p1 = 1 (direct) + 1 (bundle) = 2; p2 = 2 (bundle)
    await placeOrder({
      customerDetails: makeCustomer(),
      items: [
        { productId: p1._id.toString(), quantity: 1 },
        { productId: `bundle_${activeOffer._id.toString()}`, quantity: 1 },
      ],
    });
    expect((await Product.findById(p1._id).lean())?.stock).toBe(1);
    expect((await Product.findById(p2._id).lean())?.stock).toBe(3);
  });

  it('ignores tampered client totals, enforces idempotency, allows distinct same-phone orders, and flags high-value COD (#11–#16)', async () => {
    const product = await Product.create({
      name: 'Android Panel',
      slug: 'android-panel',
      description: 'Car multimedia',
      price: 12000,
      originalPrice: 14000,
      category: 'electronics',
      image: '/img/panel.png',
      stock: 10,
    });

    // Client tries passing price=1, shippingFee=0, onlineDiscount=5000, totalAmount=1
    const first = await placeOrder({
      customerDetails: makeCustomer('0300-1111111', 'Lahore'),
      items: [{ productId: product._id.toString(), quantity: 1, price: 1 }],
      paymentMethod: 'COD',
      idempotencyKey: 'idem_key_0001',
      shippingFee: 0,
      onlineDiscount: 5000,
      totalAmount: 1,
    });

    expect(first.replayed).toBe(false);
    expect(first.order.totalAmount).toBe(12000); // Free delivery @ >= 5k in Punjab/KPK, 0 COD discount
    expect(first.order.requiresManualConfirmation).toBe(true); // >= PKR 10,000 threshold
    expect(first.order.confirmationStatus).toBe('pending');
    expect(first.order.status).toBe('Pending'); // NEVER auto-cancelled

    // Exact retry with same idempotencyKey returns original order
    const retry = await placeOrder({
      customerDetails: makeCustomer('0300-1111111', 'Lahore'),
      items: [{ productId: product._id.toString(), quantity: 1 }],
      paymentMethod: 'COD',
      idempotencyKey: 'idem_key_0001',
    });
    expect(retry.replayed).toBe(true);
    expect(retry.order._id.toString()).toBe(first.order._id.toString());

    // Conflicting reuse of same idempotencyKey is rejected
    await expect(
      placeOrder({
        customerDetails: makeCustomer('0300-1111111', 'Karachi'),
        items: [{ productId: product._id.toString(), quantity: 2 }],
        paymentMethod: 'COD',
        idempotencyKey: 'idem_key_0001',
      })
    ).rejects.toThrow(/already used/i);

    // Legitimate separate order from SAME phone within 20 seconds succeeds!
    const second = await placeOrder({
      customerDetails: makeCustomer('0300-1111111', 'Lahore'),
      items: [{ productId: product._id.toString(), quantity: 1 }],
      paymentMethod: 'COD',
      idempotencyKey: 'idem_key_0002',
    });
    expect(second.replayed).toBe(false);
    expect(second.order._id.toString()).not.toBe(first.order._id.toString());
    expect(await Order.countDocuments()).toBe(2);
    expect((await Product.findById(product._id).lean())?.stock).toBe(8);
  });

  it('restores cancelled stock exactly once and does NOT restock damaged returns (#19, #20)', async () => {
    const product = await Product.create({
      name: 'Car Vacuum',
      slug: 'car-vacuum',
      description: 'Portable vacuum',
      price: 3000,
      originalPrice: 3500,
      category: 'gadgets',
      image: '/img/vac.png',
      stock: 5,
    });

    const { order } = await placeOrder({
      customerDetails: makeCustomer(),
      items: [{ productId: product._id.toString(), quantity: 2 }],
    });
    expect((await Product.findById(product._id).lean())?.stock).toBe(3);

    const r1 = await restoreOrderStockOnce({
      orderId: order._id.toString(),
      movementType: 'cancel_restock',
      reason: 'Customer cancelled',
      actor: 'admin',
    });
    const r2 = await restoreOrderStockOnce({
      orderId: order._id.toString(),
      movementType: 'cancel_restock',
      reason: 'Duplicate cancel call',
      actor: 'admin',
    });
    expect(r1.restored).toBe(true);
    expect(r2.restored).toBe(false);
    expect((await Product.findById(product._id).lean())?.stock).toBe(5);

    // Damaged return write-off leaves sellable stock untouched
    await recordDamagedReturnWriteoff({
      orderId: order._id.toString(),
      productId: product._id.toString(),
      quantity: 1,
      reason: 'Broken shell',
      actor: 'admin',
      idempotencyKey: `writeoff:${order._id.toString()}:1`,
    });
    expect((await Product.findById(product._id).lean())?.stock).toBe(5);
  });

  it('enforces delivered-order review invite verification and accurate rating aggregation (#25–#27)', async () => {
    const product = await Product.create({
      name: 'Leather Cleaner',
      slug: 'leather-cleaner',
      description: 'Seat conditioner',
      price: 1800,
      originalPrice: 2200,
      category: 'car-care',
      image: '/img/leather.png',
      stock: 10,
    });
    expect(product.rating).toBe(0);
    expect(product.reviewsCount).toBe(0);

    const { order } = await placeOrder({
      customerDetails: makeCustomer(),
      items: [{ productId: product._id.toString(), quantity: 1 }],
    });

    // Cannot issue invite before Delivered
    await expect(
      issueReviewInvite({ orderId: order._id.toString(), productId: product._id.toString() })
    ).rejects.toThrow(/Delivered/i);

    await Order.findByIdAndUpdate(order._id, { $set: { status: 'Delivered' } });
    const { rawToken } = await issueReviewInvite({
      orderId: order._id.toString(),
      productId: product._id.toString(),
    });

    // First verify & consume succeeds; replay fails
    const v1 = await verifyReviewInviteToken({ rawToken, productId: product._id.toString(), consume: true });
    const v2 = await verifyReviewInviteToken({ rawToken, productId: product._id.toString(), consume: true });
    expect(v1.valid).toBe(true);
    expect(v2.valid).toBe(false);

    // Unapproved reviews must NOT affect product rating
    await Review.create({
      productId: product._id,
      orderId: order._id.toString(),
      userName: 'Ali',
      rating: 4,
      comment: 'Works great on Corolla seats.',
      isVerifiedBuyer: true,
      isApproved: false,
      moderationStatus: 'pending',
    });
    expect(await recalculateProductRatings(product._id)).toEqual({ rating: 0, reviewsCount: 0 });

    // Approving calculates exact rating and writes `reviewsCount` (typo fixed!)
    await Review.updateOne({ orderId: order._id.toString() }, { $set: { isApproved: true, moderationStatus: 'approved' } });
    await Review.create({
      productId: product._id,
      userName: 'Sara',
      rating: 5,
      comment: 'Very clean finish and mild scent.',
      isVerifiedBuyer: false,
      isApproved: true,
      moderationStatus: 'approved',
    });
    const agg = await recalculateProductRatings(product._id);
    expect(agg).toEqual({ rating: 4.5, reviewsCount: 2 });

    const savedProd = await Product.findById(product._id).lean();
    expect(savedProd?.rating).toBe(4.5);
    expect(savedProd?.reviewsCount).toBe(2);
  });

  it('preserves historical order totals when product prices or policy change (#33)', async () => {
    const product = await Product.create({
      name: 'Wiper Blades',
      slug: 'wiper-blades',
      description: 'All-weather blades',
      price: 1200,
      originalPrice: 1500,
      category: 'exterior',
      image: '/img/wipers.png',
      stock: 10,
    });

    const { order } = await placeOrder({
      customerDetails: makeCustomer('0300-9999999', 'Rawalpindi'),
      items: [{ productId: product._id.toString(), quantity: 1 }],
    });
    const originalTotal = order.totalAmount;

    // Now update product price AND activate new proposed shipping policy (RWP 150)
    await Product.findByIdAndUpdate(product._id, { $set: { price: 2500 } });
    const draft = buildProposedDraftPolicy();
    await CommercePolicy.create({ ...draft, key: 'active', status: 'active', version: 2 });

    const reloaded = (await Order.findById(order._id).lean()) as { totalAmount: number; items: Array<{ unitPrice: number }> } | null;
    expect(reloaded?.totalAmount).toBe(originalTotal);
    expect(reloaded?.items[0].unitPrice).toBe(1200);
    expect(mongoose.Types.ObjectId.isValid(order._id.toString())).toBe(true);
  });
});
