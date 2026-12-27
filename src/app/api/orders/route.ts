import { NextResponse } from 'next/server';
import mongoose from 'mongoose';
import { createHash } from 'node:crypto';
import { publicProductFilter, isActiveOffer } from '@/lib/productVisibility';
import { CheckoutRequestSchema } from '@/lib/commerce/validation';
import { escapeRegex } from '@/lib/security';
import type { IStockAllocation } from '@/models/Order';
import { selectCheckoutVariant } from '@/lib/commerce/selectCheckoutVariant';
import { reserveStock, rollbackStock } from '@/lib/commerce/stockReservation';
import dbConnect from '../../../lib/mongodb';
import Order from '../../../models/Order';
import Product from '../../../models/Product';
import CampaignOffer from '../../../models/CampaignOffer';
import { fireConversionEvent } from '../../../utils/conversionApi';
import { sendAdminOrderNotification } from '../../../lib/whatsappNotification';
import { checkRateLimit } from '@/lib/rateLimiter';
import { calculateDeliveryFee } from '@/lib/shippingRates';
import { isAdminAuthenticated } from '@/lib/adminAuth';

export async function GET(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }
  try {
    await dbConnect();
    const { searchParams } = new URL(request.url);

    // Safe capped pagination to prevent RAM exhaustion under 50,000+ orders
    const limit = Math.min(100, Math.max(1, parseInt(searchParams.get('limit') || '50')));
    const page = Math.max(1, parseInt(searchParams.get('page') || '1'));
    const status = searchParams.get('status');
    const search = searchParams.get('search');

    const query: any = {};
    if (status && status !== 'All') {
      query.status = status;
    }
    if (search) {
      const cleanSearch = escapeRegex(search.trim().slice(0, 96));
      query.$or = [
        { 'customerDetails.name': { $regex: cleanSearch, $options: 'i' } },
        { 'customerDetails.phone': { $regex: cleanSearch, $options: 'i' } },
        { 'customerDetails.city': { $regex: cleanSearch, $options: 'i' } },
        { trackingNumber: { $regex: cleanSearch, $options: 'i' } },
      ];
    }

    const [total, orders] = await Promise.all([
      Order.countDocuments(query),
      Order.find(query)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
    ]);

    return NextResponse.json({
      success: true,
      count: orders.length,
      pagination: {
        total,
        page,
        limit,
        pages: Math.ceil(total / limit),
      },
      data: orders,
    });
  } catch (error: any) {
    console.error('Error fetching orders API:', error);
    return NextResponse.json({ success: false, error: 'Order request failed' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    // 0. Anti-DDoS & Bot Flood Protection (Max 10 orders per minute per IP)
    const rateCheck = checkRateLimit(request, {
      limit: 10,
      windowMs: 60 * 1000,
      keyPrefix: 'orders_post',
    });

    if (!rateCheck.success) {
      return NextResponse.json(
        {
          success: false,
          error: `Too many checkout requests. Please wait ${rateCheck.reset} seconds before trying again.`,
        },
        {
          status: 429,
          headers: {
            'Retry-After': String(rateCheck.reset),
          },
        }
      );
    }

    if (Number(request.headers.get('content-length') || 0) > 65536) return NextResponse.json({success:false,error:'Order too large.'},{status:413});
    const text = await request.text();
    if (text.length > 65536) return NextResponse.json({success:false,error:'Order too large.'},{status:413});
    let body: unknown;
    try { body = JSON.parse(text); } catch { return NextResponse.json({success:false,error:'Invalid order.'},{status:400}); }
    const parsed = CheckoutRequestSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({success:false,error:parsed.error.issues[0]?.message || 'Invalid order.'},{status:400});
    const {customerDetails,items,paymentMethod:rawPaymentMethod,utmSource,utmMedium,utmCampaign,idempotencyKey} = parsed.data;
    const requestFingerprint = createHash('sha256').update(JSON.stringify({customerDetails,items,rawPaymentMethod})).digest('hex');
    await dbConnect();
    if (idempotencyKey) {
      const existing = await Order.findOne({idempotencyKey});
      if (existing) {
        if (existing.requestFingerprint !== requestFingerprint) return NextResponse.json({success:false,error:'Order changed. Please start a new checkout attempt.'},{status:409});
        return NextResponse.json({success:true,orderId:existing._id.toString(),data:orderConfirmation(existing)});
      }
    }

    // 3. Resolve product info & calculate totals
    const resolvedItems = [];
    let calculatedTotal = 0;
    const stockDecrementsToRollback: IStockAllocation[] = [];
    try {
    for (const cartItem of items) {
      // Check if item is a promotional Campaign Offer / Bundle
      const isBundle =
        typeof cartItem.productId === 'string' &&
        (cartItem.productId.startsWith('bundle_') || cartItem.productId.startsWith('offer_'));

      if (isBundle) {
        const rawOfferId = cartItem.productId.replace(/^(bundle_|offer_)/, '');
        let offer = null;
        if (mongoose.Types.ObjectId.isValid(rawOfferId)) {
          offer = await CampaignOffer.findById(rawOfferId);
        }

        if (!offer || !isActiveOffer(offer)) return NextResponse.json({success:false,error:'This offer is no longer available.'},{status:400});
        if (offer) {
          const dealPrice =
            offer.offerType === 'combo_bundle' && offer.bundlePrice > 0
              ? offer.bundlePrice
              : offer.products.reduce((a: number, b: any) => a + (b.offerPrice || 0), 0);
          if (!Number.isFinite(dealPrice) || dealPrice <= 0 || !offer.products?.length) return NextResponse.json({success:false,error:'Offer configuration is invalid.'},{status:400});
          for (const component of offer.products) {
            if (!mongoose.Types.ObjectId.isValid(component.productId)) return NextResponse.json({success:false,error:'Offer component unavailable.'},{status:400});
            const componentProduct = await Product.findOne({_id:component.productId,...publicProductFilter});
            if (!componentProduct) return NextResponse.json({success:false,error:'Offer component unavailable.'},{status:400});
            const chosen = selectCheckoutVariant(componentProduct,component.variantId,component.variantName);
            if (componentProduct.variants?.length && !chosen) return NextResponse.json({success:false,error:'Offer variant unavailable. Please contact support.'},{status:400});
            const perBundle = component.quantity ?? 1;
            const units = perBundle * cartItem.quantity;
            if (!Number.isSafeInteger(units) || units < 1 || units > 10000) return NextResponse.json({success:false,error:'Invalid bundle quantity.'},{status:400});
            if (!(await reserveStock(componentProduct,chosen,units,stockDecrementsToRollback,'bundle',offer._id.toString()))) return NextResponse.json({success:false,error:'A bundle component is out of stock.'},{status:409});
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
        dbProduct = await Product.findOne({_id:cartItem.productId,...publicProductFilter});
      }
      if (!dbProduct) {
        dbProduct = await Product.findOne({ slug: cartItem.productId, ...publicProductFilter });
      }

      if (!dbProduct) {
        return NextResponse.json(
          { success: false, error: `Product with ID or Slug "${cartItem.productId}" not found.` },
          { status: 404 }
        );
      }

      const matchedVariant = selectCheckoutVariant(dbProduct,cartItem.variantId,cartItem.variantName);
      if (dbProduct.variants?.length && !matchedVariant) return NextResponse.json({success:false,error:'Please select an available product option.'},{status:400});
      const resolvedPrice = matchedVariant?.price ?? dbProduct.price;
      const resolvedImage = matchedVariant?.image || dbProduct.image;
      if (!Number.isFinite(resolvedPrice) || resolvedPrice < 0) return NextResponse.json({success:false,error:'Product price unavailable.'},{status:400});
      if (!(await reserveStock(dbProduct,matchedVariant,cartItem.quantity,stockDecrementsToRollback,'direct'))) return NextResponse.json({success:false,error:'Insufficient stock. Please adjust your cart.'},{status:409});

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

    // Save order in MongoDB
    const order = new Order({
      customerDetails,
      idempotencyKey,
      requestFingerprint,
      stockAllocations: stockDecrementsToRollback.map(a=>({...a})),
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
      utmSource: utmSource || undefined,
      utmMedium: utmMedium || undefined,
      utmCampaign: utmCampaign || undefined,
    });

    let savedOrder;
    try { savedOrder = await order.save(); } catch (err) {
      if (idempotencyKey && (err as {code?:number})?.code === 11000) {
        const existing = await Order.findOne({idempotencyKey});
        if (existing && existing.requestFingerprint === requestFingerprint) return NextResponse.json({success:true,orderId:existing._id.toString(),data:orderConfirmation(existing)});
      }
      throw err;
    }
    stockDecrementsToRollback.length = 0;

    // 6. Asynchronous WhatsApp Admin Order Notification
    void sendAdminOrderNotification(savedOrder).catch((waErr) => {
      console.error('[WhatsAppOrderAlert] Non-blocking admin notification failed:', waErr);
    });

    // 7. Asynchronous Conversion Tracking (Meta CAPI + TikTok)
    void fireConversionEvent({
      orderId: savedOrder._id.toString(),
      value: finalTotalAmount,
      email: customerDetails.email,
      phone: customerDetails.phone,
      clientIp:
        request.headers.get('x-forwarded-for')?.split(',')[0].trim() ||
        request.headers.get('x-real-ip') ||
        '',
      userAgent: request.headers.get('user-agent') || '',
      contentIds: resolvedItems.map((i) => i.productId),
      contentNames: resolvedItems.map((i) => i.name),
      utmSource: utmSource,
    }).catch((capiErr) => {
      console.error('[CAPI] Non-blocking conversion event failed:', capiErr);
    });

    return NextResponse.json({
      success: true,
      message: 'Order created successfully!',
      orderId: savedOrder._id.toString(),
      data: orderConfirmation(savedOrder),
    });
    } finally {
      if (stockDecrementsToRollback.length) await rollbackStock(stockDecrementsToRollback);
    }
  } catch (error: any) {
    console.error('Error creating order:', error);
    return NextResponse.json({ success: false, error: 'Order request failed' }, { status: 500 });
  }
}

// Deliberately keep only the fields used by the confirmation receipt.
function orderConfirmation(order: any) {
  return {_id:String(order._id),customerDetails:order.customerDetails,items:order.items,status:order.status,
    shippingFee:order.shippingFee,onlineDiscount:order.onlineDiscount,totalAmount:order.totalAmount,
    paymentMethod:order.paymentMethod,createdAt:order.createdAt};
}
