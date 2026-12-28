'use client';

import { useState, useEffect, useCallback } from 'react';
import { useParams } from 'next/navigation';
import confetti from 'canvas-confetti';
import { IOrder } from '@/types';

export function useOrderConfirmation() {
  const { id } = useParams() as { id: string };
  const [order, setOrder] = useState<IOrder | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const whatsappNumber = process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || '+923218827748';

  useEffect(() => {
    if (!id) return;

    let isMounted = true;
    (async () => {
      try {
        setLoading(true);
        const key=`pakodrive:receipt:${id}`;
        const raw=sessionStorage.getItem(key);
        const receipt=raw ? JSON.parse(raw) : null;
        const data = receipt?.expires > Date.now() && receipt?.order?._id === id
          ? {success:true,data:receipt.order}
          : {success:false,data:null,error:'This receipt is no longer available in this tab. Use Track Order with your order number and checkout phone or email.'};
        if (!data.success) sessionStorage.removeItem(key);

        if (data.success && isMounted) {
          setOrder(data.data);
          confetti({ particleCount: 120, spread: 70, origin: { y: 0.5 } });

          // The receipt confirms placement, not payment; do not send ad pixel purchases.
        } else if (isMounted) {
          setError(data.error || 'Failed to load order.');
        }
      } catch {
        if (isMounted) setError('Connection failed. Please try again.');
      } finally {
        if (isMounted) setLoading(false);
      }
    })();

    return () => {
      isMounted = false;
    };
  }, [id]);

  const handleWhatsApp = useCallback(() => {
    if (!order) return;
    const siteUrl = typeof window !== 'undefined' ? window.location.origin : 'https://pakodrive.com';
    const items = order.items
      .map((i) => {
        const productLink = `${siteUrl}/product/${i.productId}`;
        return `- ${i.quantity}x ${i.name} (PKR ${i.price.toLocaleString()})\n  Link: ${productLink}`;
      })
      .join('\n');

    const emailLine = order.customerDetails.email ? `\nEmail: ${order.customerDetails.email}` : '';
    const paymentLabel = order.paymentMethod && order.paymentMethod !== 'COD' ? `${order.paymentMethod} (Online Advance Transfer)` : 'Cash On Delivery (COD)';
    const msg = `*Order Confirmation*\nOrder ID: #${order._id?.slice(-8).toUpperCase()}\nName: ${order.customerDetails.name}\nPhone: ${order.customerDetails.phone}${emailLine}\nAddress: ${order.customerDetails.address}, ${order.customerDetails.city}\n\nItems:\n${items}\n\nTotal: PKR ${order.totalAmount.toLocaleString()}\nPayment: ${paymentLabel}`;

    window.open(`https://wa.me/${whatsappNumber.replace('+', '')}?text=${encodeURIComponent(msg)}`, '_blank');
  }, [order, whatsappNumber]);

  const handlePrint = useCallback(() => {
    if (typeof window !== 'undefined') {
      window.print();
    }
  }, []);

  const shortId = order?._id ? order._id.slice(-8).toUpperCase() : '';

  return {
    order,
    loading,
    error,
    shortId,
    handleWhatsApp,
    handlePrint,
  };
}
