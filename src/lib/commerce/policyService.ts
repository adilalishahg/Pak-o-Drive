import CommercePolicy, {
  type ICommercePolicyDocument,
  type IPaymentDiscountRule,
  type IShippingZoneConfig,
  type IReturnPolicyConfig,
  type ICodVerificationConfig,
} from '@/models/CommercePolicy';
import {
  BASE_SHIPPING_RATES,
  calculateDeliveryFee,
  FREE_DELIVERY_THRESHOLD_PKR,
  PUNJAB_KPK_CITIES,
  REMOTE_BALOCHISTAN_AJK_CITIES,
  SINDH_CITIES,
  TWIN_CITIES,
} from '@/lib/shippingRates';
import { calculatePercentDiscountMinor, fromMinorUnits, toMinorUnits } from './money';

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

/**
 * Legacy fallback policy mirrors checkout: owner-confirmed nationwide free
 * threshold and unchanged local eligibility / regional fees.
 */
export function buildLegacyFallbackPolicy(): PolicySnapshot {
  return {
    key: 'active',
    version: 0,
    status: 'active',
    shippingZones: [
      {
        id: 'twin_cities',
        name: 'Twin Cities (Local Hub)',
        provinces: [],
        cities: [...TWIN_CITIES],
        cityOverrides: [],
        standardFee: BASE_SHIPPING_RATES.TWIN_CITIES,
        freeDeliveryThreshold: 0,
        freeDeliveryEligible: true,
        remoteSurcharge: 0,
        codAvailable: true,
        deliveryEstimate: 'Same-day / 24 hours',
        courier: 'Pak-o-Drive Rider / Local Dispatch',
        priority: 10,
        isActive: true,
      },
      {
        id: 'sindh',
        name: 'Sindh (South Zone)',
        provinces: ['sindh'],
        cities: [...SINDH_CITIES],
        cityOverrides: [],
        standardFee: BASE_SHIPPING_RATES.SINDH,
        freeDeliveryThreshold: FREE_DELIVERY_THRESHOLD_PKR,
        freeDeliveryEligible: true,
        remoteSurcharge: 0,
        codAvailable: true,
        deliveryEstimate: '2-3 business days',
        courier: 'TCS / Trax Express COD',
        priority: 20,
        isActive: true,
      },
      {
        id: 'punjab_kpk',
        name: 'Punjab & KPK Hubs',
        provinces: ['punjab', 'kpk'],
        cities: [...PUNJAB_KPK_CITIES],
        cityOverrides: [],
        standardFee: BASE_SHIPPING_RATES.PUNJAB_KPK,
        freeDeliveryThreshold: FREE_DELIVERY_THRESHOLD_PKR,
        freeDeliveryEligible: true,
        remoteSurcharge: 0,
        codAvailable: true,
        deliveryEstimate: '1-2 business days',
        courier: 'TCS / Leopards Courier',
        priority: 30,
        isActive: true,
      },
      {
        id: 'remote',
        name: 'Balochistan & Remote / AJK',
        provinces: ['balochistan', 'ajk', 'gb'],
        cities: [...REMOTE_BALOCHISTAN_AJK_CITIES],
        cityOverrides: [],
        standardFee: BASE_SHIPPING_RATES.REMOTE,
        freeDeliveryThreshold: FREE_DELIVERY_THRESHOLD_PKR,
        freeDeliveryEligible: true,
        remoteSurcharge: 0,
        codAvailable: true,
        deliveryEstimate: '3-5 business days',
        courier: 'TCS / Leopards Air Cargo',
        priority: 40,
        isActive: true,
      },
    ],
    defaultShippingFee: BASE_SHIPPING_RATES.DEFAULT,
    defaultFreeThreshold: FREE_DELIVERY_THRESHOLD_PKR,
    defaultDeliveryEstimate: '2-4 business days',
    productShippingRestrictions: [],
    promotionalShippingRules: [],
    // Decision 2: Online payment discount disabled by default (hardcoded PKR 150 removed)
    paymentDiscounts: [],
    // Decision 3: Configurable return/replacement window (proposed 7-day draft; not auto-activated)
    returnPolicy: {
      enabled: true,
      windowDays: 7,
      requiresEvidence: true,
      excludedCategories: [],
      eligibleConditions: ['damaged', 'wrong_item', 'defective'],
      summary:
        'Eligible damaged, defective, or wrong items may request return or replacement within 7 days of delivery with supporting evidence.',
    },
    // Decision 6: High-value COD manual confirmation workflow
    codVerification: {
      enabled: true,
      thresholdAmount: 10000,
      requireManualConfirmation: true,
    },
  };
}

/**
 * Proposed owner DRAFT defaults (NOT active in production until owner explicitly promotes draft → active).
 */
