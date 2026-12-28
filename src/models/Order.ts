import mongoose, { Schema, Document } from 'mongoose';
import { IOrder } from '../types';

export type ExtendedOrderStatus =
  | 'Pending'
  | 'Confirmed'
  | 'Processing'
  | 'Packed'
  | 'On the Way'
  | 'Shipped'
  | 'Delivered'
  | 'Cancelled'
  | 'Return Requested'
  | 'Return Approved'
  | 'Returned'
  | 'Replacement Processing'
  | 'Refunded';

export interface IStockAllocation {
  productId: string;
  variantId?: string;
  quantity: number;
  sourceType: 'direct' | 'bundle';
  offerId?: string;
}

export interface IShippingSnapshot {
  zone: string;
  originalRate: number;
  rate: number;
  discountApplied: boolean;
  discountMessage?: string;
  deliveryTime: string;
  courier: string;
  policyVersion: number;
  policySource: 'active_policy' | 'legacy_fallback';
}

export interface IOrderDocument extends Omit<IOrder, '_id' | 'status'>, Document {
  status: ExtendedOrderStatus;
  phoneNormalized?: string;
  analyticsSessionId?: string;
  idempotencyKey?: string;
  adminNotificationStatus?: 'pending' | 'processing' | 'sent' | 'needs_review' | 'skipped';
  adminNotificationClaim?: string;
  adminNotificationLockedAt?: Date;
  adminNotificationSentAt?: Date;
  requestFingerprint?: string;
  subtotalAmount?: number;
  paymentDiscountAmount?: number;
  promotionDiscountAmount?: number;
  taxAmount?: number;
  paymentStatus?: 'unpaid' | 'pending_verification' | 'paid' | 'refunded';
  requiresManualConfirmation?: boolean;
  confirmationStatus?: 'pending' | 'confirmed' | 'rejected' | 'not_required';
  shippingSnapshot?: IShippingSnapshot;
  stockAllocations?: IStockAllocation[];
  stockRestored?: boolean;
  stockReservationRecorded?: boolean;
  restoredAt?: Date;
  trackingVerified?: boolean;
  paymentReference?: string;
  paymentVerifiedAt?: Date;
  refundReference?: string;
  refundVerifiedAt?: Date;
  expenses?: { supplier: number; shipping: number; packing: number; fees: number; refunds: number };
  bookingStatus?: 'not_booked' | 'booked' | 'failed';
  createdAt: Date;
  updatedAt: Date;
}

const OrderSchema = new Schema<IOrderDocument>(
  {
    customerDetails: {
      name: { type: String, required: true },
      email: { type: String },
      phone: { type: String, required: true },
      address: { type: String, required: true },
      city: { type: String, required: true },
      notes: { type: String, maxlength: 1000 },
    },
    phoneNormalized: { type: String },
    idempotencyKey: { type: String, unique: true, sparse: true },
    requestFingerprint: { type: String },
    items: [
      {
        productId: { type: String, required: true },
        name: { type: String, required: true },
        price: { type: Number, required: true },
        unitPrice: { type: Number },
        quantity: { type: Number, required: true },
        image: { type: String, required: true },
        variantName: { type: String },
        variantId: { type: String },
      },
    ],
    subtotalAmount: { type: Number },
    shippingFee: { type: Number, default: 0 },
    onlineDiscount: { type: Number, default: 0 },
    paymentDiscountAmount: { type: Number, default: 0 },
    promotionDiscountAmount: { type: Number, default: 0 },
    taxAmount: { type: Number, default: 0 },
    totalAmount: { type: Number, required: true },
    paymentMethod: {
      type: String,
      enum: ['COD', 'JazzCash', 'Easypaisa', 'Bank Transfer'],
      default: 'COD',
      required: true,
    },
    paymentStatus: {
      type: String,
      enum: ['unpaid', 'pending_verification', 'paid', 'refunded'],
      default: 'unpaid',
    },
    status: {
      type: String,
      enum: [
        'Pending',
        'Confirmed',
        'Processing',
        'Packed',
        'On the Way',
        'Shipped',
        'Delivered',
        'Cancelled',
        'Return Requested',
        'Return Approved',
        'Returned',
        'Replacement Processing',
        'Refunded',
      ],
      default: 'Pending',
      required: true,
    },
    statusHistory: [
      {
        status: { type: String },
        changedAt: { type: Date, default: Date.now },
        note: { type: String },
        reason: { type: String },
        actor: { type: String },
      },
    ],
    requiresManualConfirmation: { type: Boolean, default: false },
    confirmationStatus: {
      type: String,
      enum: ['pending', 'confirmed', 'rejected', 'not_required'],
      default: 'not_required',
    },
    shippingSnapshot: {
      zone: { type: String },
      originalRate: { type: Number },
      rate: { type: Number },
      discountApplied: { type: Boolean },
      discountMessage: { type: String },
      deliveryTime: { type: String },
      courier: { type: String },
      policyVersion: { type: Number },
      policySource: { type: String, enum: ['active_policy', 'legacy_fallback'] },
    },
    stockAllocations: [
      {
        productId: { type: String, required: true },
        variantId: { type: String },
        quantity: { type: Number, required: true },
        sourceType: { type: String, enum: ['direct', 'bundle'], required: true },
        offerId: { type: String },
      },
    ],
    stockRestored: { type: Boolean, default: false },
    stockReservationRecorded: { type: Boolean },
    restoredAt: { type: Date },
    trackingVerified: { type: Boolean, default: false },
    paymentReference: { type: String, maxlength: 200 },
    paymentVerifiedAt: { type: Date },
    refundReference: {type:String,maxlength:200},
    refundVerifiedAt: {type:Date},
    expenses: {
      type: new Schema({
        supplier: { type: Number, min: 0, required: true },
        shipping: { type: Number, min: 0, required: true },
        packing: { type: Number, min: 0, required: true },
        fees: { type: Number, min: 0, required: true },
        refunds: { type: Number, min: 0, required: true },
      }, { _id: false }),
      default: undefined,
    },
    bookingStatus: {
      type: String,
      enum: ['not_booked', 'booked', 'failed'],
      default: 'not_booked',
    },
    whatsappSent: { type: Boolean, default: false },
    // Explicit on new committed checkouts; no default/backfill to avoid sending historic orders.
    adminNotificationStatus: { type: String, enum: ['pending', 'processing', 'sent', 'needs_review', 'skipped'] },
    adminNotificationClaim: { type: String },
    adminNotificationLockedAt: { type: Date },
    adminNotificationSentAt: { type: Date },
    courierName: { type: String },
    trackingNumber: { type: String },
    trackingUrl: { type: String },
    // Optional anonymous first-party ID; absent for historic and opted-out orders.
    analyticsSessionId: { type: String, select: false },
    utmSource: { type: String },
    utmMedium: { type: String },
    utmCampaign: { type: String },
  },
  {
    timestamps: true,
  }
);
OrderSchema.index({ 'customerDetails.phone': 1, createdAt: -1 });
OrderSchema.index({ status: 1, createdAt: -1 });
OrderSchema.index({ trackingNumber: 1 });
OrderSchema.index({ courierName: 1, trackingNumber: 1 }, { unique: true, partialFilterExpression: { trackingVerified: true } });
OrderSchema.index({ createdAt: -1 });
OrderSchema.index({adminNotificationStatus:1,createdAt:1});
OrderSchema.index({paymentMethod:1,paymentReference:1},{unique:true,partialFilterExpression:{paymentReference:{$type:'string'}}});

export default mongoose.models.Order || mongoose.model<IOrderDocument>('Order', OrderSchema);

