import mongoose from 'mongoose';
import Order from '@/models/Order';
import Product from '@/models/Product';
import InventoryMovement from '@/models/InventoryMovement';
import { CommerceError, combineStockRequirements } from './inventoryService';

export const PRE_DISPATCH = ['Pending', 'Confirmed', 'Processing', 'Packed'] as const;
const dispatchStatuses = ['On the Way', 'Shipped'];
const allowed: Record<string, string[]> = {
  Pending: ['Confirmed', 'Processing', 'Cancelled'],
  Confirmed: ['Processing', 'Packed', 'Cancelled'],
  Processing: ['Packed', 'On the Way', 'Shipped', 'Cancelled'],
  Packed: ['On the Way', 'Shipped', 'Cancelled'],
  'On the Way': ['Shipped', 'Delivered'],
  Shipped: ['Delivered'],
};

export function requireDispatchReady(order: { paymentMethod?: string; paymentStatus?: string; trackingVerified?: boolean; trackingNumber?: string }) {
  if (order.paymentMethod !== 'COD' && order.paymentStatus !== 'paid') {
    throw new CommerceError('Verify online payment before dispatch.', 409);
  }
  if (!order.trackingVerified || !order.trackingNumber) {
    throw new CommerceError('Record a real courier tracking number before dispatch.', 409);
  }
}

export function validateStatusChange(order: any, status: string) {
  if (status === order.status) return;
  if (!allowed[order.status]?.includes(status)) throw new CommerceError('Invalid order status transition. Use returns workflow for dispatched or delivered orders.', 409);
  if (dispatchStatuses.includes(status)) requireDispatchReady(order);
  if (status === 'Cancelled' && order.paymentStatus === 'paid') throw new CommerceError('Payment is already verified; reconcile/refund payment before cancellation.', 409);
}

export const expenseKeys = ['supplier','shipping','packing','fees','refunds'] as const;
export type Expenses = Record<typeof expenseKeys[number], number>;
export function parseExpenses(value: unknown): Expenses {
  const obj = value as Record<string, unknown>;
  if (!obj || typeof obj !== 'object' || !expenseKeys.every(k => typeof obj[k] === 'number' && Number.isFinite(obj[k]) && Number(obj[k]) >= 0 && Number(obj[k]) <= 1e8)) {
    throw new CommerceError('Enter all five actual expense amounts (zero only if no expense).', 400);
  }
  return Object.fromEntries(expenseKeys.map(k => [k, Math.round(Number(obj[k])*100)/100])) as Expenses;
}

export function calculateOrderMargin(order: {status: string; paymentStatus?: string; totalAmount: number; expenses?: Expenses}): number | null {
  if (order.status !== 'Delivered' || order.paymentStatus !== 'paid' || !order.expenses) return null;
  try {
    const x = parseExpenses(order.expenses);
    return Math.round((order.totalAmount - expenseKeys.reduce((sum,k)=>sum+x[k],0))*100)/100;
  } catch { return null; }
}

