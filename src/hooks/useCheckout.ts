'use client';

import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { useCart } from '../context/CartContext';
import { logInteraction } from '../components/common/AnalyticsTracker';
import { PAKISTAN_PHONE_REGEX } from '../lib/constants';
import { CheckoutFormData } from '@/types';
import { calculateDeliveryFee, ShippingZoneInfo } from '@/lib/shippingRates';
import { getCheckoutAttempt, clearCheckoutAttempt, type CheckoutAttempt } from '@/lib/commerce/checkoutAttempt';

export interface SavedDeliveryProfile {
  fullName: string;
  phone: string;
  city: string;
  address: string;
  email?: string;
  savedAt?: number;
}

const STORAGE_KEY = 'pakodrive_saved_profile';

export function useCheckout() {
  const router = useRouter();
  const { cart, cartTotal, clearCart, updateQuantity, removeFromCart } = useCart();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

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

  // Layer 1: Saved Profile from Browser LocalStorage (Same Device)
  const [savedProfile, setSavedProfile] = useState<SavedDeliveryProfile | null>(null);
  const [isSavedCardDismissed, setIsSavedCardDismissed] = useState(false);
  const [isHydrated, setIsHydrated] = useState(false);

  // Layer 2: Phone-Based Address Lookup (New/Different Device)
  const [phoneSuggestedProfile, setPhoneSuggestedProfile] = useState<SavedDeliveryProfile | null>(null);
  const [isLookingUpPhone, setIsLookingUpPhone] = useState(false);
  const lastLookedUpPhoneRef = useRef<string>('');
  const checkoutAttemptRef = useRef<CheckoutAttempt|null>(null);
  const submittingRef = useRef(false);

  // 1. Hydrate Layer 1 on mount (Strictly in useEffect to satisfy Rule #1 SSR Hydration Guard)
  useEffect(() => {
    setIsHydrated(true);
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        const parsed: SavedDeliveryProfile = JSON.parse(stored);
        if (parsed && parsed.fullName && parsed.phone && parsed.city && parsed.address) {
          setSavedProfile(parsed);
        }
      }
    } catch {
      // Storage unavailable or invalid JSON
    }
  }, []);

  // Auto-persist profile locally as customer fills the fields (so they don't lose it if they refresh or return later)
  useEffect(() => {
    if (!isHydrated) return;
    const { fullName, phone, city, address, email } = formData;
    if (fullName.trim().length >= 3 && phone.trim().length >= 10 && city.trim() && address.trim().length >= 5) {
      const timer = setTimeout(() => {
        try {
          const profile: SavedDeliveryProfile = {
            fullName: fullName.trim(),
            phone: phone.trim(),
            city: city.trim(),
            address: address.trim(),
            email: email.trim(),
            savedAt: Date.now(),
          };
          localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
        } catch {}
      }, 600);
      return () => clearTimeout(timer);
    }
  }, [formData, isHydrated]);

  const updateField = (field: keyof CheckoutFormData, value: string) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
    if (error) setError(null);
  };

  // Apply Layer 1 profile
  const applySavedProfile = useCallback(() => {
    if (!savedProfile) return;
    setFormData((prev) => ({
      ...prev,
      fullName: savedProfile.fullName,
      phone: savedProfile.phone,
      city: savedProfile.city,
      address: savedProfile.address,
      email: savedProfile.email || prev.email,
    }));
    setIsSavedCardDismissed(true);
  }, [savedProfile]);

  const dismissSavedProfile = useCallback(() => {
    setIsSavedCardDismissed(true);
  }, []);

  // Cross-device address lookups require verified identity; never fetch PII using a phone alone.

  // Apply Layer 2 suggestion
  const applyPhoneSuggestedProfile = useCallback(() => {
    if (!phoneSuggestedProfile) return;
    setFormData((prev) => ({
      ...prev,
      fullName: phoneSuggestedProfile.fullName || prev.fullName,
      city: phoneSuggestedProfile.city || prev.city,
      address: phoneSuggestedProfile.address || prev.address,
      email: phoneSuggestedProfile.email || prev.email,
    }));
    setPhoneSuggestedProfile(null); // Clear suggestion after applying
  }, [phoneSuggestedProfile]);

  const dismissPhoneSuggestedProfile = useCallback(() => {
    setPhoneSuggestedProfile(null);
  }, []);

  const saveProfileLocally = () => {
    try {
      if (typeof window !== 'undefined' && formData.fullName && formData.phone && formData.city && formData.address) {
        localStorage.setItem(
          STORAGE_KEY,
          JSON.stringify({
            fullName: formData.fullName.trim(),
            phone: formData.phone.trim(),
            city: formData.city.trim(),
            address: formData.address.trim(),
            email: formData.email.trim(),
            savedAt: Date.now(),
          })
        );
      }
    } catch {
      // Storage write error
    }
  };

  const validate = (): boolean => {
    if (!formData.fullName.trim()) {
      setError('Please enter your full name.');
      return false;
    }
    if (!formData.phone.trim()) {
      setError('Please enter your mobile/WhatsApp number.');
      return false;
    }
    // Check Pakistani phone format
    const cleanPhone = formData.phone.replace(/[\s-]/g, '');
    if (!PAKISTAN_PHONE_REGEX.test(cleanPhone)) {
      setError('Please enter a valid Pakistani phone number (e.g. 03001234567).');
      return false;
    }
    if (!formData.address.trim()) {
      setError('Please enter your complete delivery address (House #, Street).');
      return false;
    }
    if (!formData.city.trim()) {
      setError('Please select or enter your city.');
      return false;
    }
    return true;
  };

  const handlePlaceOrder = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (submittingRef.current) return;
    setError(null);

    if (!validate()) return;

    submittingRef.current = true;
    try {
      setLoading(true);
      let storage: Storage | null = null;
      try { storage = window.sessionStorage; } catch { /* Storage may be blocked. */ }
      const readTracking = (name: string) => {
        try { return storage?.getItem(name) || ''; } catch { return ''; }
      };
      const utmSource = readTracking('utm_source');
      const utmMedium = readTracking('utm_medium');
      const utmCampaign = readTracking('utm_campaign');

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
          utmSource: utmSource || undefined,
          utmMedium: utmMedium || undefined,
          utmCampaign: utmCampaign || undefined,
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

      // Persist profile locally for 1-click returning checkout
      saveProfileLocally();

      logInteraction('checkout_success', window.location.pathname, {
        orderId: data.orderId,
        amount: grandTotal,
        itemsCount: cart.length,
      });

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
    saveProfileLocally();

    const whatsappNumber = process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || '+923218827748';
    const itemsSummary = cart
      .map(
        (i) =>
          `• ${i.product.name}${i.variant ? ` (${i.variant.name})` : ''} x${i.quantity} = Rs. ${(
            (i.variant ? i.variant.price : i.product.price) * i.quantity
          ).toLocaleString()}`
      )
      .join('\n');

    const customerDetailsList: string[] = [];
    if (formData.fullName?.trim()) {
      customerDetailsList.push(`• *Name:* ${formData.fullName.trim()}`);
    }
    if (formData.phone?.trim()) {
      customerDetailsList.push(`• *Phone / WhatsApp:* ${formData.phone.trim()}`);
    }
    if (formData.email?.trim()) {
      customerDetailsList.push(`• *Email:* ${formData.email.trim()}`);
    }
    if (formData.city?.trim()) {
      customerDetailsList.push(`• *City:* ${formData.city.trim()}`);
    }
    if (formData.address?.trim()) {
      customerDetailsList.push(`• *Complete Delivery Address:* ${formData.address.trim()}`);
    }
    if (formData.orderNotes?.trim()) {
      customerDetailsList.push(`• *Special Instructions:* ${formData.orderNotes.trim()}`);
    }

    const customerSection =
      customerDetailsList.length > 0
        ? `\n\n👤 *Customer & Delivery Details:*\n${customerDetailsList.join('\n')}`
        : '';

    const deliveryLine =
      shippingFee > 0
        ? `🚚 *Delivery Charges (${shippingInfo.zone} via ${shippingInfo.courier}):* Rs. ${shippingFee.toLocaleString()}${
            shippingInfo.discountApplied ? ` (Special Discount Applied - Was Rs. ${shippingInfo.originalRate})` : ''
          }\n`
        : `🚚 *Delivery Charges (${shippingInfo.zone}):* 100% FREE DELIVERY\n`;

    const paymentLine =
      paymentMethod === 'COD'
        ? `💵 *Payment Mode:* Cash On Delivery (COD)`
        : `📲 *Payment Mode:* Online Advance (${paymentMethod}) — Instant Rs. 150 Discount Applied! (Proof Attached)`;

    const discountLine =
      onlineDiscount > 0
        ? `🎁 *Online Payment Discount:* -Rs. ${onlineDiscount.toLocaleString()}\n`
        : '';

    const text = encodeURIComponent(
      `Hello Pak-o-Drive! I would like to place an order:\n\n` +
        `📦 *Order Items:*\n${itemsSummary}\n\n` +
        `🧾 *Subtotal:* Rs. ${cartTotal.toLocaleString()}\n` +
        `${deliveryLine}` +
        `${discountLine}` +
        `💰 *Final Payable Amount:* Rs. ${grandTotal.toLocaleString()}\n` +
        `${paymentLine}` +
        `${customerSection}\n\n` +
        (paymentMethod !== 'COD'
          ? `I am paying via ${paymentMethod} to get the Rs. 150 discount. Please confirm payment receipt and dispatch date. Thank you!`
          : `Please confirm my Cash On Delivery order and share the dispatch date. Thank you!`)
    );

    window.open(`https://wa.me/${whatsappNumber.replace('+', '')}?text=${text}`, '_blank');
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
    handlePlaceOrder,
    handleOrderViaWhatsApp,
    // Layer 1 & 2 states
    savedProfile,
    isSavedCardDismissed,
    applySavedProfile,
    dismissSavedProfile,
    phoneSuggestedProfile,
    isLookingUpPhone,
    applyPhoneSuggestedProfile,
    dismissPhoneSuggestedProfile,
    isHydrated,
    updateQuantity,
    removeFromCart,
  };
}
