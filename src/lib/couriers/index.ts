import { CourierBookingRequest, CourierBookingResponse, CourierProvider } from './types';
import { ProviderCircuit } from '../commerce/providerCircuit';
const postexCircuit = new ProviderCircuit();
const traxCircuit = new ProviderCircuit();

/**
 * Get public tracking URL for any Pakistani courier tracking/CN number
 */
export function getCourierTrackingUrl(courier: CourierProvider, trackingNumber: string): string {
  if (!trackingNumber) return '';
  const cn = encodeURIComponent(trackingNumber.trim());

  switch (courier) {
    case 'Trax':
      return `https://trax.pk/tracking?tracking_number=${cn}`;
    case 'PostEx':
      return `https://postex.pk/tracking?cn=${cn}`;
    case 'Leopards':
      return `https://www.leopardscourier.com/tracking?track_numbers=${cn}`;
    case 'TCS':
      return `https://www.tcsexpress.com/track/${cn}`;
    case 'CallCourier':
      return `https://callcourier.com.pk/tracking/?cn=${cn}`;
    default:
      return `https://pakodrive.pk/track-order?orderId=${cn}`;
  }
}

/**
 * Dispatch booking service for Pakistani couriers
 */
export async function bookCourierParcel(
  courier: CourierProvider,
  req: CourierBookingRequest
): Promise<CourierBookingResponse> {
  const now = new Date().toISOString();

  // 1. PostEx Integration (if API token is present)
  if (courier === 'PostEx' && process.env.POSTEX_API_TOKEN && postexCircuit.enter()) {
    try {
      const res = await fetch('https://api.postex.pk/services/integration/api/order/v1/create-order', {
        method: 'POST',
        signal: AbortSignal.timeout(12000),
        headers: {
          'Content-Type': 'application/json',
          'token': process.env.POSTEX_API_TOKEN,
        },
        body: JSON.stringify({
          cityName: req.city,
          customerName: req.customerName,
          customerPhone: req.customerPhone,
          deliveryAddress: req.deliveryAddress,
          invoiceDivision: 1,
          invoicePayment: req.totalAmount,
          items: req.itemsCount,
          orderDetail: req.itemDescription,
          orderRefNumber: req.orderId,
          orderType: 'Normal',
        }),
      });
      const data = await res.json();
      if (res.ok && String(data.statusCode) === '200' && typeof data.distr?.trackingNumber === 'string' && data.distr.trackingNumber.trim()) {
        postexCircuit.success();
        const trackingNum = data.distr.trackingNumber;
        return {
          success: true,
          courierName: 'PostEx',
          trackingNumber: trackingNum,
          trackingUrl: getCourierTrackingUrl('PostEx', trackingNum),
          bookingDate: now,
          rawResponse: data,
        };
      }
    } catch {
      console.error('[PostEx Booking Error] No confirmed response');
    }
    postexCircuit.failure();
  }

  // 2. Trax Integration (if API key is present)
  if (courier === 'Trax' && process.env.TRAX_API_KEY && traxCircuit.enter()) {
    try {
      const res = await fetch('https://sonic.pk/api/shipment/create', {
        method: 'POST',
        signal: AbortSignal.timeout(12000),
        headers: {
          'Content-Type': 'application/json',
          'Authorization': process.env.TRAX_API_KEY,
        },
        body: JSON.stringify({
          service_type_id: 1, // Regular Rush
          delivery_type_id: 1,
          customer_name: req.customerName,
          customer_phone: req.customerPhone,
          customer_address: req.deliveryAddress,
          destination_city_id: req.city,
          order_id: req.orderId,
          amount: req.totalAmount,
          item_description: req.itemDescription,
          item_quantity: req.itemsCount,
        }),
      });
      const data = await res.json();
      if (res.ok && data.status === 0 && typeof data.tracking_number === 'string' && data.tracking_number.trim()) {
        traxCircuit.success();
        const trackingNum = data.tracking_number;
        return {
          success: true,
          courierName: 'Trax',
          trackingNumber: trackingNum,
          trackingUrl: getCourierTrackingUrl('Trax', trackingNum),
          bookingDate: now,
          rawResponse: data,
        };
      }
    } catch {
      console.error('[Trax Booking Error] No confirmed response');
    }
    traxCircuit.failure();
  }

  return {
    success: false,
    courierName: courier,
    trackingNumber: '',
    trackingUrl: '',
    bookingDate: now,
    message: 'No confirmed courier booking. Check the courier portal before retrying, or record a real consignment number.',
  };
}
