import mongoose from 'mongoose';
import Product from '@/models/Product';
import InventoryMovement, { type InventoryMovementType } from '@/models/InventoryMovement';
import Order, { type IStockAllocation } from '@/models/Order';

export class CommerceError extends Error {
  statusCode: number;
  code: string;
  constructor(message: string, statusCode = 400, code = 'COMMERCE_ERROR') {
    super(message);
    this.name = 'CommerceError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

export interface StockRequirement {
  productId: string;
  productName: string;
  variantId?: string;
  variantName?: string;
  quantity: number;
  sourceType: 'direct' | 'bundle';
  offerId?: string;
}

/**
 * Aggregates duplicate product/variant requirements across normal cart items AND bundles
 * so combined demand cannot bypass stock validation.
 */
export function combineStockRequirements(requirements: StockRequirement[]): Array<{
  key: string;
  productId: string;
  productName: string;
  variantId?: string;
  variantName?: string;
  totalQuantity: number;
  allocations: IStockAllocation[];
}> {
  const map = new Map<
    string,
    {
      key: string;
      productId: string;
      productName: string;
      variantId?: string;
      variantName?: string;
      totalQuantity: number;
      allocations: IStockAllocation[];
    }
  >();

  for (const req of requirements) {
    if (!Number.isSafeInteger(req.quantity) || req.quantity < 1) {
      throw new CommerceError(`Invalid stock quantity for "${req.productName}".`, 400, 'INVALID_QUANTITY');
    }
    const key = `${req.productId}::${req.variantId || ''}`;
    const existing = map.get(key);
    if (existing) {
      existing.totalQuantity += req.quantity;
      existing.allocations.push({
        productId: req.productId,
        variantId: req.variantId,
        quantity: req.quantity,
        sourceType: req.sourceType,
        offerId: req.offerId,
      });
    } else {
      map.set(key, {
        key,
        productId: req.productId,
        productName: req.productName,
        variantId: req.variantId,
        variantName: req.variantName,
        totalQuantity: req.quantity,
        allocations: [
          {
            productId: req.productId,
            variantId: req.variantId,
            quantity: req.quantity,
            sourceType: req.sourceType,
            offerId: req.offerId,
          },
        ],
      });
    }
  }

  return Array.from(map.values());
}

/**
 * Atomically deducts combined stock requirements inside a Mongoose transaction session
 * and records immutable InventoryMovement ledger rows.
 * NEVER allows negative stock (`stock >= totalQuantity` enforced atomically).
 */
export async function deductStockInSession(params: {
  session: mongoose.ClientSession;
  orderId: mongoose.Types.ObjectId;
  requirements: StockRequirement[];
  actor?: string;
  idempotencyPrefix: string;
}): Promise<IStockAllocation[]> {
  const combined = combineStockRequirements(params.requirements);
  const allAllocations: IStockAllocation[] = [];
  const actor = params.actor || 'checkout';

  for (const item of combined) {
    const prodObjectId = new mongoose.Types.ObjectId(item.productId);

    if (item.variantId) {
      const variantObjectId = new mongoose.Types.ObjectId(item.variantId);
      const updated = await Product.findOneAndUpdate(
        {
          _id: prodObjectId,
          variants: {
            $elemMatch: {
              _id: variantObjectId,
              stock: { $gte: item.totalQuantity },
            },
          },
        },
        {
          $inc: { 'variants.$.stock': -item.totalQuantity },
        },
        { new: true, session: params.session }
      ).lean();

      if (!updated) {
        throw new CommerceError(
          `Insufficient stock for "${item.productName}${item.variantName ? ` (${item.variantName})` : ''}".`,
          409,
          'INSUFFICIENT_STOCK'
        );
      }

      const updatedVariant = (updated.variants || []).find(
        (v: { _id?: mongoose.Types.ObjectId | string; stock: number }) =>
          String(v._id) === String(item.variantId)
      );
      const resultingStock = typeof updatedVariant?.stock === 'number' ? updatedVariant.stock : undefined;
      const previousStock = resultingStock !== undefined ? resultingStock + item.totalQuantity : undefined;
      const movementType: InventoryMovementType = item.allocations.some((a) => a.sourceType === 'bundle')
        ? 'bundle_deduct'
        : 'order_deduct';

      await InventoryMovement.create(
        [
          {
            productId: prodObjectId,
            variantId: item.variantId,
            orderId: params.orderId,
            offerId: item.allocations.find((a) => a.offerId)?.offerId,
            movementType,
            quantity: -item.totalQuantity,
            previousStock,
            resultingStock,
            reason: `Order deduction (${movementType}) for order ${params.orderId.toString().slice(-8)}`,
            actor,
            idempotencyKey: `${params.idempotencyPrefix}:deduct:${item.productId}:${item.variantId}`,
          },
        ],
        { session: params.session }
      );
    } else {
      const updated = await Product.findOneAndUpdate(
        {
          _id: prodObjectId,
          stock: { $gte: item.totalQuantity },
        },
        {
          $inc: { stock: -item.totalQuantity },
        },
        { new: true, session: params.session }
      ).lean();

      if (!updated) {
        throw new CommerceError(
          `Insufficient stock for "${item.productName}".`,
          409,
          'INSUFFICIENT_STOCK'
        );
      }

      const resultingStock = typeof updated.stock === 'number' ? updated.stock : undefined;
      const previousStock = resultingStock !== undefined ? resultingStock + item.totalQuantity : undefined;
      const movementType: InventoryMovementType = item.allocations.some((a) => a.sourceType === 'bundle')
        ? 'bundle_deduct'
        : 'order_deduct';

      await InventoryMovement.create(
        [
          {
            productId: prodObjectId,
            orderId: params.orderId,
            offerId: item.allocations.find((a) => a.offerId)?.offerId,
            movementType,
            quantity: -item.totalQuantity,
            previousStock,
            resultingStock,
            reason: `Order deduction (${movementType}) for order ${params.orderId.toString().slice(-8)}`,
            actor,
            idempotencyKey: `${params.idempotencyPrefix}:deduct:${item.productId}`,
          },
        ],
        { session: params.session }
      );
    }

    allAllocations.push(...item.allocations);
  }

  return allAllocations;
}

/**
 * Restores an order's allocated stock (direct + bundle components) EXACTLY ONCE inside a transaction.
 * Guarded by Order.stockRestored flag AND unique InventoryMovement idempotencyKey.
 */
export async function restoreOrderStockOnce(params: {
  orderId: string;
  movementType: 'cancel_restock' | 'return_restock';
  reason: string;
  actor: string;
}): Promise<{ restored: boolean; allocationsCount: number }> {
  const session = await mongoose.startSession();
  try {
    let result = { restored: false, allocationsCount: 0 };

    await session.withTransaction(async () => {
      const order = await Order.findOneAndUpdate(
        {
          _id: new mongoose.Types.ObjectId(params.orderId),
          stockRestored: { $ne: true },
        },
        {
          $set: {
            stockRestored: true,
            restoredAt: new Date(),
          },
        },
        { new: true, session }
      );

      if (!order) {
        result = { restored: false, allocationsCount: 0 };
        return;
      }

      const allocations: IStockAllocation[] =
        Array.isArray(order.stockAllocations) && order.stockAllocations.length > 0
          ? order.stockAllocations
          : (order.items || [])
              .filter((i: { productId?: string }) => i.productId && mongoose.Types.ObjectId.isValid(i.productId))
              .map((i: { productId: string; variantId?: string; quantity: number }) => ({
                productId: i.productId,
                variantId: i.variantId,
                quantity: i.quantity,
                sourceType: 'direct' as const,
              }));

      // Aggregate by productId + variantId
      const grouped = new Map<string, { productId: string; variantId?: string; quantity: number; offerId?: string }>();
      for (const a of allocations) {
        if (!mongoose.Types.ObjectId.isValid(a.productId) || !Number.isSafeInteger(a.quantity) || a.quantity <= 0) {
          continue;
        }
        const key = `${a.productId}::${a.variantId || ''}`;
        const prev = grouped.get(key);
        if (prev) {
          prev.quantity += a.quantity;
        } else {
          grouped.set(key, {
            productId: a.productId,
            variantId: a.variantId,
            quantity: a.quantity,
            offerId: a.offerId,
          });
        }
      }

      for (const entry of grouped.values()) {
        const prodObjectId = new mongoose.Types.ObjectId(entry.productId);
        let resultingStock: number | undefined;

        if (entry.variantId && mongoose.Types.ObjectId.isValid(entry.variantId)) {
          const updated = await Product.findOneAndUpdate(
            { _id: prodObjectId, 'variants._id': new mongoose.Types.ObjectId(entry.variantId) },
            { $inc: { 'variants.$.stock': entry.quantity } },
            { new: true, session }
          ).lean();
          const v = (updated?.variants || []).find(
            (item: { _id?: mongoose.Types.ObjectId | string; stock: number }) =>
              String(item._id) === String(entry.variantId)
          );
          resultingStock = typeof v?.stock === 'number' ? v.stock : undefined;
        } else {
          const updated = await Product.findOneAndUpdate(
            { _id: prodObjectId },
            { $inc: { stock: entry.quantity } },
            { new: true, session }
          ).lean();
          resultingStock = typeof updated?.stock === 'number' ? updated.stock : undefined;
        }

        const previousStock = resultingStock !== undefined ? resultingStock - entry.quantity : undefined;
        await InventoryMovement.create(
          [
            {
              productId: prodObjectId,
              variantId: entry.variantId,
              orderId: order._id,
              offerId: entry.offerId,
              movementType: params.movementType,
              quantity: entry.quantity,
              previousStock,
              resultingStock,
              reason: params.reason,
              actor: params.actor,
              idempotencyKey: `restore:${order._id.toString()}:${entry.productId}:${entry.variantId || ''}`,
            },
          ],
          { session }
        );
      }

      result = { restored: true, allocationsCount: grouped.size };
    });

    return result;
  } finally {
    await session.endSession();
  }
}

/**
 * Records a damaged/defective/unsellable returned item write-off WITHOUT adding it back to sellable stock.
 */
export async function recordDamagedReturnWriteoff(params: {
  orderId: string;
  productId: string;
  variantId?: string;
  quantity: number;
  reason: string;
  actor: string;
  idempotencyKey: string;
}): Promise<void> {
  if (!mongoose.Types.ObjectId.isValid(params.productId) || !mongoose.Types.ObjectId.isValid(params.orderId)) {
    throw new CommerceError('Invalid product or order ID for damaged write-off.', 400);
  }
  await InventoryMovement.create({
    productId: new mongoose.Types.ObjectId(params.productId),
    variantId: params.variantId,
    orderId: new mongoose.Types.ObjectId(params.orderId),
    movementType: 'damaged_writeoff',
    quantity: 0, // Sellable stock unchanged
    reason: params.reason,
    actor: params.actor,
    idempotencyKey: params.idempotencyKey,
  });
}
