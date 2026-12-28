import { createHash } from 'node:crypto';
import mongoose from 'mongoose';
import Order, { type IOrderDocument } from '@/models/Order';
import Product from '@/models/Product';
import CampaignOffer, { type ICampaignProduct } from '@/models/CampaignOffer';
import { normalizePakistaniPhone } from '@/lib/security';
import { CheckoutRequestSchema, type ValidatedCheckoutInput } from './validation';
import {
  calculatePaymentDiscount,
  calculateShippingFromPolicy,
  getActiveCommercePolicy,
} from './policyService';
import { fromMinorUnits, multiplyMinor, sumMinor, toMinorUnits } from './money';
import {
  CommerceError,
  deductStockInSession,
  type StockRequirement,
} from './inventoryService';

export interface PlaceOrderResult {
  order: IOrderDocument;
  replayed: boolean;
}

/**
 * Computes a deterministic SHA-256 request fingerprint from normalized order fields.
 * Used with idempotencyKey so identical retries replay safely while conflicting reuse returns 409.
 */
export function buildCheckoutFingerprint(input: ValidatedCheckoutInput): string {
  const normalizedItems = [...input.items]
    .map((item) => ({
      productId: item.productId.trim(),
      variantId: (item.variantId || '').trim(),
      variantName: (item.variantName || '').trim(),
      quantity: item.quantity,
    }))
    .sort((a, b) => `${a.productId}:${a.variantId}:${a.variantName}`.localeCompare(`${b.productId}:${b.variantId}:${b.variantName}`));

  const payload = JSON.stringify({
    phone: normalizePakistaniPhone(input.customerDetails.phone),
    city: input.customerDetails.city.trim().toLowerCase(),
    address: input.customerDetails.address.trim().toLowerCase(),
    paymentMethod: input.paymentMethod,
    items: normalizedItems,
  });
  return createHash('sha256').update(payload).digest('hex');
}

/**
 * Server-authoritative transactional order placement.
 * - Never trusts client prices, discounts, shipping, bundle prices, payment status, or totals.
 * - Validates campaign/bundle active flag, startDate, expiryDate, and component stock.
 * - Combines stock requirements across direct items and bundle components.
 * - Enforces idempotencyKey + fingerprint (replays identical retry, rejects conflicting reuse with 409).
 * - Stores immutable line-item, shipping, and policy snapshots.
 */
