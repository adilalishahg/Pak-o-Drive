import mongoose from 'mongoose';
import { NextResponse } from 'next/server';
import dbConnect from '@/lib/mongodb';
import Order from '@/models/Order';
import ReturnRequest from '@/models/ReturnRequest';
import { isAdminAuthenticated } from '@/lib/adminAuth';
import { recordDamagedReturnWriteoff, restoreOrderStockOnce } from '@/lib/commerce/inventoryService';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }
  const { id } = await params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return NextResponse.json({ success: false, error: 'Invalid order ID.' }, { status: 400 });
  }
  await dbConnect();
  const requests = await ReturnRequest.find({ orderId: id }).sort({ createdAt: -1 }).lean();
  return NextResponse.json({ success: true, data: requests });
}

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }
  try {
    const { id } = await params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json({ success: false, error: 'Invalid order ID.' }, { status: 400 });
    }
    await dbConnect();
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ success: false, error: 'Invalid request body.' }, { status: 400 });
    }

    const { returnRequestId, inspectionStatus, status, adminNote } = body as Record<string, unknown>;
    if (typeof returnRequestId !== 'string' || !mongoose.Types.ObjectId.isValid(returnRequestId)) {
      return NextResponse.json({ success: false, error: 'Valid returnRequestId is required.' }, { status: 400 });
    }

    const retReq = await ReturnRequest.findOne({ _id: returnRequestId, orderId: id });
    if (!retReq) {
      return NextResponse.json({ success: false, error: 'Return request not found.' }, { status: 404 });
    }

    if (typeof inspectionStatus === 'string' && ['pending', 'sellable', 'damaged', 'defective', 'unsellable'].includes(inspectionStatus)) {
      retReq.inspectionStatus = inspectionStatus as typeof retReq.inspectionStatus;
    }
    if (typeof status === 'string' && ['requested', 'approved', 'rejected', 'inspecting', 'refunded', 'replaced', 'closed'].includes(status)) {
      retReq.status = status as typeof retReq.status;
    }
    if (typeof adminNote === 'string') {
      retReq.adminNote = adminNote.trim().slice(0, 1000);
    }
    retReq.handledBy = 'admin';

    // CRITICAL BUSINESS RULE (Decision 3):
    // NEVER automatically restock damaged, defective, or unsellable returned products!
    if (retReq.inspectionStatus === 'sellable' && !retReq.stockRestored) {
      const restock = await restoreOrderStockOnce({
        orderId: id,
        movementType: 'return_restock',
        reason: `Sellable return restocked (${retReq._id.toString().slice(-8)})`,
        actor: 'admin',
      });
      retReq.stockRestored = restock.restored;
      retReq.inventoryDisposition = restock.restored ? 'restocked' : retReq.inventoryDisposition;
    } else if (
      ['damaged', 'defective', 'unsellable'].includes(retReq.inspectionStatus) &&
      retReq.inventoryDisposition !== 'written_off'
    ) {
      for (const item of retReq.items || []) {
        if (!mongoose.Types.ObjectId.isValid(item.productId)) continue;
        await recordDamagedReturnWriteoff({
          orderId: id,
          productId: item.productId,
          variantId: item.variantId,
          quantity: item.quantity,
          reason: `Return marked ${retReq.inspectionStatus} — NOT restocked to sellable inventory`,
          actor: 'admin',
          idempotencyKey: `writeoff:${retReq._id.toString()}:${item.productId}:${item.variantId || ''}`,
        });
      }
      retReq.inventoryDisposition = 'written_off';
      retReq.stockRestored = false;
    }

    await retReq.save();

    if (retReq.status === 'refunded') {
      await Order.findByIdAndUpdate(id, {
        $set: { status: 'Refunded', paymentStatus: 'refunded' },
      });
    }

    return NextResponse.json({ success: true, data: retReq });
  } catch (error) {
    console.error('Error updating return request:', error);
    return NextResponse.json({ success: false, error: 'Failed to update return request.' }, { status: 500 });
  }
}
