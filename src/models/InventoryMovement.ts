import mongoose, { Schema, Document } from 'mongoose';

export type InventoryMovementType =
  | 'order_deduct'
  | 'bundle_deduct'
  | 'cancel_restock'
  | 'return_restock'
  | 'damaged_writeoff'
  | 'manual_adjust'
  | 'rollback';

export interface IInventoryMovementDocument extends Document {
  productId: mongoose.Types.ObjectId;
  variantId?: string;
  orderId?: mongoose.Types.ObjectId;
  offerId?: string;
  movementType: InventoryMovementType;
  quantity: number; // Negative for deductions, positive for restocks
  previousStock?: number;
  resultingStock?: number;
  reason: string;
  actor: string;
  idempotencyKey?: string;
  createdAt: Date;
}

const InventoryMovementSchema = new Schema<IInventoryMovementDocument>(
  {
    productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true, index: true },
    variantId: { type: String, default: undefined },
    orderId: { type: Schema.Types.ObjectId, ref: 'Order', default: undefined, index: true },
    offerId: { type: String, default: undefined },
    movementType: {
      type: String,
      enum: [
        'order_deduct',
        'bundle_deduct',
        'cancel_restock',
        'return_restock',
        'damaged_writeoff',
        'manual_adjust',
        'rollback',
      ],
      required: true,
      index: true,
    },
    quantity: { type: Number, required: true },
    previousStock: { type: Number },
    resultingStock: { type: Number },
    reason: { type: String, required: true, maxlength: 500 },
    actor: { type: String, required: true, default: 'system' },
    idempotencyKey: { type: String, default: undefined },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
  }
);

InventoryMovementSchema.index({ productId: 1, createdAt: -1 });
InventoryMovementSchema.index({ idempotencyKey: 1 }, { unique: true, sparse: true });

export default mongoose.models.InventoryMovement ||
  mongoose.model<IInventoryMovementDocument>('InventoryMovement', InventoryMovementSchema);
