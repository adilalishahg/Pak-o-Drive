'use client';
import { useCart } from '@/context/CartContext';
import { FREE_DELIVERY_THRESHOLD_PKR, FREE_DELIVERY_THRESHOLD_LABEL } from '@/lib/shippingRates';

export function useFreeShippingMeter() {
  const {cart,cartTotal,isHydrated}=useCart();
  const totalItems=cart.reduce((sum,item)=>sum+item.quantity,0);
  const isUnlocked=cartTotal>=FREE_DELIVERY_THRESHOLD_PKR;
  const progressPct=Math.max(0,Math.min(100,Math.round(cartTotal/FREE_DELIVERY_THRESHOLD_PKR*100)));
  return {isHydrated,totalItems,isUnlocked,itemsRemaining:0,progressPct,
    message:isUnlocked?'Free delivery nationwide on this order value.':`Free in Rawalpindi & Islamabad; nationwide free delivery on ${FREE_DELIVERY_THRESHOLD_LABEL}. Exact rates at checkout.`};
}
