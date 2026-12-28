import { z } from 'zod';
import {cleanSource, cleanMedium, cleanCampaign, cleanSessionId} from '@/lib/analytics/attribution';
import { isSafeImageUrl, isValidPakistaniMobile } from '@/lib/security';

export const CheckoutItemSchema = z.object({
  productId: z.string().trim().min(1).max(160),
  quantity: z.number().int().min(1).max(100),
  variantId: z.string().trim().max(100).optional(),
  variantName: z.string().trim().max(160).optional(),
});

export const CheckoutRequestSchema = z.object({
  customerDetails: z.object({
    name: z.string().trim().min(2, 'Please enter your full name.').max(120),
    phone: z
      .string()
      .trim()
      .min(10, 'Please enter a valid Pakistani mobile number.')
      .max(25)
      .refine((v) => isValidPakistaniMobile(v), 'Please enter a valid Pakistani mobile number (e.g. 0300-1234567).'),
    email: z.string().trim().email('Please enter a valid email address.').max(254).optional().or(z.literal('')),
    address: z.string().trim().min(5, 'Please provide your complete delivery address.').max(500),
    city: z.string().trim().min(2, 'Please select your delivery city.').max(100),
    province: z.string().trim().max(60).optional(),
    notes: z.string().trim().max(500).optional(),
  }),
  items: z.array(CheckoutItemSchema).min(1, 'Your cart is empty.').max(100),
  paymentMethod: z.enum(['COD', 'JazzCash', 'Easypaisa', 'Bank Transfer']).optional().default('COD'),
  idempotencyKey: z.string().trim().min(8).max(128).optional(),
  utmSource: z.unknown().optional().transform(v => typeof v==='string' && v ? cleanSource(v) : undefined),
  utmMedium: z.unknown().optional().transform(cleanMedium),
  utmCampaign: z.unknown().optional().transform(cleanCampaign),
  analyticsSessionId: z.unknown().optional().transform(cleanSessionId),
});

export type ValidatedCheckoutInput = z.infer<typeof CheckoutRequestSchema>;

export const ReviewSubmitSchema = z.object({
  productId: z.string().trim().min(1),
  userName: z.string().trim().min(2, 'Your name is required.').max(80),
  userCity: z.string().trim().max(60).optional(),
  rating: z.number().int().min(1).max(5),
  title: z.string().trim().max(120).optional(),
  comment: z.string().trim().min(5, 'Please enter a review comment (minimum 5 characters).').max(2000),
  images: z
    .array(z.string().trim().refine((u) => isSafeImageUrl(u), 'Invalid review image URL.'))
    .max(5)
    .optional(),
  reviewToken: z.string().trim().min(16).max(128).optional(),
});

export const CommercePolicyUpdateSchema = z.object({
  shippingZones: z
    .array(
      z.object({
        id: z.string().trim().min(1).max(60),
        name: z.string().trim().min(1).max(120),
        provinces: z.array(z.string().trim().max(60)).default([]),
        cities: z.array(z.string().trim().max(80)).default([]),
        cityOverrides: z
          .array(
            z.object({
              city: z.string().trim().min(1).max(80),
              fee: z.number().finite().min(0).max(50000),
              deliveryEstimate: z.string().trim().max(80).optional(),
              codAvailable: z.boolean().optional(),
            })
          )
          .default([]),
        standardFee: z.number().finite().min(0).max(50000),
        localFee: z.number().finite().min(0).max(50000).optional(),
        freeDeliveryThreshold: z.number().finite().min(0).max(1000000).nullable(),
        freeDeliveryEligible: z.boolean().default(true),
        remoteSurcharge: z.number().finite().min(0).max(50000).default(0),
        codAvailable: z.boolean().default(true),
        deliveryEstimate: z.string().trim().min(1).max(80),
        courier: z.string().trim().min(1).max(120),
        priority: z.number().int().min(1).max(1000),
        isActive: z.boolean(),
      })
    )
    .min(1, 'At least one shipping zone is required.'),
  defaultShippingFee: z.number().finite().min(0).max(50000),
  defaultFreeThreshold: z.number().finite().min(0).max(1000000).nullable(),
  defaultDeliveryEstimate: z.string().trim().min(1).max(80),
  paymentDiscounts: z
    .array(
      z.object({
        id: z.string().trim().min(1).max(60),
        label: z.string().trim().min(1).max(120),
        enabled: z.boolean(),
        type: z.enum(['fixed', 'percent']),
        value: z.number().finite().min(0).max(100000),
        maxDiscount: z.number().finite().min(0).max(100000).nullable(),
        minOrderValue: z.number().finite().min(0).max(1000000),
        eligibleMethods: z.array(z.enum(['JazzCash', 'Easypaisa', 'Bank Transfer'])),
        startsAt: z.string().datetime().nullable().optional(),
        expiresAt: z.string().datetime().nullable().optional(),
        compatibleWithPromotions: z.boolean(),
      })
    )
    .default([]),
  returnPolicy: z.object({
    enabled: z.boolean(),
    windowDays: z.number().int().min(0).max(60),
    requiresEvidence: z.boolean(),
    excludedCategories: z.array(z.string().trim().max(80)).default([]),
    eligibleConditions: z.array(z.string().trim().max(60)).default([]),
    summary: z.string().trim().min(10).max(500),
  }),
  codVerification: z.object({
    enabled: z.boolean(),
    thresholdAmount: z.number().finite().min(0).max(1000000),
    requireManualConfirmation: z.boolean(),
  }),
});