export function buildProposedDraftPolicy(): PolicySnapshot {
  return {
    key: 'draft',
    version: 1,
    status: 'draft',
    shippingZones: [
      {
        id: 'twin_cities',
        name: 'Rawalpindi / Islamabad',
        provinces: [],
        cities: ['rawalpindi', 'islamabad', 'wah cantt', 'taxila'],
        cityOverrides: [],
        standardFee: 150,
        localFee: 150,
        freeDeliveryThreshold: 5000,
        freeDeliveryEligible: true,
        remoteSurcharge: 0,
        codAvailable: true,
        deliveryEstimate: 'Same-day / 24 hours',
        courier: 'Local Dispatch',
        priority: 10,
        isActive: true,
      },
      {
        id: 'punjab_kpk',
        name: 'Punjab / KPK',
        provinces: ['punjab', 'kpk'],
        cities: [...PUNJAB_KPK_CITIES],
        cityOverrides: [],
        standardFee: 200,
        freeDeliveryThreshold: 5000,
        freeDeliveryEligible: true,
        remoteSurcharge: 0,
        codAvailable: true,
        deliveryEstimate: '1-3 business days',
        courier: 'TCS / Leopards / PostEx',
        priority: 20,
        isActive: true,
      },
      {
        id: 'sindh_balochistan',
        name: 'Sindh / Balochistan',
        provinces: ['sindh', 'balochistan'],
        cities: [...SINDH_CITIES, 'quetta', 'hub'],
        cityOverrides: [],
        standardFee: 250,
        freeDeliveryThreshold: 5000,
        freeDeliveryEligible: true,
        remoteSurcharge: 0,
        codAvailable: true,
        deliveryEstimate: '2-4 business days',
        courier: 'TCS / Trax / PostEx',
        priority: 30,
        isActive: true,
      },
      {
        id: 'remote',
        name: 'Remote Areas',
        provinces: ['ajk', 'gb'],
        cities: REMOTE_BALOCHISTAN_AJK_CITIES.filter((c) => c !== 'quetta' && c !== 'hub'),
        cityOverrides: [],
        standardFee: 350,
        freeDeliveryThreshold: 5000,
        freeDeliveryEligible: true,
        remoteSurcharge: 0,
        codAvailable: true,
        deliveryEstimate: '3-5 business days',
        courier: 'TCS / Leopards Air Cargo',
        priority: 40,
        isActive: true,
      },
    ],
    defaultShippingFee: 350,
    defaultFreeThreshold: 5000,
    defaultDeliveryEstimate: '2-5 business days',
    productShippingRestrictions: [],
    promotionalShippingRules: [],
    paymentDiscounts: [
      {
        id: 'online_prepaid_default',
        label: 'Online Prepaid Discount',
        enabled: false, // Disabled by default per Decision 2
        type: 'fixed',
        value: 0,
        maxDiscount: null,
        minOrderValue: 0,
        eligibleMethods: ['JazzCash', 'Easypaisa', 'Bank Transfer'],
        startsAt: null,
        expiresAt: null,
        compatibleWithPromotions: false,
      },
    ],
    returnPolicy: {
      enabled: true,
      windowDays: 7,
      requiresEvidence: true,
      excludedCategories: [],
      eligibleConditions: ['damaged', 'wrong_item', 'defective'],
      summary:
        'Eligible damaged, defective, or incorrect items may request a return or replacement within 7 days of delivery with supporting evidence.',
    },
    codVerification: {
      enabled: true,
      thresholdAmount: 10000,
      requireManualConfirmation: true,
    },
  };
}

function docToSnapshot(doc: ICommercePolicyDocument): PolicySnapshot {
  return {
    key: doc.key,
    version: doc.version,
    status: doc.status,
    shippingZones: doc.shippingZones || [],
    defaultShippingFee: doc.defaultShippingFee,
    defaultFreeThreshold: doc.defaultFreeThreshold ?? null,
    defaultDeliveryEstimate: doc.defaultDeliveryEstimate || '2-4 business days',
    productShippingRestrictions: doc.productShippingRestrictions || [],
    promotionalShippingRules: doc.promotionalShippingRules || [],
    paymentDiscounts: doc.paymentDiscounts || [],
    returnPolicy: doc.returnPolicy,
    codVerification: doc.codVerification,
  };
}

/**
 * Loads the active CommercePolicy from DB; falls back safely to the legacy-compatible
 * snapshot if no active document has been promoted by the owner yet.
 */
export async function getActiveCommercePolicy(): Promise<{
  policy: PolicySnapshot;
  source: 'active_policy' | 'legacy_fallback';
}> {
  const active = (await CommercePolicy.findOne({ key: 'active' }).lean()) as ICommercePolicyDocument | null;
  if (active && Array.isArray(active.shippingZones) && active.shippingZones.length > 0) {
    return { policy: docToSnapshot(active), source: 'active_policy' };
  }
  return { policy: buildLegacyFallbackPolicy(), source: 'legacy_fallback' };
}

export async function getDraftCommercePolicy(): Promise<PolicySnapshot> {
  const draft = (await CommercePolicy.findOne({ key: 'draft' }).lean()) as ICommercePolicyDocument | null;
  if (draft) return docToSnapshot(draft);
  return buildProposedDraftPolicy();
}

/**
 * Deterministic shipping calculation with explicit precedence:
 * 1. Product-specific shipping restriction (fixedFee / codAvailable / freeDeliveryEligible)
 * 2. Active zone city-specific override
 * 3. Active promotional shipping rule (date-validated, minOrderValue)
 * 4. Highest-precedence (lowest priority number) active zone matching city or province
 * 5. Default policy fallback fee
 */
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

  // 1. Check product-specific shipping restrictions
  let freeEligibleByProducts = true;
  let codAllowedByProducts = true;
  let maxProductFixedFee: number | null = null;
  if (input.productIds && input.productIds.length > 0 && policy.productShippingRestrictions.length > 0) {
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

  // 4. Match active zone deterministically by lowest priority number
  const activeZones = [...policy.shippingZones]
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

  // 2. Check city override inside matched zone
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

  // 3. Check active promotional shipping rules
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

/**
 * Computes configurable payment-method discount server-side using minor integer units.
 * Decision 2: NEVER applies to COD orders!
 */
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
