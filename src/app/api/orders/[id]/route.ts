import { NextResponse } from 'next/server';
import dbConnect from '../../../../lib/mongodb';
import Order from '../../../../models/Order';
import { isAdminAuthenticated } from '@/lib/adminAuth';
import { updateOrderStatus, recordPayment, recordPredispatchRefund, parseExpenses } from '@/lib/commerce/adminOrderService';
import { CommerceError } from '@/lib/commerce/inventoryService';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }
  try {
    await dbConnect();
    const { id } = await params;

    const order = await Order.findById(id);

    if (!order) {
      return NextResponse.json(
        { success: false, error: 'Order not found.' },
        { status: 404 }
      );
    }

    return NextResponse.json({ success: true, data: order });
  } catch (error: any) {
    console.error('Error fetching order by ID:', error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }
  try {
    await dbConnect();
    const { id } = await params;
    const body = await request.json();
    let order;
    if (body?.action === 'verify_payment') {
      order = await recordPayment(id, body.reference);
    } else if (body?.action === 'verify_refund') {
      order = await recordPredispatchRefund(id,body.reference);
    } else if (body?.action === 'save_expenses') {
      const expenses = parseExpenses(body.expenses);
      order = await Order.findByIdAndUpdate(id, {$set:{expenses}}, {new:true,runValidators:true});
      if (!order) throw new CommerceError('Order not found.',404);
    } else {
      if (typeof body?.status !== 'string') throw new CommerceError('Invalid status.',400);
      order = await updateOrderStatus(id, body.status, typeof body.note === 'string' ? body.note.slice(0,500) : '');
    }
    return NextResponse.json({success:true,data:order});
  } catch (error) {
    if (error instanceof CommerceError) return NextResponse.json({success:false,error:error.message},{status:error.statusCode});
    console.error('Error updating order:',error);
    return NextResponse.json({success:false,error:'Order update failed.'},{status:500});
  }
}

export async function DELETE() {
  if (!(await isAdminAuthenticated())) return NextResponse.json({success:false,error:'Unauthorized'},{status:401});
  return NextResponse.json({success:false,error:'Order records are retained for stock and payment reconciliation. Cancel eligible unshipped orders instead.'},{status:409});
}
