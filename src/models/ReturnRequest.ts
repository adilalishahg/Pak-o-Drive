import mongoose, { Schema, Document } from 'mongoose';

export type ReturnReason = 'damaged' | 'wrong_item' | 'defective' | 'other';
export type ReturnType = 'return' | 'replacement';
export type ReturnRequestStatus =
  | 'requested'
  | 'approved'
  | 'rejected'
  | 'inspecting'
  | 'refunded'
  | 'replaced'
  | 'closed';
export type InspectionStatus = 'pending' | 'sellable' | 'damaged' | 'defective' | 'unsellable';
export type InventoryDisposition = 'none' | 'restocked' | 'written_off' | 'quarantined';

export interface IReturnRequestDocument extends Document {
  orderId: mongoose.Types.ObjectId;
  orderCode: string;
  requestType: ReturnType;
  reason: ReturnReason;
  description: string;
  evidenceUrls: string[];
  items: Array<{
    productId: string;
    variantId?: string;
    name: string;
    quantity: number;
  }>;
  status: ReturnRequestStatus;
  inspectionStatus: InspectionStatus;
  inventoryDisposition: InventoryDisposition;
  stockRestored: boolean;
  adminNote: string;
  handledBy?: string;
  createdAt: Date;
  updatedAt: Date;
}

const ReturnRequestSchema = new Schema<IReturnRequestDocument>(
  {
    orderId: { type: Schema.Types.ObjectId, ref: 'Order', required: true, index: true },
    orderCode: { type: String, required: true, index: true },
    requestType: { type: String, enum: ['return', 'replacement'], required: true, default: 'return' },
    reason: { type: String, enum: ['damaged', 'wrong_item', 'defective', 'other'], required: true },
    description: { type: String, default: '', maxlength: 2000 },
    evidenceUrls: { type: [String], default: [] },
    items: [
      {
        productId: { type: String, required: true },
        variantId: { type: String, default: undefined },
        name: { type: String, required: true },
        quantity: { type: Number, required: true, min: 1 },
      },
    ],
    status: {
      type: String,
      enum: ['requested', 'approved', 'rejected', 'inspecting', 'refunded', 'replaced', 'closed'],
      default: 'requested',
      index: true,
    },
    inspectionStatus: {
      type: String,
      enum: ['pending', 'sellable', 'damaged', 'defective', 'unsellable'],
      default: 'pending',
    },
    inventoryDisposition: {
      type: String,
      enum: ['none', 'restocked', 'written_off', 'quarantined'],
      default: 'none',
    },
    stockRestored: { type: Boolean, default: false },
    adminNote: { type: String, default: '', maxlength: 1000 },
    handledBy: { type: String, default: undefined },
  },
  { timestamps: true }
);

export default mongoose.models.ReturnRequest ||
  mongoose.model<IReturnRequestDocument>('ReturnRequest', ReturnRequestSchema);
