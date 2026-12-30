'use client';
import { FREE_DELIVERY_THRESHOLD_LABEL } from '@/lib/shippingRates';
export const FreeShippingMeter = () => (
  <div className="p-3 rounded-3 mb-3 border bg-light small">
    <strong>Free local delivery in Rawalpindi &amp; Islamabad.</strong> Delivery elsewhere depends on your city and order value; orders of {FREE_DELIVERY_THRESHOLD_LABEL} qualify for free nationwide delivery.
  </div>
);
