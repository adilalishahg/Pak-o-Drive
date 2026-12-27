'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import { OrderData } from '@/types';
export type { OrderData };



export function useAdminOrders() {
  const [orders, setOrders] = useState<OrderData[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filterStatus, setFilterStatus] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');

  const [dispatchReady, setDispatchReady] = useState<Record<string, boolean>>({});
  const [courierStatus, setCourierStatus] = useState<Record<string, string>>({});
  const [selectedOrder, setSelectedOrder] = useState<OrderData | null>(null);
  const [selectedCourier, setSelectedCourier] = useState<'TCS' | 'LEOPARDS' | 'TRAX' | 'POSTEX' | 'CALLCOURIER' | 'LOCAL'>('LEOPARDS');
  const [bookingLoading, setBookingLoading] = useState(false);
  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' } | null>(null);

  const [logs, setLogs] = useState<Array<{text:string;type:string}>>([]);

  const showToast = useCallback((msg: string, type: 'success' | 'error' = 'success') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 4000);
  }, []);

  const fetchOrders = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const res = await fetch('/api/orders');
      const json = await res.json();
      if (json.success && Array.isArray(json.data)) {
        setOrders(json.data);

        const readyMap: Record<string, boolean> = {};
        const courierMap: Record<string, string> = {};

        json.data.forEach((o: OrderData) => {
          readyMap[o._id] = o.status !== 'Pending' && o.status !== 'Cancelled';

          courierMap[o._id] = o.trackingVerified && o.trackingNumber
            ? `${o.courierName}: ${o.trackingNumber}`
            : o.trackingNumber ? 'Legacy tracking — verify' : 'Not booked';

        });

        setLogs(json.data.filter((o:OrderData)=>o.trackingVerified && o.trackingNumber).slice(0,10).map((o:OrderData)=>({text:`Order #${o._id.slice(-6)}: ${o.trackingNumber}`,type:o.courierName||'Courier'})));
        setDispatchReady(readyMap);
        setCourierStatus(courierMap);

        if (json.data.length > 0) {
          setSelectedOrder((prev) => {
            if (prev) {
              const stillExists = json.data.find((o: OrderData) => o._id === prev._id);
              if (stillExists) return stillExists;
            }
            return (
              json.data.find((o: OrderData) => o.status === 'Pending' || o.status === 'Processing') ||
              json.data[0]
            );
          });
        }
      } else {
        throw new Error(json.error || 'Failed to fetch orders');
      }
    } catch (err: any) {
      console.error(err);
      setError(err.message || 'Error loading orders database.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchOrders();
  }, [fetchOrders]);

  const handleStatusChange = useCallback(
    async (orderId: string, newStatus: string) => {
      try {
        const res = await fetch(`/api/orders/${orderId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: newStatus }),
        });
        const json = await res.json();
        if (!res.ok || !json.success) throw new Error(json.error || 'Status update failed');
        await fetchOrders();
        showToast(`Order status updated to "${newStatus}".`);

      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Failed to update status', 'error');
      }
    },
    [showToast, fetchOrders]
  );

  const handleToggleReady = useCallback(
    (orderId: string) => { void handleStatusChange(orderId, 'Processing'); },
    [handleStatusChange]
  );

  const handleBookCourier = useCallback(async (trackingNumber: string) => {
    if (!selectedOrder) return;
    setBookingLoading(true);
    try {
      const courier = {TCS:'TCS',LEOPARDS:'Leopards',TRAX:'Trax',POSTEX:'PostEx',CALLCOURIER:'CallCourier',LOCAL:'Manual'}[selectedCourier];
      const response = await fetch(`/api/orders/${selectedOrder._id}/courier`, {
        method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({courier,trackingNumber,confirmed:true})
      });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || 'Unable to record tracking');
      await fetchOrders();
      showToast('Real courier tracking saved. Mark shipped only after actual dispatch.');
    } catch (err) { showToast(err instanceof Error ? err.message : 'Error recording tracking','error'); }
    finally { setBookingLoading(false); }
  }, [selectedOrder,selectedCourier,fetchOrders,showToast]);

  const handleOrderRecord = useCallback(async (body:Record<string,unknown>) => {
    if (!selectedOrder) return;
    const response = await fetch(`/api/orders/${selectedOrder._id}`,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
    const result=await response.json();
    if (!response.ok || !result.success) throw new Error(result.error||'Record failed');
    await fetchOrders();
    showToast('Order record saved.');
  },[selectedOrder,fetchOrders,showToast]);

  const handlePrintReceipt = useCallback((order: OrderData) => {
    const escape = (v:unknown) => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c] || c));
    const printWindow = window.open('', '_blank', 'width=420,height=600');
    if (!printWindow) return;

    const receiptHtml = `
      <!DOCTYPE html>
      <html>
      <head>
        <title>Receipt - Order #${order._id.slice(-6).toUpperCase()}</title>
        <style>
          body { font-family: 'Courier New', monospace; padding: 20px; font-size: 13px; color: #000; line-height: 1.4; }
          .header { text-align: center; border-bottom: 2px dashed #000; padding-bottom: 10px; margin-bottom: 10px; }
          .logo { font-size: 18px; font-weight: bold; }
          .row { display: flex; justify-content: space-between; margin: 4px 0; }
          .bold { font-weight: bold; }
          .divider { border-bottom: 1px dashed #000; margin: 8px 0; }
          .items-table { width: 100%; border-collapse: collapse; margin: 8px 0; }
          .items-table th { text-align: left; border-bottom: 1px solid #000; font-size: 11px; }
          .items-table td { font-size: 12px; padding: 4px 0; }
          .footer { text-align: center; margin-top: 15px; font-size: 11px; border-top: 1px dashed #000; padding-top: 8px; }
          @media print { body { padding: 0; } }
        </style>
      </head>
      <body>
        <div class="header">
          <div class="logo">PAK-O-DRIVE</div>
          <div>Automotive Accessories & Tech</div>
          <div>Helpline: +92 321 8827748</div>
        </div>
        <div class="row"><span>Order ID:</span><span class="bold">#${order._id.slice(-6).toUpperCase()}</span></div>
        <div class="row"><span>Date:</span><span>${new Date(order.createdAt).toLocaleDateString()}</span></div>
        <div class="row"><span>Customer:</span><span class="bold">${escape(order.customerDetails?.name || 'Customer')}</span></div>
        <div class="row"><span>Phone:</span><span>${escape(order.customerDetails?.phone)}</span></div>
        <div class="row"><span>City:</span><span>${escape(order.customerDetails?.city)}</span></div>
        <div class="divider"></div>
        <table class="items-table">
          <thead>
            <tr><th>ITEM</th><th style="text-align:center">QTY</th><th style="text-align:right">PKR</th></tr>
          </thead>
          <tbody>
            ${order.items
              .map(
                (item) => `
              <tr>
                <td>${escape(item.name)} ${item.variantName ? `(${escape(item.variantName)})` : ''}</td>
                <td style="text-align:center">${item.quantity}</td>
                <td style="text-align:right">${(item.price * item.quantity).toLocaleString()}</td>
              </tr>
            `
              )
              .join('')}
          </tbody>
        </table>
        <div class="divider"></div>
        <div class="row bold" style="font-size: 15px;">
          <span>TOTAL PAYABLE (${order.paymentMethod}):</span>
          <span>PKR ${order.totalAmount?.toLocaleString()}</span>
        </div>
        <div class="footer">
          <div>Thank you for choosing Pak-o-Drive!</div>
          <div>7-Day Checking Warranty Applied</div>
        </div>
        <script>window.print();</script>
      </body>
      </html>
    `;
    printWindow.document.write(receiptHtml);
    printWindow.document.close();
  }, []);

  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      const matchStatus = filterStatus === 'All' || o.status === filterStatus;
      const q = searchQuery.toLowerCase().trim();
      const matchSearch =
        !q ||
        o._id.toLowerCase().includes(q) ||
        o.customerDetails?.name?.toLowerCase().includes(q) ||
        o.customerDetails?.phone?.includes(q) ||
        o.customerDetails?.city?.toLowerCase().includes(q);
      return matchStatus && matchSearch;
    });
  }, [orders, filterStatus, searchQuery]);

  return {
    orders,
    filteredOrders,
    loading,
    error,
    toast,
    filterStatus,
    setFilterStatus,
    searchQuery,
    setSearchQuery,
    dispatchReady,
    courierStatus,
    selectedOrder,
    setSelectedOrder,
    selectedCourier,
    setSelectedCourier,
    bookingLoading,
    logs,
    fetchOrders,
    handleStatusChange,
    handleToggleReady,
    handleBookCourier,
    handlePrintReceipt,
    handleOrderRecord,
  };
}
