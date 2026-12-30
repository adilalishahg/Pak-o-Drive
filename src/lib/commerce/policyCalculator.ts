/**
 * Pure, browser-safe commerce policy calculation functions.
 * Shared verbatim by BOTH client checkout preview AND server-authoritative order creation.
 * Zero Mongoose / Node.js imports.
 */

import type {
  ICodVerificationConfig,
  IPaymentDiscountRule,
  IReturnPolicyConfig,
  IShippingZoneConfig,
} from '@/models/CommercePolicy';
import { calculatePercentDiscountMinor, fromMinorUnits, toMinorUnits } from './money';
import { calculateDeliveryFee } from '../shippingRates';

export interface ResolvedShippingQuote {
  zone: string;
  originalRate: number;
  rate: number;
  discountApplied: boolean;
  discountMessage?: string;
  deliveryTime: string;
  courier: string;
  codAvailable: boolean;
  amountNeededForDiscount?: number;
  policyVersion: number;
  policySource: 'active_policy' | 'legacy_fallback';
}

export interface PolicySnapshot {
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
    startsAt?: Date | string | null;
    expiresAt?: Date | string | null;
  }>;
  paymentDiscounts: IPaymentDiscountRule[];
  returnPolicy: IReturnPolicyConfig;
  codVerification: ICodVerificationConfig;
}

export function calculateShippingFromPolicy(
  policy: PolicySnapshot,
  source: 'active_policy' | 'legacy_fallback',
  input: {
    city?: string | null;
    province?: string | null;
    subtotalPkr: number;
    productIds?: string[];
    now?: Date;
  }
): ResolvedShippingQuote {
  if (source === 'legacy_fallback') {
    const subtotal = Math.max(0, Number.isFinite(input.subtotalPkr) ? input.subtotalPkr : 0);
    return { ...calculateDeliveryFee(input.city, subtotal), codAvailable: true, policyVersion: policy.version, policySource: source };
  }
  const now = input.now || new Date();
  const cleanCity = (input.city || '').trim().toLowerCase();
  const cleanProvince = (input.province || '').trim().toLowerCase();
  const subtotal = Math.max(0, Number.isFinite(input.subtotalPkr) ? input.subtotalPkr : 0);

  if (!cleanCity) {
    return {
      zone: 'Select City',
      originalRate: 0,
      rate: 0,
      discountApplied: false,
      deliveryTime: policy.defaultDeliveryEstimate,
      courier: 'TCS / Leopards / Trax',
      codAvailable: true,
      policyVersion: policy.version,
      policySource: source,
    };
  }

  let freeEligibleByProducts = true;
  let codAllowedByProducts = true;
  let maxProductFixedFee: number | null = null;
  if (input.productIds && input.productIds.length > 0 && (policy.productShippingRestrictions || []).length > 0) {
    const idSet = new Set(input.productIds);
    for (const r of policy.productShippingRestrictions) {
      if (!idSet.has(r.productId)) continue;
      if (r.freeDeliveryEligible === false) freeEligibleByProducts = false;
      if (r.codAvailable === false) codAllowedByProducts = false;
      if (typeof r.fixedFee === 'number' && r.fixedFee >= 0) {
        maxProductFixedFee = maxProductFixedFee === null ? r.fixedFee : Math.max(maxProductFixedFee, r.fixedFee);
      }
    }
  }

  const activeZones = [...(policy.shippingZones || [])]
    .filter((z) => z.isActive)
    .sort((a, b) => a.priority - b.priority);

  const matchedZone = activeZones.find((z) => {
    const overrideMatch = z.cityOverrides?.some((o) => o.city.trim().toLowerCase() === cleanCity);
    if (overrideMatch) return true;
    const cityMatch = z.cities?.some((c) => {
      const nc = c.trim().toLowerCase();
      return nc === cleanCity || cleanCity.includes(nc) || nc.includes(cleanCity);
    });
    if (cityMatch) return true;
    if (cleanProvince && z.provinces?.some((p) => p.trim().toLowerCase() === cleanProvince)) return true;
    return false;
  });

  const cityOverride = matchedZone?.cityOverrides?.find(
    (o) => o.city.trim().toLowerCase() === cleanCity
  );

  const zoneName = matchedZone?.name || 'Standard Nationwide Delivery';
  const baseFee =
    maxProductFixedFee !== null
      ? maxProductFixedFee
      : cityOverride
        ? cityOverride.fee
        : matchedZone
          ? matchedZone.standardFee + (matchedZone.remoteSurcharge || 0)
          : policy.defaultShippingFee;

  const codAvailable =
    codAllowedByProducts &&
    (cityOverride?.codAvailable !== undefined
      ? cityOverride.codAvailable
      : matchedZone?.codAvailable !== false);

  const deliveryTime =
    cityOverride?.deliveryEstimate || matchedZone?.deliveryEstimate || policy.defaultDeliveryEstimate;
  const courier = matchedZone?.courier || 'TCS / Leopards / Trax';

  let finalFee = baseFee;
  let discountApplied = false;
  let discountMessage: string | undefined;
  let amountNeededForDiscount: number | undefined;

  const activePromo = (policy.promotionalShippingRules || [])
    .filter((r) => {
      if (!r.enabled) return false;
      if (r.startsAt && new Date(r.startsAt) > now) return false;
      if (r.expiresAt && new Date(r.expiresAt) < now) return false;
      return subtotal >= r.minOrderValue;
    })
    .sort((a, b) => a.feeOverride - b.feeOverride)[0];

  if (activePromo && freeEligibleByProducts) {
    finalFee = activePromo.feeOverride;
    discountApplied = finalFee < baseFee;
    discountMessage = activePromo.label;
  } else if (
    freeEligibleByProducts &&
    maxProductFixedFee === null &&
    (matchedZone ? matchedZone.freeDeliveryEligible : true)
  ) {
    const threshold = matchedZone ? matchedZone.freeDeliveryThreshold : policy.defaultFreeThreshold;
    if (threshold !== null && threshold >= 0 && subtotal >= threshold) {
      finalFee = 0;
      if (baseFee > 0) {
        discountApplied = true;
        discountMessage = `Free delivery applied (order Rs. ${threshold.toLocaleString()}+)`;
      }
    } else if (threshold !== null && threshold > subtotal && baseFee > 0) {
      amountNeededForDiscount = threshold - subtotal;
      discountMessage = `Add Rs. ${amountNeededForDiscount.toLocaleString()} more for free delivery.`;
    }
  }

  return {
    zone: zoneName,
    originalRate: fromMinorUnits(toMinorUnits(baseFee)),
    rate: fromMinorUnits(toMinorUnits(finalFee)),
    discountApplied,
    discountMessage,
    deliveryTime,
    courier,
    codAvailable,
    amountNeededForDiscount,
    policyVersion: policy.version,
    policySource: source,
  };
}