export async function placeOrder(rawInput: unknown, actor = 'customer_checkout'): Promise<PlaceOrderResult> {
  const parsed = CheckoutRequestSchema.safeParse(rawInput);
  if (!parsed.success) {
    const firstMsg = parsed.error.issues[0]?.message || 'Invalid checkout request.';
    throw new CommerceError(firstMsg, 400, 'VALIDATION_ERROR');
  }

  const input = parsed.data;
  const now = new Date();
  const phoneNormalized = normalizePakistaniPhone(input.customerDetails.phone);
  const fingerprint = buildCheckoutFingerprint(input);
  const idempotencyKey = input.idempotencyKey?.trim() || undefined;

  // Check existing idempotency key BEFORE starting transaction
  if (idempotencyKey) {
    const existing = await Order.findOne({ idempotencyKey });
    if (existing) {
      if (existing.requestFingerprint && existing.requestFingerprint !== fingerprint) {
        throw new CommerceError(
          'Idempotency key was already used with different order details.',
          409,
          'IDEMPOTENCY_CONFLICT'
        );
      }
      return { order: existing, replayed: true };
    }
  }

  const { policy, source: policySource } = await getActiveCommercePolicy();

  const resolvedItems: Array<{
    productId: string;
    name: string;
    sku?: string;
    price: number;
    unitPrice: number;
    lineDiscount: number;
    lineTotal: number;
    quantity: number;
    image: string;
    variantName?: string;
    variantId?: string;
    sourceType: 'direct' | 'bundle';
    offerId?: string;
    promotionTitle?: string;
    costPriceSnapshot?: number;
  }> = [];

  const stockRequirements: StockRequirement[] = [];
  const lineTotalsMinor: number[] = [];
  const affectedProductIds: string[] = [];
  let hasPromotionItems = false;

  // Resolve all products & bundles authoritatively from DB
  for (const cartItem of input.items) {
    const isBundle = cartItem.productId.startsWith('bundle_') || cartItem.productId.startsWith('offer_');

    if (isBundle) {
      const rawOfferId = cartItem.productId.replace(/^(bundle_|offer_)/, '');
      if (!mongoose.Types.ObjectId.isValid(rawOfferId)) {
        throw new CommerceError('Invalid promotional bundle identifier.', 400, 'INVALID_BUNDLE');
      }

      const offer = await CampaignOffer.findById(rawOfferId).lean();
      if (!offer) {
        throw new CommerceError('Promotional bundle not found.', 404, 'BUNDLE_NOT_FOUND');
      }
      if (!offer.isActive) {
        throw new CommerceError(`Offer "${offer.title}" is no longer active.`, 400, 'BUNDLE_INACTIVE');
      }
      if (offer.startDate && new Date(offer.startDate) > now) {
        throw new CommerceError(`Offer "${offer.title}" has not started yet.`, 400, 'BUNDLE_NOT_STARTED');
      }
      if (offer.expiryDate && new Date(offer.expiryDate) < now) {
        throw new CommerceError(`Offer "${offer.title}" has expired.`, 400, 'BUNDLE_EXPIRED');
      }
      if (!Array.isArray(offer.products) || offer.products.length === 0) {
        throw new CommerceError(`Offer "${offer.title}" has no valid products.`, 400, 'BUNDLE_EMPTY');
      }

      // Compute server-authoritative bundle price in minor units
      const bundlePricePkr =
        offer.offerType === 'combo_bundle' && typeof offer.bundlePrice === 'number' && offer.bundlePrice > 0
          ? offer.bundlePrice
          : sumMinor(offer.products.map((p: ICampaignProduct) => toMinorUnits(Math.max(0, p.offerPrice || 0)))) / 100;

      if (bundlePricePkr <= 0) {
        throw new CommerceError(`Offer "${offer.title}" has an invalid price configuration.`, 400, 'BUNDLE_PRICE_INVALID');
      }

      // Validate and expand EVERY component product/variant for stock deduction
      for (const comp of offer.products as ICampaignProduct[]) {
        if (!comp.productId || !mongoose.Types.ObjectId.isValid(comp.productId)) {
          throw new CommerceError(`Offer "${offer.title}" references an invalid component product.`, 400, 'BUNDLE_COMPONENT_INVALID');
        }
        const compProduct = await Product.findById(comp.productId).lean();
        if (!compProduct) {
          throw new CommerceError(`Component product "${comp.name}" in offer "${offer.title}" is unavailable.`, 404, 'BUNDLE_COMPONENT_MISSING');
        }

        const compQtyPerBundle = Number.isSafeInteger(comp.quantity) && (comp.quantity || 0) >= 1 ? (comp.quantity as number) : 1;
        const requiredQty = compQtyPerBundle * cartItem.quantity;

        let matchedVariant: { _id?: mongoose.Types.ObjectId; name: string; stock: number } | undefined;
        if (Array.isArray(compProduct.variants) && compProduct.variants.length > 0) {
          if (comp.variantId) {
            matchedVariant = compProduct.variants.find(
              (v: { _id?: mongoose.Types.ObjectId; name: string; stock: number }) =>
                String(v._id) === String(comp.variantId)
            );
            if (!matchedVariant) {
              throw new CommerceError(
                `Selected variant for "${compProduct.name}" in offer "${offer.title}" is unavailable.`,
                400,
                'BUNDLE_VARIANT_MISSING'
              );
            }
          } else if (comp.variantName) {
            matchedVariant = compProduct.variants.find(
              (v: { _id?: mongoose.Types.ObjectId; name: string; stock: number }) => v.name === comp.variantName
            );
          }
        }

        stockRequirements.push({
          productId: compProduct._id.toString(),
          productName: compProduct.name,
          variantId: matchedVariant?._id ? matchedVariant._id.toString() : undefined,
          variantName: matchedVariant?.name,
          quantity: requiredQty,
          sourceType: 'bundle',
          offerId: offer._id.toString(),
        });
        affectedProductIds.push(compProduct._id.toString());
      }

      const unitMinor = toMinorUnits(bundlePricePkr);
      const lineTotalMinor = multiplyMinor(unitMinor, cartItem.quantity);
      lineTotalsMinor.push(lineTotalMinor);
      hasPromotionItems = true;

      const includedNames = (offer.products as ICampaignProduct[]).map((p) => p.name).join(' + ');
      resolvedItems.push({
        productId: cartItem.productId,
        name: `${offer.title} (${offer.products.length} Items Package)`,
        price: fromMinorUnits(unitMinor),
        unitPrice: fromMinorUnits(unitMinor),
        lineDiscount: 0,
        lineTotal: fromMinorUnits(lineTotalMinor),
        quantity: cartItem.quantity,
        image: offer.products[0]?.image || '/img/product-placeholder.png',
        variantName: `Package Deal: ${includedNames}`,
        variantId: `var_${offer._id.toString()}`,
        sourceType: 'bundle',
        offerId: offer._id.toString(),
        promotionTitle: offer.title,
      });
      continue;
    }

    // Standard product resolution
    let dbProduct = null;
    if (mongoose.Types.ObjectId.isValid(cartItem.productId)) {
      dbProduct = await Product.findById(cartItem.productId).lean();
    }
    if (!dbProduct) {
      dbProduct = await Product.findOne({ slug: cartItem.productId }).lean();
    }
    if (!dbProduct) {
      throw new CommerceError(`Product "${cartItem.productId}" was not found.`, 404, 'PRODUCT_NOT_FOUND');
    }

    let matchedVariant: {
      _id?: mongoose.Types.ObjectId;
      name: string;
      sku?: string;
      price: number;
      stock: number;
      image?: string;
    } | undefined;

    if (Array.isArray(dbProduct.variants) && dbProduct.variants.length > 0) {
      if (cartItem.variantId) {
        matchedVariant = dbProduct.variants.find(
          (v: { _id?: mongoose.Types.ObjectId }) => String(v._id) === String(cartItem.variantId)
        );
      }
      if (!matchedVariant && cartItem.variantName) {
        matchedVariant = dbProduct.variants.find(
          (v: { name: string }) => v.name === cartItem.variantName
        );
      }
      if ((cartItem.variantId || cartItem.variantName) && !matchedVariant) {
        throw new CommerceError(`Selected variant for "${dbProduct.name}" is no longer available.`, 400, 'VARIANT_NOT_FOUND');
      }
    }

    const authoritativePrice = matchedVariant ? matchedVariant.price : dbProduct.price;
    const authoritativeImage = (matchedVariant && matchedVariant.image) || dbProduct.image || '/img/product-placeholder.png';
    const unitMinor = toMinorUnits(Math.max(0, authoritativePrice));
    const lineTotalMinor = multiplyMinor(unitMinor, cartItem.quantity);
    lineTotalsMinor.push(lineTotalMinor);

    stockRequirements.push({
      productId: dbProduct._id.toString(),
      productName: dbProduct.name,
      variantId: matchedVariant?._id ? matchedVariant._id.toString() : undefined,
      variantName: matchedVariant?.name,
      quantity: cartItem.quantity,
      sourceType: 'direct',
    });
    affectedProductIds.push(dbProduct._id.toString());

    resolvedItems.push({
      productId: dbProduct._id.toString(),
      name: dbProduct.name,
      sku: matchedVariant?.sku || dbProduct.sku || undefined,
      price: fromMinorUnits(unitMinor),
      unitPrice: fromMinorUnits(unitMinor),
      lineDiscount: 0,
      lineTotal: fromMinorUnits(lineTotalMinor),
      quantity: cartItem.quantity,
      image: authoritativeImage,
      variantName: matchedVariant?.name,
      variantId: matchedVariant?._id ? matchedVariant._id.toString() : undefined,
      sourceType: 'direct',
      costPriceSnapshot: typeof dbProduct.costPrice === 'number' ? dbProduct.costPrice : undefined,
    });
  }

  // Server-authoritative subtotal, shipping, payment discount, and final total
  const subtotalMinor = sumMinor(lineTotalsMinor);
  const subtotalPkr = fromMinorUnits(subtotalMinor);

  const shippingQuote = calculateShippingFromPolicy(policy, policySource, {
    city: input.customerDetails.city,
    province: input.customerDetails.province,
    subtotalPkr,
    productIds: affectedProductIds,
    now,
  });

  if (input.paymentMethod === 'COD' && !shippingQuote.codAvailable) {
    throw new CommerceError(
      'Cash on Delivery is not available for the selected city or items.',
      400,
      'COD_UNAVAILABLE'
    );
  }

  const paymentDiscount = calculatePaymentDiscount(policy, {
    paymentMethod: input.paymentMethod,
    subtotalPkr,
    hasPromotionItems,
    now,
  });

  const shippingMinor = toMinorUnits(shippingQuote.rate);
  const paymentDiscountMinor = toMinorUnits(paymentDiscount.discountAmount);
  const finalTotalMinor = Math.max(0, subtotalMinor + shippingMinor - paymentDiscountMinor);
  const finalTotalPkr = fromMinorUnits(finalTotalMinor);

  // Decision 6: High-value COD manual confirmation workflow (never auto-cancels)
  const requiresManualConfirmation =
    input.paymentMethod === 'COD' &&
    Boolean(policy.codVerification?.enabled) &&
    policy.codVerification.requireManualConfirmation !== false &&
    finalTotalPkr >= (policy.codVerification?.thresholdAmount ?? 10000);

  const orderObjectId = new mongoose.Types.ObjectId();
  const session = await mongoose.startSession();
  let savedOrder: IOrderDocument | null = null;

  try {
    await session.withTransaction(async () => {
      const stockAllocations = await deductStockInSession({
        session,
        orderId: orderObjectId,
        requirements: stockRequirements,
        actor,
        idempotencyPrefix: idempotencyKey || orderObjectId.toString(),
      });

      const orderDoc = new Order({
        _id: orderObjectId,
        customerDetails: {
          name: input.customerDetails.name,
          phone: input.customerDetails.phone,
          email: input.customerDetails.email || undefined,
          address: input.customerDetails.address,
          city: input.customerDetails.city,
        },
        phoneNormalized,
        idempotencyKey,
        requestFingerprint: fingerprint,
        items: resolvedItems,
        subtotalAmount: subtotalPkr,
        shippingFee: shippingQuote.rate,
        onlineDiscount: paymentDiscount.discountAmount,
        paymentDiscountAmount: paymentDiscount.discountAmount,
        promotionDiscountAmount: 0,
        taxAmount: 0,
        totalAmount: finalTotalPkr,
        paymentMethod: input.paymentMethod,
        // Never mark an order paid without verified payment evidence
        paymentStatus: input.paymentMethod === 'COD' ? 'unpaid' : 'pending_verification',
        status: 'Pending',
        statusHistory: [
          {
            status: 'Pending',
            changedAt: now,
            note: requiresManualConfirmation
              ? `Order placed (high-value COD ≥ PKR ${(policy.codVerification?.thresholdAmount ?? 10000).toLocaleString()} — pending manual confirmation).`
              : 'Order placed.',
            reason: 'order_created',
            actor,
          },
        ],
        requiresManualConfirmation,
        confirmationStatus: requiresManualConfirmation ? 'pending' : 'not_required',
        shippingSnapshot: {
          zone: shippingQuote.zone,
          originalRate: shippingQuote.originalRate,
          rate: shippingQuote.rate,
          discountApplied: shippingQuote.discountApplied,
          discountMessage: shippingQuote.discountMessage,
          deliveryTime: shippingQuote.deliveryTime,
          courier: shippingQuote.courier,
          policyVersion: shippingQuote.policyVersion,
          policySource: shippingQuote.policySource,
        },
        stockAllocations,
        stockRestored: false,
        bookingStatus: 'not_booked',
        whatsappSent: false,
        utmSource: input.utmSource || undefined,
        utmMedium: input.utmMedium || undefined,
        utmCampaign: input.utmCampaign || undefined,
        analyticsSessionId: input.analyticsSessionId,
      });

      savedOrder = await orderDoc.save({ session });
    });
  } catch (err: unknown) {
    // Handle concurrent duplicate idempotencyKey race cleanly (Mongo E11000)
    const mongoErr = err as { code?: number };
    if (idempotencyKey && mongoErr?.code === 11000) {
      const existing = await Order.findOne({ idempotencyKey });
      if (existing) {
        if (existing.requestFingerprint && existing.requestFingerprint !== fingerprint) {
          throw new CommerceError(
            'Idempotency key was already used with different order details.',
            409,
            'IDEMPOTENCY_CONFLICT'
          );
        }
        return { order: existing, replayed: true };
      }
    }
    throw err;
  } finally {
    await session.endSession();
  }

  if (!savedOrder) {
    throw new CommerceError('Order could not be saved.', 500, 'ORDER_SAVE_FAILED');
  }

  return { order: savedOrder, replayed: false };
}
