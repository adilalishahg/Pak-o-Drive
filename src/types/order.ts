/**
 * Order & Checkout Domain Types
 */

import { OrderStatusType } from '../lib/constants';

export type OrderStatus = OrderStatusType | 'Pending' | 'Processing' | 'On the Way' | 'Shipped' | 'Delivered' | 'Cancelled';

export interface ICustomerDetails {
  name: string;
  email?: string;
  phone: string;
  address: string;
  city: string;
  notes?: string;
}

export interface IOrderItem {
  productId: string;
  name: string;
  price: number;
  unitPrice?: number;
  quantity: number;
  image: string;
  variantName?: string;
  variantId?: string;
}

export interface IOrder {
  _id?: string;
  customerDetails: ICustomerDetails;
  items: IOrderItem[];
  shippingFee?: number;
  onlineDiscount?: number;
  totalAmount: number;
  paymentMethod: string;
  status: OrderStatus;
  statusHistory?: { status: string; changedAt: string | Date; note?: string }[];
  createdAt?: string | Date;
  whatsappSent: boolean;
  courierName?: string;
  trackingNumber?: string;
  trackingUrl?: string;
  trackingVerified?: boolean;
  paymentStatus?: 'unpaid' | 'pending_verification' | 'paid' | 'refunded';
  paymentReference?: string;
  expenses?: { supplier: number; shipping: number; packing: number; fees: number; refunds: number };
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
}

export interface OrderData {
  _id: string;
  customerDetails: {
    name: string;
    email?: string;
    phone: string;
    address: string;
    city: string;
  notes?: string;
  };
  items: Array<{
    productId?: string;
    name: string;
    quantity: number;
    price: number;
    image: string;
    variantName?: string;
    variantId?: string;
  }>;
  totalAmount: number;
  paymentMethod: string;
  status: OrderStatus;
  statusHistory?: Array<{
    status: OrderStatus;
    changedAt: string;
    note?: string;
  }>;
  createdAt: string;
  updatedAt?: string;
  whatsappSent: boolean;
  courierName?: string;
  trackingNumber?: string;
  trackingUrl?: string;
  trackingVerified?: boolean;
  paymentStatus?: 'unpaid' | 'pending_verification' | 'paid' | 'refunded';
  paymentReference?: string;
  expenses?: { supplier: number; shipping: number; packing: number; fees: number; refunds: number };
}

export interface CheckoutFormData {
  fullName: string;
  phone: string;
  city: string;
  notes?: string;
  address: string;
  email: string;
  orderNotes: string;
  paymentMethod?: string;
}

