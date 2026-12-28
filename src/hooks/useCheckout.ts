'use client';

import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { useCart } from '../context/CartContext';
import { getCheckoutAnalytics, logInteraction } from '../components/common/AnalyticsTracker';
import { PAKISTAN_PHONE_REGEX } from '../lib/constants';
import { CheckoutFormData } from '@/types';
import { calculateDeliveryFee, ShippingZoneInfo } from '@/lib/shippingRates';
import { getCheckoutAttempt, clearCheckoutAttempt, type CheckoutAttempt } from '@/lib/commerce/checkoutAttempt';

import { readSavedDeliveryProfile, forgetSavedDeliveryProfile, saveDeliveryProfileAfterOrder, type SavedDeliveryProfile } from '@/lib/commerce/savedDeliveryProfile';
export type { SavedDeliveryProfile } from '@/lib/commerce/savedDeliveryProfile';

export function useCheckout() {
  const router = useRouter();
  const { cart, cartTotal, clearCart, updateQuantity, removeFromCart, isHydrated: isCartHydrated } = useCart();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorField, setErrorField] = useState<keyof CheckoutFormData | null>(null);

  const [formData, setFormData] = useState<CheckoutFormData>({
    fullName: '',
    phone: '',
    address: '',
    city: '',
    email: '',
    orderNotes: '',
  });

  // Payment Method Selection: 'COD' | 'JazzCash' | 'Easypaisa'
  const [paymentMethod, setPaymentMethod] = useState<'COD' | 'JazzCash' | 'Easypaisa'>('COD');
  const onlineDiscount = paymentMethod !== 'COD' ? 150 : 0;

  // Dynamic Zone-Based Delivery Fee Calculation (Rawalpindi Hub vs Outer Cities/Sindh)
  const shippingInfo: ShippingZoneInfo = useMemo(() => {
    return calculateDeliveryFee(formData.city, cartTotal);
  }, [formData.city, cartTotal]);

  const shippingFee = shippingInfo.rate;
  const grandTotal = Math.max(0, cartTotal + shippingFee - onlineDiscount);

  // Browser-local profile is optional, never automatically selected or written while typing.
  const [savedProfile, setSavedProfile] = useState<SavedDeliveryProfile | null>(null);
  const [isSavedCardDismissed, setIsSavedCardDismissed] = useState(false);
  const [rememberDelivery, setRememberDelivery] = useState(false);
  const [isHydrated, setIsHydrated] = useState(false);
  const checkoutAttemptRef = useRef<CheckoutAttempt|null>(null);
  const submittingRef = useRef(false);
  const beginCheckoutLogged = useRef(false);

  useEffect(() => {
    setIsHydrated(true);
    const refresh = () => { try { setSavedProfile(readSavedDeliveryProfile(window.localStorage)); } catch {} };
    refresh();
    window.addEventListener('storage', refresh);
    window.addEventListener('focus', refresh);
    return () => {
      window.removeEventListener('storage', refresh);
      window.removeEventListener('focus', refresh);
    };
  }, []);

  useEffect(() => {
    if (isCartHydrated && cart.length > 0 && !beginCheckoutLogged.current) {
      beginCheckoutLogged.current = true;
      logInteraction('begin_checkout', '/checkout');
    }
  }, [isCartHydrated, cart.length]);

  const updateField = (field: keyof CheckoutFormData, value: string) => {
    if (submittingRef.current) return;
    setFormData((prev) => ({ ...prev, [field]: value }));
    if (error) { setError(null); setErrorField(null); }
  };

  // Apply Layer 1 profile
  const applySavedProfile = useCallback(() => {
    let currentProfile: SavedDeliveryProfile | null = null;
    try { currentProfile = readSavedDeliveryProfile(window.localStorage); } catch {}
    if (!currentProfile) {
      setSavedProfile(null);
      return;
    }
    setError(null);
    setErrorField(null);
    const profile = currentProfile;
    setFormData((prev) => ({
      ...prev,
      fullName: profile.fullName,
      phone: profile.phone,
      city: profile.city,
      address: profile.address,
    }));
    setIsSavedCardDismissed(true);
  }, []);

  const dismissSavedProfile = useCallback(() => {
    setIsSavedCardDismissed(true);
  }, []);

  const forgetProfile = useCallback(() => {
    try {
      if (!forgetSavedDeliveryProfile(window.localStorage)) {
        setError('Could not forget saved details. Clear this site’s browser data to remove them.');
        return;
      }
    } catch {
      setError('Could not forget saved details. Clear this site’s browser data to remove them.');
      return;
    }
    setSavedProfile(null);
    setRememberDelivery(false);
  }, []);

  const validate = (): boolean => {
    const invalid = (field: keyof CheckoutFormData, message: string) => {
      setErrorField(field);
      setError(message);
      return false;
    };
    if (formData.fullName.trim().length < 2) return invalid('fullName', 'Please enter your full name.');
    const cleanPhone = formData.phone.replace(/[\s-]/g, '');
    if (!PAKISTAN_PHONE_REGEX.test(cleanPhone)) return invalid('phone', 'Please enter a valid Pakistani phone number (e.g. 03001234567).');
    if (formData.city.trim().length < 2) return invalid('city', 'Please select or enter your city.');
    if (formData.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email.trim())) return invalid('email', 'Please enter a valid email address or leave it blank.');
    if (formData.address.trim().length < 5) return invalid('address', 'Please enter your complete delivery address (house number and street).');
    return true;
  };

  const handlePlaceOrder = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (submittingRef.current) return;
    setError(null);
    setErrorField(null);
    if (!cart.length) return;
    if (!validate()) return;

    submittingRef.current = true;
    try {
      setLoading(true);
      let storage: Storage | null = null;
      try { storage = window.sessionStorage; } catch { /* Storage may be blocked. */ }
      const checkoutData = {
          customerDetails: {
            name: formData.fullName.trim(),
            email: formData.email.trim() || undefined,
            phone: formData.phone.trim(),
            address: formData.address.trim(),
            city: formData.city.trim(),
            notes: formData.orderNotes.trim() || undefined,
          },
          items: cart.map((i) => ({
            productId: i.product._id,
            quantity: i.quantity,
            variantName: i.variant?.name,
            variantId: i.variant?._id,
          })),
          shippingFee,
          paymentMethod,
          onlineDiscount,
          totalAmount: grandTotal,
          ...getCheckoutAnalytics(),
        };
      checkoutAttemptRef.current = await getCheckoutAttempt(checkoutData,checkoutAttemptRef.current,storage);
      const attemptKey = checkoutAttemptRef.current.key;
      const res = await fetch('/api/orders', {
        method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({...checkoutData,idempotencyKey:attemptKey}),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to place order. Please try again.');
      }

      // Save only after a successful website order with explicit, unchecked-by-default consent.
      try { saveDeliveryProfileAfterOrder(window.localStorage, formData, rememberDelivery); } catch {}

      logInteraction('checkout_success', '/checkout');

      try {
        if (data.data?._id === data.orderId) sessionStorage.setItem(`pakodrive:receipt:${data.orderId}`,JSON.stringify({order:data.data,expires:Date.now()+30*60*1000}));
      } catch { /* Receipt storage unavailable, tracking remains available. */ }
      clearCart();
      clearCheckoutAttempt(attemptKey,storage);
      checkoutAttemptRef.current=null;
      router.push(`/order-confirmation/${data.orderId}`);
    } catch (err: any) {
      setError(err.message || 'Connection failed. Please try again or order via WhatsApp.');
    } finally {
      submittingRef.current = false;
      setLoading(false);
    }
  };

  const handleOrderViaWhatsApp = () => {
    if (submittingRef.current || !cart.length) return;
    const whatsappNumber = process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || '+923218827748';
    const itemsSummary = cart
      .map(
        (i) =>
          `• ${i.product.name}${i.variant ? ` (${i.variant.name})` : ''} x${i.quantity} = Rs. ${(
            (i.variant ? i.variant.price : i.product.price) * i.quantity
          ).toLocaleString()}`
      )
      .join('\n');

    // Do not include private name, phone, email, street address or notes in a URL.
    // The shopper can confirm delivery details in WhatsApp before sending the message.
    const hasCity = Boolean(formData.city.trim());
    const deliveryLine = hasCity
      ? `🚚 *Estimated delivery (${shippingInfo.zone}):* Rs. ${shippingFee.toLocaleString()}\n`
      : '🚚 *Delivery:* Please confirm charges for my city.\n';
    const paymentLine = paymentMethod === 'COD'
      ? '💵 *Preferred payment:* Cash on Delivery (COD)'
      : `📲 *Preferred payment:* ${paymentMethod} (advance; confirm amount before transfer)`;

    const discountLine =
      hasCity && onlineDiscount > 0
        ? `🎁 *Estimated advance discount:* -Rs. ${onlineDiscount.toLocaleString()}\n`
        : '';

    const text = encodeURIComponent(
      `Hello Pak-o-Drive! I would like to place an order:\n\n` +
        `📦 *Order Items:*\n${itemsSummary}\n\n` +
        `🧾 *Subtotal:* Rs. ${cartTotal.toLocaleString()}\n` +
        `${deliveryLine}` +
        `${discountLine}` +
        (hasCity ? `💰 *Estimated total:* Rs. ${grandTotal.toLocaleString()}\n` : '') +
        `${paymentLine}` +
        '\n\n' +
        (paymentMethod !== 'COD'
          ? `Please confirm the total, delivery details and payment instructions for ${paymentMethod}. Thank you!`
          : 'Please confirm availability, delivery details and my total. Thank you!')
    );

    logInteraction('whatsapp_click', '/checkout');
    window.open(`https://wa.me/${whatsappNumber.replace('+', '')}?text=${text}`, '_blank', 'noopener,noreferrer');
  };

  return {
    cart,
    cartTotal,
    shippingInfo,
    shippingFee,
    paymentMethod,
    setPaymentMethod,
    onlineDiscount,
    grandTotal,
    formData,
    updateField,
    loading,
    error,
    errorField,
    handlePlaceOrder,
    handleOrderViaWhatsApp,
    // Optional saved delivery profile
    savedProfile,
    isSavedCardDismissed,
    applySavedProfile,
    dismissSavedProfile,
    rememberDelivery,
    setRememberDelivery,
    forgetProfile,
    isCartHydrated,
    isHydrated,
    updateQuantity,
    removeFromCart,
  };
}
