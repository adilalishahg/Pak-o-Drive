'use client';
import { useCart } from '@/context/CartContext';

export function useFreeShippingMeter() {
  const {cart,cartTotal,isHydrated}=useCart();
  const totalItems=cart.reduce((sum,item)=>sum+item.quantity,0);
  const isUnlocked=cartTotal>=8000;
  const progressPct=Math.max(0,Math.min(100,Math.round(cartTotal/8000*100)));
  return {isHydrated,totalItems,isUnlocked,itemsRemaining:0,progressPct,
    message:isUnlocked?'Free delivery nationwide on this order value.':'Free in Rawalpindi & Islamabad; nationwide free delivery on Rs. 8,000+. Exact rates at checkout.'};
}
