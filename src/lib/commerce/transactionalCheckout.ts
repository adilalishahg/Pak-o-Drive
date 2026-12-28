import { createHash } from 'node:crypto';
import mongoose from 'mongoose';
import Order, {type IOrderDocument, type IStockAllocation} from '@/models/Order';
import Product from '@/models/Product';
import CampaignOffer from '@/models/CampaignOffer';
import {publicProductFilter,isActiveOffer} from '@/lib/productVisibility';
import {calculateDeliveryFee} from '@/lib/shippingRates';
import {selectCheckoutVariant} from './selectCheckoutVariant';
import {reserveStock} from './stockReservation';
import type {ValidatedCheckoutInput} from './validation';

export class CheckoutTransactionError extends Error {
  constructor(message: string, public readonly status: number) {
    super(message);
    this.name = 'CheckoutTransactionError';
  }
}

interface TransactionalCheckoutResult {
  order: IOrderDocument;
  replayed: boolean;
}

// Retain the live route's fingerprint exactly so retries of a pre-deployment
// order remain safe across a release. No client price or payment status is used.
export function liveCheckoutFingerprint(input: ValidatedCheckoutInput): string {
  return createHash('sha256').update(JSON.stringify({
    customerDetails: input.customerDetails,
    items: input.items,
    rawPaymentMethod: input.paymentMethod,
  })).digest('hex');
}


let idempotencyIndexVerified: Promise<void> | undefined;
async function verifyIdempotencyIndex() {
  if (!idempotencyIndexVerified) {
    idempotencyIndexVerified = (async () => {
      await Order.init();
      const indexes = await Order.listIndexes();
      const hasUniqueKey = indexes.some(index =>
        index.unique === true && Object.keys(index.key).length === 1 && index.key.idempotencyKey === 1 &&
        !index.partialFilterExpression
      );
      if (!hasUniqueKey) throw new CheckoutTransactionError('Checkout is temporarily unavailable. Please try again later.',503);
    })().catch(error => {
      // A transient index-check failure must be retried on a later request.
      idempotencyIndexVerified = undefined;
      throw error;
    });
  }
  return idempotencyIndexVerified;
}

function replay(order: IOrderDocument, fingerprint: string): TransactionalCheckoutResult {
  if (order.requestFingerprint !== fingerprint) {
    throw new CheckoutTransactionError('Order changed. Please start a new checkout attempt.',409);
  }
  return {order,replayed:true};
}

/**
 * The active storefront checkout, preserving published product/variant rules,
 * current delivery charges, online discount and receipt shape. Stock decrements,
 * order creation and the pending notification flag commit together. MongoDB
 * aborts them together on an exception or process death before commit. Do not
 * fall back to nontransactional writes on an unsupported database.
 */
