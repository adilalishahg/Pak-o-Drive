import mongoose, { Schema, Document } from 'mongoose';

export interface IReviewInviteDocument extends Document {
  tokenHash: string; // SHA-256 hash of single-use invite token
  orderId: mongoose.Types.ObjectId;
  productId: mongoose.Types.ObjectId;
  customerPhoneNormalized?: string;
  expiresAt: Date;
  usedAt?: Date | null;
  createdAt: Date;
}

const ReviewInviteSchema = new Schema<IReviewInviteDocument>(
  {
    tokenHash: { type: String, required: true, unique: true },
    orderId: { type: Schema.Types.ObjectId, ref: 'Order', required: true, index: true },
    productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true, index: true },
    customerPhoneNormalized: { type: String, default: undefined },
    expiresAt: { type: Date, required: true, index: true },
    usedAt: { type: Date, default: null },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

export default mongoose.models.ReviewInvite ||
  mongoose.model<IReviewInviteDocument>('ReviewInvite', ReviewInviteSchema);