export function calculatePaymentDiscount(
  policy: PolicySnapshot,
  input: {
    paymentMethod: 'COD' | 'JazzCash' | 'Easypaisa' | 'Bank Transfer';
    subtotalPkr: number;
    hasPromotionItems?: boolean;
    now?: Date;
  }
): { discountAmount: number; ruleId?: string; label?: string } {
  if (input.paymentMethod === 'COD') {
    return { discountAmount: 0 };
  }
  const now = input.now || new Date();
  const subtotalMinor = toMinorUnits(Math.max(0, input.subtotalPkr));

  const eligibleRules = (policy.paymentDiscounts || []).filter((rule) => {
    if (!rule.enabled) return false;
    if (!rule.eligibleMethods.includes(input.paymentMethod as 'JazzCash' | 'Easypaisa' | 'Bank Transfer')) {
      return false;
    }
    if (rule.startsAt && new Date(rule.startsAt) > now) return false;
    if (rule.expiresAt && new Date(rule.expiresAt) < now) return false;
    if (input.hasPromotionItems && !rule.compatibleWithPromotions) return false;
    if (subtotalMinor < toMinorUnits(rule.minOrderValue || 0)) return false;
    return rule.value > 0;
  });

  if (eligibleRules.length === 0) return { discountAmount: 0 };

  let bestDiscountMinor = 0;
  let bestRule: IPaymentDiscountRule | undefined;

  for (const rule of eligibleRules) {
    let candidateMinor = 0;
    if (rule.type === 'fixed') {
      candidateMinor = Math.min(toMinorUnits(rule.value), subtotalMinor);
      if (rule.maxDiscount !== null && rule.maxDiscount !== undefined) {
        candidateMinor = Math.min(candidateMinor, toMinorUnits(rule.maxDiscount));
      }
    } else {
      candidateMinor = calculatePercentDiscountMinor(
        subtotalMinor,
        rule.value,
        rule.maxDiscount !== null && rule.maxDiscount !== undefined ? toMinorUnits(rule.maxDiscount) : null
      );
    }
    if (candidateMinor > bestDiscountMinor) {
      bestDiscountMinor = candidateMinor;
      bestRule = rule;
    }
  }

  return {
    discountAmount: fromMinorUnits(bestDiscountMinor),
    ruleId: bestRule?.id,
    label: bestRule?.label,
  };
}