export async function placeTransactionalOrder(input: ValidatedCheckoutInput): Promise<TransactionalCheckoutResult> {
  const {customerDetails,items,paymentMethod:rawPaymentMethod,utmSource,utmMedium,utmCampaign,idempotencyKey,analyticsSessionId} = input;
  const requestFingerprint = liveCheckoutFingerprint(input);

  // Wait for the existing unique sparse idempotency index before transactions.
  // A missing index is not safe for concurrent orders with the same key.
  await verifyIdempotencyIndex();
  const session = await mongoose.startSession();
  try {
    return await session.withTransaction(async () => {
      // The transaction callback may execute multiple times after write
      // conflicts. Rebuild all mutable state inside the callback each time.
      if (idempotencyKey) {
        const existing = await Order.findOne({idempotencyKey}).session(session);
        if (existing) return replay(existing,requestFingerprint);
      }
      // 3. Resolve product info & calculate totals
      const resolvedItems = [];
      let calculatedTotal = 0;
      const allocations: IStockAllocation[] = [];
      for (const cartItem of items) {
        // Check if item is a promotional Campaign Offer / Bundle
        const isBundle =
          typeof cartItem.productId === 'string' &&
          (cartItem.productId.startsWith('bundle_') || cartItem.productId.startsWith('offer_'));

        if (isBundle) {
          const rawOfferId = cartItem.productId.replace(/^(bundle_|offer_)/, '');
          let offer = null;
          if (mongoose.Types.ObjectId.isValid(rawOfferId)) {
            offer = await CampaignOffer.findById(rawOfferId).session(session);
          }

          if (!offer || !isActiveOffer(offer)) throw new CheckoutTransactionError('This offer is no longer available.', 400);
          if (offer) {
            const dealPrice =
              offer.offerType === 'combo_bundle' && offer.bundlePrice > 0
                ? offer.bundlePrice
                : offer.products.reduce((a: number, b: any) => a + (b.offerPrice || 0), 0);
            if (!Number.isFinite(dealPrice) || dealPrice <= 0 || !offer.products?.length) throw new CheckoutTransactionError('Offer configuration is invalid.', 400);
            for (const component of offer.products) {
              if (!mongoose.Types.ObjectId.isValid(component.productId)) throw new CheckoutTransactionError('Offer component unavailable.', 400);
              const componentProduct = await Product.findOne({_id:component.productId,...publicProductFilter}).session(session);
              if (!componentProduct) throw new CheckoutTransactionError('Offer component unavailable.', 400);
              const chosen = selectCheckoutVariant(componentProduct,component.variantId,component.variantName);
              if (componentProduct.variants?.length && !chosen) throw new CheckoutTransactionError('Offer variant unavailable. Please contact support.', 400);
              const perBundle = component.quantity ?? 1;
              const units = perBundle * cartItem.quantity;
              if (!Number.isSafeInteger(units) || units < 1 || units > 10000) throw new CheckoutTransactionError('Invalid bundle quantity.', 400);
              if (!(await reserveStock(componentProduct,chosen,units,allocations,'bundle',offer._id.toString(),Product,session))) throw new CheckoutTransactionError('A bundle component is out of stock.', 409);
            }
            const includedNames = offer.products.map((p: any) => p.name).join(' + ');

            resolvedItems.push({
              productId: cartItem.productId,
              name: `${offer.title} (${offer.products.length} Items Package)`,
              price: dealPrice,
              quantity: cartItem.quantity,
              image: offer.products[0]?.image || '/img/product-placeholder.png',
              variantName: `Package Deal: ${includedNames}`,
              variantId: `var_${offer._id}`,
            });

            calculatedTotal += dealPrice * cartItem.quantity;
            continue; // All bundle component stock has been reserved above.
          }
        }

        let dbProduct = null;
        if (mongoose.Types.ObjectId.isValid(cartItem.productId)) {
          dbProduct = await Product.findOne({_id:cartItem.productId,...publicProductFilter}).session(session);
        }
        if (!dbProduct) {
          dbProduct = await Product.findOne({ slug: cartItem.productId, ...publicProductFilter }).session(session);
        }

        if (!dbProduct) {
          throw new CheckoutTransactionError(`Product with ID or Slug "${cartItem.productId}" not found.`,404);
        }

        const matchedVariant = selectCheckoutVariant(dbProduct,cartItem.variantId,cartItem.variantName);
        if (dbProduct.variants?.length && !matchedVariant) throw new CheckoutTransactionError('Please select an available product option.', 400);
        const resolvedPrice = matchedVariant?.price ?? dbProduct.price;
        const resolvedImage = matchedVariant?.image || dbProduct.image || '/img/product-placeholder.png';
        if (!Number.isFinite(resolvedPrice) || resolvedPrice < 0) throw new CheckoutTransactionError('Product price unavailable.', 400);
        if (!(await reserveStock(dbProduct,matchedVariant,cartItem.quantity,allocations,'direct',undefined,Product,session))) throw new CheckoutTransactionError('Insufficient stock. Please adjust your cart.', 409);

        const itemTotal = resolvedPrice * cartItem.quantity;
        calculatedTotal += itemTotal;

        resolvedItems.push({
          productId: dbProduct._id.toString(),
          name: dbProduct.name,
          price: resolvedPrice,
          quantity: cartItem.quantity,
          image: resolvedImage,
          variantName: matchedVariant ? matchedVariant.name : undefined,
          variantId: matchedVariant ? matchedVariant._id?.toString() : undefined,
        });
      }

      // 5. Calculate verified server-side shipping fee & online discount
      const validPaymentMethod = ['JazzCash', 'Easypaisa', 'Bank Transfer'].includes(rawPaymentMethod)
        ? rawPaymentMethod
        : 'COD';
      const onlineDiscount = validPaymentMethod !== 'COD' ? 150 : 0;

      const verifiedShipping = calculateDeliveryFee(customerDetails.city, calculatedTotal);
      const shippingFee = verifiedShipping.rate;
      const finalTotalAmount = Math.max(0, calculatedTotal + shippingFee - onlineDiscount);
      if (!Number.isFinite(finalTotalAmount)) throw new CheckoutTransactionError('Order total unavailable.',400);

      // Save order in MongoDB
      const order = new Order({
        customerDetails,
        idempotencyKey,
        requestFingerprint,
        stockAllocations: allocations.map(a=>({...a})),
        stockReservationRecorded: true,
        subtotalAmount: calculatedTotal,
        paymentStatus: validPaymentMethod === 'COD' ? 'unpaid' : 'pending_verification',
        statusHistory: [{status: 'Pending', changedAt: new Date(), note: 'Order submitted'}],
        items: resolvedItems,
        shippingFee,
        onlineDiscount,
        totalAmount: finalTotalAmount,
        paymentMethod: validPaymentMethod,
        status: 'Pending',
        whatsappSent: false,
        adminNotificationStatus: 'pending',
        utmSource: utmSource || undefined,
        utmMedium: utmMedium || undefined,
        utmCampaign: utmCampaign || undefined,
        analyticsSessionId,
      });


      const savedOrder = await order.save({session});
      return {order:savedOrder,replayed:false};
    }, {readConcern:{level:'snapshot'},writeConcern:{w:'majority'},readPreference:'primary',maxCommitTimeMS:10000});
  } catch (error) {
    const mongoError = error as {code?: number; hasErrorLabel?: (label:string)=>boolean};
    // A competing request may have committed using the same unique key. An
    // ambiguous commit can also have succeeded before the response was lost.
    // Resolve only the same key; never replay a different order.
    if (idempotencyKey && (mongoError?.code === 11000 || mongoError?.hasErrorLabel?.('UnknownTransactionCommitResult'))) {
      const existing = await Order.findOne({idempotencyKey});
      if (existing) return replay(existing,requestFingerprint);
    }
    // No compensation here: MongoDB owns rollback, including crash recovery.
    if (mongoError?.code === 20 || mongoError?.hasErrorLabel?.('UnknownTransactionCommitResult')) {
      throw new CheckoutTransactionError('Checkout is temporarily unavailable. Please retry the same order.',503);
    }
    throw error;
  } finally {
    await session.endSession();
  }
}
