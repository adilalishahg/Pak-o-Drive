import { BASE_SHIPPING_RATES, FREE_DELIVERY_THRESHOLD_LABEL } from '../shippingRates';

export const LOCAL_DELIVERY_COPY = 'Free delivery in Rawalpindi, Islamabad, Wah Cantt and Taxila';
export const NATIONWIDE_DELIVERY_COPY = `Free nationwide delivery on merchandise subtotals of ${FREE_DELIVERY_THRESHOLD_LABEL}`;
export const RETURN_REQUEST_COPY = 'Eligible damaged, defective, wrong or materially not-as-described items may request return or replacement within 7 days of delivery with supporting evidence.';
export const SHIPPING_CHARGES_COPY = `${LOCAL_DELIVERY_COPY}. ${NATIONWIDE_DELIVERY_COPY}. Below this threshold, standard delivery is PKR ${BASE_SHIPPING_RATES.PUNJAB_KPK} for Punjab/KPK, PKR ${BASE_SHIPPING_RATES.SINDH} for Sindh, PKR ${BASE_SHIPPING_RATES.REMOTE} for Balochistan and remote areas, or PKR ${BASE_SHIPPING_RATES.DEFAULT} for other cities. The exact fee is shown at checkout.`;

// Only replace exact legacy default lines observed in the stored policy. This is
// presentation-only: do not migrate or modify unrelated merchant-authored text.
export function approvedShippingPolicy(text: string): string {
  return text.replace('- Free shipping on orders above PKR 5,000\n- Standard shipping: PKR 200 for orders below PKR 5,000', SHIPPING_CHARGES_COPY)
    .replace('Shipping rates are calculated transparently at checkout based on your delivery zone and order subtotal.', SHIPPING_CHARGES_COPY)
    .replace('Free delivery in Rawalpindi, Islamabad, Wah Cantt and Taxila. Free nationwide at merchandise subtotals of Rs. 5,000+. Below this threshold, regional delivery rates apply; the exact fee is shown at checkout.', SHIPPING_CHARGES_COPY)
    .replace('Free delivery in Rawalpindi, Islamabad, Wah Cantt and Taxila. Free nationwide at merchandise subtotals of Rs. 5,000 or more. Below this threshold, regional rates apply; the exact fee is shown at checkout.', SHIPPING_CHARGES_COPY);
}

export function approvedReturnPolicy(text: string): string {
  return text.replace('We offer a hassle-free **30-day return policy**.', RETURN_REQUEST_COPY)
    .replace('Contact us via WhatsApp or email within 30 days', 'Contact us via WhatsApp or email within 7 days of delivery')
    .replace('Share your order ID and reason for return', 'Share your order ID, reason for return and supporting photo/video evidence');
}

export function approvedTermsConditions(text: string): string {
  return text.replace('- 30-day return policy on all products', `- ${RETURN_REQUEST_COPY}`);
}