export async function updateOrderStatus(id: string, status: string, note = '', actor = 'admin') {
  if (!mongoose.Types.ObjectId.isValid(id)) throw new CommerceError('Invalid order ID.', 400);
  // Only cancellation uses transactions: stock and status must commit together.
  if (status === 'Cancelled') {
    const session = await mongoose.startSession();
    try {
      return await session.withTransaction(async () => {
        const order = await Order.findById(id).session(session);
        if (!order) throw new CommerceError('Order not found.', 404);
        if (order.status === 'Cancelled') return order; // idempotent; no extra increments
        validateStatusChange(order,status);
        if (order.stockRestored) throw new CommerceError('Stock was already restored; review the order manually.',409);
        const allocations = order.stockAllocations || [];
        if (!order.stockReservationRecorded && !allocations.length) throw new CommerceError('Legacy order lacks an allocation record. Review stock manually before cancelling.',409);
        const groups = combineStockRequirements(allocations.map((a: any)=>({...(a.toObject?.() || a), productId:a.productId, variantId:a.variantId, quantity:a.quantity, sourceType:a.sourceType, productName:a.productId})));
        for (const a of groups) {
          if (!mongoose.Types.ObjectId.isValid(a.productId) || (a.variantId && !mongoose.Types.ObjectId.isValid(a.variantId))) throw new CommerceError('Invalid stock allocation; manual review required.',409);
          const query = a.variantId
            ? {_id:a.productId, variants:{$elemMatch:{_id:a.variantId, stock:{$gte:0}}}}
            : {_id:a.productId,stock:{$gte:0}};
          const increment = a.variantId ? {'variants.$.stock':a.totalQuantity} : {stock:a.totalQuantity};
          const update = await Product.updateOne(query,{$inc:increment},{session});
          if (update.matchedCount !== 1) throw new CommerceError('Allocated product or variant is missing/changed. Manual review required.',409);
          await InventoryMovement.create([{productId:a.productId,variantId:a.variantId,orderId:id,movementType:'cancel_restock',quantity:a.totalQuantity,reason:'Order cancelled before dispatch',actor,idempotencyKey:`restore:${id}:${a.productId}:${a.variantId || ''}`}],{session});
        }
        order.status = 'Cancelled';
        order.stockRestored = true;
        order.restoredAt = new Date();
        order.statusHistory.push({status,changedAt:new Date(),note:note || 'Cancelled and allocated stock restored',actor});
        await order.save({session});
        return order;
      });
    } finally { await session.endSession(); }
  }
  const order = await Order.findById(id);
  if (!order) throw new CommerceError('Order not found.',404);
  if (order.status === status) return order;
  validateStatusChange(order,status);
  const updated = await Order.findOneAndUpdate(
    {_id:id,status:order.status},
    {$set:{status},$push:{statusHistory:{status,changedAt:new Date(),note,actor}}},
    {new:true,runValidators:true}
  );
  if (!updated) throw new CommerceError('Order changed. Refresh and retry.',409);
  return updated;
}

export async function recordPayment(id: string, reference: unknown) {
  if (typeof reference !== 'string' || reference.trim().length < 4 || reference.length > 200) throw new CommerceError('Enter verified transaction or COD remittance reference.',400);
  const order = await Order.findById(id);
  if (!order) throw new CommerceError('Order not found.',404);
  if (['Cancelled','Refunded','Returned'].includes(order.status) || order.paymentStatus === 'refunded') throw new CommerceError('This order cannot be marked paid.',409);
  if (order.paymentStatus === 'paid') {
    if (order.paymentReference === reference.trim()) return order;
    throw new CommerceError('Payment already verified. Do not overwrite proof.',409);
  }
  if (order.paymentMethod === 'COD' && order.status !== 'Delivered') throw new CommerceError('Verify COD after delivery and actual remittance.',409);
  if (await Order.exists({_id:{$ne:id},paymentMethod:order.paymentMethod,paymentReference:reference.trim()})) throw new CommerceError('This payment reference is already assigned to another order.',409);
  const result = await Order.findOneAndUpdate({_id:id,status:order.status,paymentStatus:{$nin:['paid','refunded']}},{$set:{paymentStatus:'paid',paymentReference:reference.trim(),paymentVerifiedAt:new Date()},$push:{statusHistory:{status:order.status,changedAt:new Date(),note:'Payment manually verified',actor:'admin'}}},{new:true,runValidators:true});
  if (!result) throw new CommerceError('Order changed. Refresh and retry.',409);
  return result;
}


export async function recordPredispatchRefund(id: string, reference: unknown) {
  if (typeof reference !== 'string' || reference.trim().length<4 || reference.length>200) throw new CommerceError('Enter actual full refund transaction reference.',400);
  const updated=await Order.findOneAndUpdate({_id:id,status:{$in:PRE_DISPATCH},paymentStatus:'paid'},{$set:{paymentStatus:'refunded',refundReference:reference.trim(),refundVerifiedAt:new Date()},$push:{statusHistory:{status:'Payment refunded',changedAt:new Date(),note:'Full refund manually confirmed',actor:'admin'}}},{new:true,runValidators:true});
  if (!updated) throw new CommerceError('Order must be paid and not dispatched. Use returns workflow after dispatch.',409);
  return updated;
}
