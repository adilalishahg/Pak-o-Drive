import { NextResponse } from 'next/server';
import { CheckoutRequestSchema } from '@/lib/commerce/validation';
import { escapeRegex } from '@/lib/security';
import {CheckoutTransactionError,placeTransactionalOrder} from '@/lib/commerce/transactionalCheckout';
import dbConnect from '../../../lib/mongodb';
import Order from '../../../models/Order';
import { fireConversionEvent } from '../../../utils/conversionApi';
import { checkRateLimit } from '@/lib/rateLimiter';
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
    await dbConnect();
    const {order:savedOrder,replayed} = await placeTransactionalOrder(parsed.data);
    if (replayed) return NextResponse.json({success:true,orderId:savedOrder._id.toString(),data:orderConfirmation(savedOrder)});

    // 7. Asynchronous Conversion Tracking (Meta CAPI + TikTok)
    void fireConversionEvent({
      orderId: savedOrder._id.toString(),
      value: savedOrder.totalAmount,
      email: savedOrder.customerDetails.email,
      phone: savedOrder.customerDetails.phone,
      clientIp:
        request.headers.get('x-forwarded-for')?.split(',')[0].trim() ||
        request.headers.get('x-real-ip') ||
        '',
      userAgent: request.headers.get('user-agent') || '',
      contentIds: savedOrder.items.map((i) => String(i.productId)),
      contentNames: savedOrder.items.map((i) => i.name),
      utmSource: parsed.data.utmSource,
    }).catch((capiErr) => {
      console.error('[CAPI] Non-blocking conversion event failed:', capiErr);
    });

    return NextResponse.json({
      success: true,
      message: 'Order created successfully!',
      orderId: savedOrder._id.toString(),
      data: orderConfirmation(savedOrder),
    });
  } catch (error: unknown) {
    if (error instanceof CheckoutTransactionError) return NextResponse.json({success:false,error:error.message},{status:error.status});
    console.error('Error creating transactional order:', error);
    return NextResponse.json({ success: false, error: 'Order request failed' }, { status: 500 });
  }
}

// Deliberately keep only the fields used by the confirmation receipt.
function orderConfirmation(order: any) {
  return {_id:String(order._id),customerDetails:order.customerDetails,items:order.items,status:order.status,
    shippingFee:order.shippingFee,onlineDiscount:order.onlineDiscount,totalAmount:order.totalAmount,
    paymentMethod:order.paymentMethod,createdAt:order.createdAt};
}
