/**
 * Pakistan Courier & Zone-Based Delivery Fee Engine
 * Hub: Rawalpindi / Islamabad Fulfillment Center
 * Owner-confirmed terms: existing local hub cities are free at every subtotal;
 * nationwide delivery is free at a merchandise subtotal of Rs. 5,000 or more.
 * Below that threshold all existing regional fees are retained.
 */

export interface ShippingZoneInfo {
  zone: string;
  originalRate: number;
  rate: number;
  discountApplied: boolean;
  discountMessage?: string;
  deliveryTime: string;
  courier: string;
  amountNeededForDiscount?: number;
}

// Normalized city groups
export const TWIN_CITIES = ['rawalpindi', 'islamabad', 'wah cantt', 'taxila'];

export const SINDH_CITIES = [
  'karachi',
  'sukkur',
  'hyderabad',
  'larkana',
  'shikarpur',
  'jacobabad',
  'dadu',
  'tando adam',
  'nawabshah',
  'nawabshah (shaheed benazirabad)',
  'mirpur khas',
  'khairpur',
];

export const PUNJAB_KPK_CITIES = [
  'lahore',
  'faisalabad',
  'peshawar',
  'multan',
  'gujranwala',
  'sialkot',
  'gujrat',
  'abbottabad',
  'sargodha',
  'sheikhupura',
  'jhang',
  'rahim yar khan',
  'mardan',
  'kasur',
  'sahiwal',
  'okara',
  'attock',
  'jhelum',
  'dera ghazi khan',
  'dera ismail khan',
  'chiniot',
  'kamoke',
  'mandi bahauddin',
  'khanewal',
  'hafizabad',
  'kohat',
  'muzaffargarh',
  'khanpur',
  'gojra',
  'bahawalnagar',
  'muridke',
  'pakpattan',
  'chakwal',
  'nowshera',
  'swabi',
  'mansehra',
  'vehari',
  'burewala',
  'bannu',
  'charsadda',
  'haripur',
  'bhakkar',
  'layyah',
];

export const REMOTE_BALOCHISTAN_AJK_CITIES = [
  'quetta',
  'khuzdar',
  'chaman',
  'turbat',
  'gwadar',
  'hub',
  'zhob',
  'mirpur (ajk)',
  'muzaffarabad (ajk)',
  'kotli (ajk)',
  'rawalakot (ajk)',
  'mingora (swat)',
  'gilgit',
  'skardu',
];

export const FREE_DELIVERY_THRESHOLD_PKR = 5000;
export const FREE_DELIVERY_THRESHOLD_LABEL = 'Rs. 5,000+';

export const BASE_SHIPPING_RATES = {
  TWIN_CITIES: 0,        // Free (Local Hub Dispatch)
  PUNJAB_KPK: 200,       // Rs. 200 (Standard TCS / Leopard)
  SINDH: 300,            // Rs. 300 (Sindh - Sukkur, Karachi, Hyderabad via TCS/Trax)
  REMOTE: 350,           // Rs. 350 (Balochistan / AJK / Northern Areas)
  DEFAULT: 250,          // Rs. 250 (Fallback for other cities)
};

export function calculateDeliveryFee(cityName?: string | null, cartTotal: number = 0): ShippingZoneInfo {
  if (!cityName || !cityName.trim()) {
    return {
      zone: 'Select City',
      originalRate: 0,
      rate: 0,
      discountApplied: false,
      deliveryTime: '2-4 business days',
      courier: 'TCS / Leopards / Trax',
    };
  }

  const normalized = cityName.trim().toLowerCase().replace(/\s+/g, ' ');
  const aliases: Record<string, string> = { rwp: 'rawalpindi', isb: 'islamabad', 'wah cantonment': 'wah cantt', 'mingora': 'mingora (swat)', 'muzaffarabad': 'muzaffarabad (ajk)', 'rawalakot': 'rawalakot (ajk)', 'kotli': 'kotli (ajk)', 'mirpur ajk': 'mirpur (ajk)' };
  const clean = aliases[normalized] || normalized;

  // 1. Twin Cities (Always Free)
  if (TWIN_CITIES.includes(clean)) {
    return {
      zone: 'Twin Cities (Local Hub)',
      originalRate: 0,
      rate: 0,
      discountApplied: false,
      deliveryTime: 'Same-day / 24 hours',
      courier: 'Pak-o-Drive Rider / Local Dispatch',
    };
  }

  // Match complete, normalized city names only. Preserve the existing zone fees,
  // estimates and courier choices; the only pricing change is the free threshold.
  const zone = SINDH_CITIES.includes(clean)
    ? { zone: 'Sindh (South Zone)', base: BASE_SHIPPING_RATES.SINDH, deliveryTime: '2-3 business days', courier: 'TCS / Trax Express COD' }
    : PUNJAB_KPK_CITIES.includes(clean)
      ? { zone: 'Punjab & KPK Hubs', base: BASE_SHIPPING_RATES.PUNJAB_KPK, deliveryTime: '1-2 business days', courier: 'TCS / Leopards Courier' }
      : REMOTE_BALOCHISTAN_AJK_CITIES.includes(clean)
        ? { zone: 'Balochistan & Remote / AJK', base: BASE_SHIPPING_RATES.REMOTE, deliveryTime: '3-5 business days', courier: 'TCS / Leopards Air Cargo' }
        : { zone: 'Standard Nationwide Delivery', base: BASE_SHIPPING_RATES.DEFAULT, deliveryTime: '2-4 business days', courier: 'TCS / Trax Express' };
  const isFree = cartTotal >= FREE_DELIVERY_THRESHOLD_PKR;
  const needed = FREE_DELIVERY_THRESHOLD_PKR - cartTotal;
  return {
    zone: zone.zone,
    originalRate: zone.base,
    rate: isFree ? 0 : zone.base,
    discountApplied: isFree,
    discountMessage: isFree
      ? `Free nationwide delivery on orders of ${FREE_DELIVERY_THRESHOLD_LABEL}`
      : needed > 0 ? `Add Rs. ${needed.toLocaleString()} more for free delivery.` : undefined,
    amountNeededForDiscount: !isFree && needed > 0 ? needed : undefined,
    deliveryTime: zone.deliveryTime,
    courier: zone.courier,
  };
}
