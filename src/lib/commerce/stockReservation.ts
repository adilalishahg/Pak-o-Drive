import type { ClientSession } from 'mongoose';
import Product from '@/models/Product';
import type { IStockAllocation } from '@/models/Order';
import { publicProductFilter } from '@/lib/productVisibility';

export async function reserveStock(product:any, variant:any, quantity:number, allocations:IStockAllocation[], sourceType:'direct'|'bundle',offerId?:string,store: Pick<typeof Product, "findOneAndUpdate">=Product,session?:ClientSession) {
  if (!Number.isSafeInteger(quantity) || quantity < 1 || (variant && !variant._id)) return false;
  const stock = variant ? variant.stock : product.stock;
  if (!Number.isSafeInteger(stock)) return false;
  if (stock < 0) return true;
  if (stock < quantity) return false;
  const productId = String(product._id);
  const variantId = variant?._id ? String(variant._id) : undefined;
  const predicate = variantId
    ? {_id:productId,...publicProductFilter,variants:{$elemMatch:{_id:variantId,stock:{$gte:quantity}}}}
    : {_id:productId,...publicProductFilter,stock:{$gte:quantity}};
  const update = variantId ? {$inc:{'variants.$.stock':-quantity}} : {$inc:{stock:-quantity}};
  const updated = await store.findOneAndUpdate(predicate,update,{new:false,...(session ? {session} : {})});
  if (!updated) return false;
  allocations.push({productId,variantId,quantity,sourceType,offerId});
  return true;
}

/**
 * Helper to roll back stock in case a later item fails in a multi-item checkout
 */
export async function rollbackStock(decrements: { productId: string; variantId?: string; quantity: number }[],store:Pick<typeof Product,"updateOne">=Product) {
  for (const dec of decrements) {
    try {
      if (dec.variantId) {
        await store.updateOne(
          { _id: dec.productId, 'variants._id': dec.variantId },
          { $inc: { 'variants.$.stock': dec.quantity } }
        );
      } else {
        await store.updateOne(
          { _id: dec.productId },
          { $inc: { stock: dec.quantity } }
        );
      }
    } catch (err) {
      console.error('Failed to rollback stock item:', dec, err);
    }
  }
}
