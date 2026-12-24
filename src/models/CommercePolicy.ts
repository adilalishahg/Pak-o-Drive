import mongoose, { Schema, Document } from 'mongoose';

export interface IShippingZoneConfig {
  id: string;
  name: string;
  provinces: string[];
  cities: string[];
  cityOverrides: Array<{ city: string; fee: number; deliveryEstimate?: string; codAvailable?: boolean }>;
  standardFee: number;
  localFee?: number;
  freeDeliveryThreshold: number | null;
  freeDeliveryEligible: boolean;
  remoteSurcharge: number;
  codAvailable: boolean;
  deliveryEstimate: string;
  courier: string;
  priority: number; // Lower number = higher precedence
  isActive: boolean;
}

export interface IPaymentDiscountRule {
  id: string;
  label: string;
  enabled: boolean;
  type: 'fixed' | 'percent';
  value: number;
  maxDiscount: number | null;
  minOrderValue: number;
  eligibleMethods: Array<'JazzCash' | 'Easypaisa' | 'Bank Transfer'>;
  startsAt?: Date | null;
  expiresAt?: Date | null;
  compatibleWithPromotions: boolean;
}

export interface IReturnPolicyConfig {
  enabled: boolean;
  windowDays: number;
  requiresEvidence: boolean;
  excludedCategories: string[];
  eligibleConditions: string[];
  summary: string;
}

export interface ICodVerificationConfig {
  enabled: boolean;
  thresholdAmount: number;
  requireManualConfirmation: boolean;
}

export interface ICommercePolicyDocument extends Document {
  key: 'active' | 'draft';
  version: number;
  status: 'active' | 'draft';
  shippingZones: IShippingZoneConfig[];
  defaultShippingFee: number;
  defaultFreeThreshold: number | null;
  defaultDeliveryEstimate: string;
  productShippingRestrictions: Array<{
    productId: string;
    fixedFee?: number;
    codAvailable?: boolean;
    freeDeliveryEligible?: boolean;
  }>;
  promotionalShippingRules: Array<{
    id: string;
    label: string;
    enabled: boolean;
    minOrderValue: number;
    feeOverride: number;
    startsAt?: Date | null;
    expiresAt?: Date | null;
  }>;
  paymentDiscounts: IPaymentDiscountRule[];
  returnPolicy: IReturnPolicyConfig;
  codVerification: ICodVerificationConfig;
  updatedBy: string;
  createdAt: Date;
  updatedAt: Date;
}

const CityOverrideSchema = new Schema(
  {
    city: { type: String, required: true, trim: true },
    fee: { type: Number, required: true, min: 0 },
    deliveryEstimate: { type: String, default: undefined },
    codAvailable: { type: Boolean, default: undefined },
  },
  { _id: false }
);

const ShippingZoneSchema = new Schema<IShippingZoneConfig>(
  {
    id: { type: String, required: true },
    name: { type: String, required: true },
    provinces: { type: [String], default: [] },
    cities: { type: [String], default: [] },
    cityOverrides: { type: [CityOverrideSchema], default: [] },
    standardFee: { type: Number, required: true, min: 0 },
    localFee: { type: Number, min: 0, default: undefined },
    freeDeliveryThreshold: { type: Number, min: 0, default: null },
    freeDeliveryEligible: { type: Boolean, default: true },
    remoteSurcharge: { type: Number, default: 0, min: 0 },
    codAvailable: { type: Boolean, default: true },
    deliveryEstimate: { type: String, default: '2-4 business days' },
    courier: { type: String, default: 'TCS / Leopards / Trax' },
    priority: { type: Number, default: 100 },
    isActive: { type: Boolean, default: true },
  },
  { _id: false }
);

const PaymentDiscountSchema = new Schema<IPaymentDiscountRule>(
  {
    id: { type: String, required: true },
    label: { type: String, required: true },
    enabled: { type: Boolean, default: false },
    type: { type: String, enum: ['fixed', 'percent'], default: 'fixed' },
    value: { type: Number, required: true, min: 0 },
    maxDiscount: { type: Number, min: 0, default: null },
    minOrderValue: { type: Number, default: 0, min: 0 },
    eligibleMethods: {
      type: [String],
      enum: ['JazzCash', 'Easypaisa', 'Bank Transfer'],
      default: [],
    },
    startsAt: { type: Date, default: null },
    expiresAt: { type: Date, default: null },
    compatibleWithPromotions: { type: Boolean, default: true },
  },
  { _id: false }
);

const CommercePolicySchema = new Schema<ICommercePolicyDocument>(
  {
    key: { type: String, enum: ['active', 'draft'], required: true, unique: true },
    version: { type: Number, required: true, default: 1 },
    status: { type: String, enum: ['active', 'draft'], required: true, default: 'draft' },
    shippingZones: { type: [ShippingZoneSchema], default: [] },
    defaultShippingFee: { type: Number, required: true, min: 0, default: 250 },
    defaultFreeThreshold: { type: Number, min: 0, default: null },
    defaultDeliveryEstimate: { type: String, default: '2-4 business days' },
    productShippingRestrictions: {
      type: [
        {
          productId: { type: String, required: true },
          fixedFee: { type: Number, min: 0 },
          codAvailable: { type: Boolean },
          freeDeliveryEligible: { type: Boolean },
        },
      ],
      default: [],
    },
    promotionalShippingRules: {
      type: [
        {
          id: { type: String, required: true },
          label: { type: String, required: true },
          enabled: { type: Boolean, default: false },
          minOrderValue: { type: Number, default: 0, min: 0 },
          feeOverride: { type: Number, default: 0, min: 0 },
          startsAt: { type: Date, default: null },
          expiresAt: { type: Date, default: null },
        },
      ],
      default: [],
    },
    paymentDiscounts: { type: [PaymentDiscountSchema], default: [] },
    returnPolicy: {
      enabled: { type: Boolean, default: true },
      windowDays: { type: Number, default: 7, min: 0, max: 60 },
      requiresEvidence: { type: Boolean, default: true },
      excludedCategories: { type: [String], default: [] },
      eligibleConditions: {
        type: [String],
        default: ['damaged', 'wrong_item', 'defective'],
      },
      summary: {
        type: String,
        default:
          'Eligible damaged, defective, or incorrect items may be requested for return or replacement within the configured window with supporting proof.',
      },
    },
    codVerification: {
      enabled: { type: Boolean, default: true },
      thresholdAmount: { type: Number, default: 10000, min: 0 },
      requireManualConfirmation: { type: Boolean, default: true },
    },
    updatedBy: { type: String, default: 'system' },
  },
  { timestamps: true }
);

export default mongoose.models.CommercePolicy ||
  mongoose.model<ICommercePolicyDocument>('CommercePolicy', CommercePolicySchema);
