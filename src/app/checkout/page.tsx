'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useCheckout } from '../../hooks/useCheckout';
import { SearchableCitySelect } from '@/components/common/SearchableCitySelect';
import { AddressLocationPicker } from '@/components/checkout/AddressLocationPicker';
import { SavedAddressQuickCard } from '@/components/checkout/SavedAddressQuickCard';

export default function CheckoutPage() {
  const {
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
  } = useCheckout();

  const [copiedAccount, setCopiedAccount] = useState<string | null>(null);
  const hasCity = Boolean(formData.city.trim());
  const fieldError = (field: string) => error && errorField === field
    ? <p className="small text-danger mt-1 mb-0" aria-hidden="true">{error}</p> : null;

  useEffect(() => {
    if (!error) return;
    const target = document.getElementById(errorField ? `checkout-${errorField}` : 'checkout-error');
    target?.focus();
    target?.scrollIntoView({ block: 'center' });
  }, [error, errorField]);

  const handleCopyAccount = (text: string, label: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(text).then(() => {
        setCopiedAccount(label);
        setTimeout(() => setCopiedAccount(null), 2500);
      }).catch(() => setCopiedAccount('unavailable'));
    } else setCopiedAccount('unavailable');
  };

  if (!isCartHydrated) {
    return <div className="py-5 text-center" role="status">Loading your checkout…</div>;
  }
  if (cart.length === 0) {
    return (
      <div style={{ minHeight: '65vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '40px 20px', background: '#f8fafc' }}>
        <div style={{
          width: '70px', height: '70px', borderRadius: '50%', background: '#f1f5f9',
          display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '16px',
        }}>
          <i className="fas fa-shopping-cart" style={{ fontSize: '1.8rem', color: '#94a3b8' }} />
        </div>
        <h3 style={{ fontWeight: 800, color: '#0f172a', marginBottom: '8px', fontSize: '1.4rem' }}>Your Shopping Cart is Empty</h3>
        <p style={{ color: '#64748b', fontSize: '0.9rem', marginBottom: '20px', textAlign: 'center', maxWidth: '400px' }}>
          Explore our trending electronics, gadgets, and car accessories to place your order.
        </p>
        <Link href="/shop" className="btn-gradient" style={{ textDecoration: 'none', borderRadius: '10px', padding: '12px 28px', fontWeight: 800, fontSize: '0.92rem' }}>
          <i className="fas fa-store me-2" /> Continue Shopping
        </Link>
      </div>
    );
  }

  return (
    <div style={{ background: '#f8fafc', minHeight: '100vh', paddingBottom: '50px' }}>
      {/* Top Breadcrumb & Trust Banner */}
      <div style={{ background: '#fff', borderBottom: '1px solid #e2e8f0', padding: '12px 0' }}>
        <div className="container-fluid px-3" style={{ maxWidth: '1000px', margin: '0 auto' }}>
          <div className="d-flex align-items-center justify-content-between flex-wrap gap-2">
            <ol className="breadcrumb mb-0" style={{ fontSize: '0.8rem' }}>
              <li className="breadcrumb-item"><Link href="/" className="text-decoration-none text-muted">Home</Link></li>
              <li className="breadcrumb-item"><Link href="/cart" className="text-decoration-none text-muted">Cart</Link></li>
              <li className="breadcrumb-item active fw-bold" style={{ color: '#0f172a' }}>Checkout</li>
            </ol>
            <div className="d-flex align-items-center gap-2" style={{ fontSize: '0.75rem', color: '#15803d', fontWeight: 700 }}>
              <i className="fas fa-shield-alt" />
              <span>Cash on Delivery available</span>
            </div>
          </div>
        </div>
      </div>

      <div style={{ maxWidth: '1000px', margin: '20px auto 0', padding: '0 14px' }}>
        
        {/* Page Title */}
        <div style={{ marginBottom: '18px' }}>
          <h1 style={{ fontWeight: 900, fontSize: '1.45rem', color: '#0f172a', margin: '0 0 4px', letterSpacing: '-0.3px' }}>
            Guest Checkout
          </h1>
          <p style={{ margin: 0, fontSize: '0.82rem', color: '#64748b' }}>
            No account needed. Choose Cash on Delivery, JazzCash or Easypaisa.
          </p>
        </div>

        <div className="mb-3 p-3 rounded-3 border bg-white d-flex flex-wrap justify-content-between gap-2">
          <div style={{ fontSize: '0.85rem' }}><strong>{cart.reduce((count, item) => count + item.quantity, 0)} item(s)</strong> · {hasCity ? 'Estimated total' : 'Subtotal before delivery'}<br />
            <strong style={{ color: '#c2410c', fontSize: '1.1rem' }}>Rs. {(hasCity ? grandTotal : cartTotal).toLocaleString()}</strong>
          </div>
          <a href="#checkout-summary" style={{ alignSelf: 'center' }}>Review order summary ↓</a>
        </div>

        {/* Error Alert */}
        {error && (
          <div id="checkout-error" role="alert" tabIndex={-1} style={{
            background: '#fef2f2', border: '1px solid #fecaca', borderRadius: '10px',
            padding: '12px 16px', marginBottom: '18px', fontSize: '0.88rem', color: '#dc2626',
            display: 'flex', alignItems: 'center', gap: '10px',
          }}>
            <i className="fas fa-exclamation-triangle" style={{ fontSize: '16px', flexShrink: 0 }} />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handlePlaceOrder} noValidate>
          <fieldset disabled={loading} style={{ minWidth: 0, border: 0, padding: 0, margin: 0 }}>
          <div className="row g-3">

            {/* LEFT COLUMN — Delivery Form */}
            <div className="col-12 col-lg-7">
              <div style={{
                background: '#fff', borderRadius: '14px', padding: '22px',
                border: '1px solid #e2e8f0', boxShadow: '0 1px 4px rgba(0,0,0,0.03)',
              }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '18px', paddingBottom: '12px', borderBottom: '1px solid #f1f5f9' }}>
                  <h2 style={{ fontWeight: 800, fontSize: '1rem', color: '#0f172a', margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <i className="fas fa-truck-moving" style={{ color: 'var(--pd-primary, #ea580c)' }} />
                    Shipping & Delivery Details
                  </h2>
                  <span style={{ fontSize: '0.72rem', background: '#f0fdf4', color: '#166534', padding: '3px 8px', borderRadius: '20px', fontWeight: 700 }}>
                    Step 1 of 1
                  </span>
                </div>

                {/* Layer 1: Browser Saved Address Quick-Card */}
                <SavedAddressQuickCard
                  savedProfile={savedProfile}
                  isDismissed={isSavedCardDismissed}
                  onApply={applySavedProfile}
                  onDismiss={dismissSavedProfile}
                  isHydrated={isHydrated}
                  onForget={forgetProfile}
                />

                <div className="row g-3">
                  {/* Full Name */}
                  <div className="col-12">
                    <label htmlFor="checkout-fullName" style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>
                      Full Name <span style={{ color: '#ef4444' }}>*</span>
                    </label>
                    <input
                      id="checkout-fullName"
                      name="fullName"
                      autoComplete="name"
                      maxLength={120}
                      aria-invalid={errorField === "fullName" || undefined}
                      aria-describedby={errorField === "fullName" ? "checkout-error" : undefined}
                      type="text"
                      required
                      placeholder="e.g. Muhammad Ali"
                      value={formData.fullName}
                      onChange={e => updateField('fullName', e.target.value)}
                      style={{
                        width: '100%', border: '1.5px solid #cbd5e1', borderRadius: '8px',
                        padding: '11px 14px', fontSize: '16px',
                        color: '#0f172a', background: '#fff',
                      }}
                    />
                    {fieldError("fullName")}
                  </div>

                  {/* Phone Number */}
                  <div className="col-12">
                    <label htmlFor="checkout-phone" style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>
                      Mobile / WhatsApp Number <span style={{ color: '#ef4444' }}>*</span>
                    </label>
                    <div style={{ position: 'relative' }}>
                      <input
                      id="checkout-phone"
                      name="phone"
                      autoComplete="tel"
                      maxLength={25}
                      aria-invalid={errorField === "phone" || undefined}
                      aria-describedby={errorField === "phone" ? "checkout-error" : undefined}
                        type="tel"
                        required
                        placeholder="03001234567 or 03XX-XXXXXXX"
                        value={formData.phone}
                        onChange={e => updateField('phone', e.target.value)}
                        style={{
                          width: '100%', border: '1.5px solid #cbd5e1', borderRadius: '8px',
                          padding: '11px 14px 11px 42px', fontSize: '16px',
                          color: '#0f172a', background: '#fff',
                        }}
                      />
                      <i className="fab fa-whatsapp" style={{
                        position: 'absolute', left: '14px', top: '50%', transform: 'translateY(-50%)',
                        color: '#25D366', fontSize: '18px',
                      }} />
                    </div>
                    <span style={{ fontSize: '0.7rem', color: '#64748b', marginTop: '4px', display: 'block' }}>
                      Courier rider will call/WhatsApp on this number for delivery.
                    </span>
                    {fieldError("phone")}

                  </div>

                  {/* City Selector with Type-to-Search Filter */}
                  <div className="col-12 col-sm-6">
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>
                      City <span style={{ color: '#ef4444' }}>*</span>
                    </label>
                    <SearchableCitySelect
                      id="checkout-city"
                      label="Delivery city"
                      error={errorField === "city" ? error || undefined : undefined}
                      disabled={loading}
                      value={formData.city}
                      onChange={val => updateField('city', val)}
                      required
                      placeholder="Type or select city (e.g. Lahore, Karachi...)"
                      inputStyle={{ fontSize: '16px' }}
                    />
                    {fieldError("city")}
                  </div>

                  {/* Optional Email */}
                  <div className="col-12 col-sm-6">
                    <label htmlFor="checkout-email" style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>
                      Email Address <span style={{ color: '#94a3b8', fontWeight: 400 }}>(Optional)</span>
                    </label>
                    <input
                      id="checkout-email"
                      name="email"
                      autoComplete="email"
                      maxLength={254}
                      aria-invalid={errorField === "email" || undefined}
                      aria-describedby={errorField === "email" ? "checkout-error" : undefined}
                      type="email"
                      placeholder="For tracking updates"
                      value={formData.email}
                      onChange={e => updateField('email', e.target.value)}
                      style={{
                        width: '100%', border: '1.5px solid #cbd5e1', borderRadius: '8px',
                        padding: '11px 14px', fontSize: '16px',
                        color: '#0f172a', background: '#fff',
                      }}
                    />
                    {fieldError("email")}
                  </div>

                  {/* Street Delivery Address with Free GPS Picker & Predictive Dropdown */}
                  <AddressLocationPicker
                    address={formData.address}
                    onChangeAddress={val => updateField('address', val)}
                    selectedCity={formData.city}
                    onSelectCity={city => updateField('city', city)}
                    id="checkout-address"
                    invalid={errorField === 'address'}
                    required
                  />
                  {errorField === "address" && <div className="col-12 mt-1">{fieldError("address")}</div>}

                  {/* Order Notes */}
                  <div className="col-12">
                    <label htmlFor="checkout-orderNotes" style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: '#64748b', marginBottom: '4px' }}>
                      Special Delivery Instructions (Optional)
                    </label>
                    <input
                      id="checkout-orderNotes"
                      name="orderNotes"
                      autoComplete="off"
                      maxLength={500}
                      aria-invalid={errorField === "orderNotes" || undefined}
                      aria-describedby={errorField === "orderNotes" ? "checkout-error" : undefined}
                      type="text"
                      placeholder="e.g. Call before coming or leave with neighbor"
                      value={formData.orderNotes}
                      onChange={e => updateField('orderNotes', e.target.value)}
                      style={{
                        width: '100%', border: '1px solid #e2e8f0', borderRadius: '8px',
                        padding: '9px 12px', fontSize: '16px',
                        color: '#334155', background: '#f8fafc',
                      }}
                    />
                    {fieldError("orderNotes")}
                  </div>
                </div>

                <label className="d-flex align-items-start gap-2 mt-3 p-2 border rounded-3" style={{ cursor: 'pointer', fontSize: '0.82rem' }}>
                  <input type="checkbox" checked={rememberDelivery} onChange={event => setRememberDelivery(event.target.checked)}
                    style={{ width: 20, height: 20, flexShrink: 0 }} />
                  <span><strong>Remember delivery details on this device for 30 days</strong><br />
                    Optional: saved in this browser only after a successful website order. Leave unchecked on a shared device. Email and notes are not saved.</span>
                </label>

                {/* Step 2: Payment Method Selection */}
                <div style={{ marginTop: '22px', paddingTop: '18px', borderTop: '1px solid #e2e8f0' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px', flexWrap: 'wrap', gap: '6px' }}>
                    <label style={{ fontSize: '0.9rem', fontWeight: 800, color: '#0f172a', margin: 0, display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <i className="fas fa-wallet" style={{ color: '#ea580c' }} />
                      <span>Select Payment Method</span>
                    </label>
                    <span style={{ fontSize: '0.72rem', fontWeight: 800, color: '#15803d', background: '#dcfce7', padding: '3px 8px', borderRadius: '12px' }}>
                      Estimated Rs. 150 advance-payment discount
                    </span>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(200px, 100%), 1fr))', gap: '10px' }}>
                    {/* Option 1: Cash on Delivery */}
                    <label
                      style={{
                        border: paymentMethod === 'COD' ? '2px solid #ea580c' : '1.5px solid #cbd5e1',
                        background: paymentMethod === 'COD' ? '#fff7ed' : '#fff',
                        borderRadius: '10px',
                        padding: '12px 14px',
                        cursor: 'pointer',
                        transition: 'all 0.15s ease',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                        <input
                          type="radio"
                          name="paymentMethod"
                          value="COD"
                          checked={paymentMethod === 'COD'}
                          onChange={() => setPaymentMethod('COD')}
                          style={{ accentColor: '#ea580c', cursor: 'pointer' }}
                        />
                        <span style={{ fontSize: '0.88rem', fontWeight: 800, color: '#0f172a' }}>
                          Cash on Delivery (COD)
                        </span>
                      </div>
                      <p style={{ margin: 0, fontSize: '0.73rem', color: '#64748b', paddingLeft: '22px' }}>
                        Standard dispatch. Pay cash when courier rider reaches your doorstep.
                      </p>
                    </label>

                    {/* Option 2: JazzCash */}
                    <label
                      style={{
                        border: paymentMethod === 'JazzCash' ? '2px solid #16a34a' : '1.5px solid #cbd5e1',
                        background: paymentMethod === 'JazzCash' ? '#f0fdf4' : '#fff',
                        borderRadius: '10px',
                        padding: '12px 14px',
                        cursor: 'pointer',
                        transition: 'all 0.15s ease',
                        position: 'relative',
                      }}
                    >
                      <span style={{
                        position: 'absolute',
                        top: '-9px',
                        right: '8px',
                        background: '#16a34a',
                        color: '#fff',
                        fontSize: '0.64rem',
                        fontWeight: 800,
                        padding: '2px 7px',
                        borderRadius: '4px',
                        letterSpacing: '0.3px',
                      }}>
                        ADVANCE
                      </span>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                        <input
                          type="radio"
                          name="paymentMethod"
                          value="JazzCash"
                          checked={paymentMethod === 'JazzCash'}
                          onChange={() => setPaymentMethod('JazzCash')}
                          style={{ accentColor: '#16a34a', cursor: 'pointer' }}
                        />
                        <span style={{ fontSize: '0.88rem', fontWeight: 800, color: '#0f172a' }}>
                          JazzCash (Online)
                        </span>
                      </div>
                      <p style={{ margin: 0, fontSize: '0.73rem', color: '#15803d', fontWeight: 600, paddingLeft: '22px' }}>
                        Advance transfer; confirm final discount and amount.
                      </p>
                    </label>

                    {/* Option 3: Easypaisa */}
                    <label
                      style={{
                        border: paymentMethod === 'Easypaisa' ? '2px solid #16a34a' : '1.5px solid #cbd5e1',
                        background: paymentMethod === 'Easypaisa' ? '#f0fdf4' : '#fff',
                        borderRadius: '10px',
                        padding: '12px 14px',
                        cursor: 'pointer',
                        transition: 'all 0.15s ease',
                        position: 'relative',
                      }}
                    >
                      <span style={{
                        position: 'absolute',
                        top: '-9px',
                        right: '8px',
                        background: '#16a34a',
                        color: '#fff',
                        fontSize: '0.64rem',
                        fontWeight: 800,
                        padding: '2px 7px',
                        borderRadius: '4px',
                        letterSpacing: '0.3px',
                      }}>
                        ADVANCE
                      </span>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                        <input
                          type="radio"
                          name="paymentMethod"
                          value="Easypaisa"
                          checked={paymentMethod === 'Easypaisa'}
                          onChange={() => setPaymentMethod('Easypaisa')}
                          style={{ accentColor: '#16a34a', cursor: 'pointer' }}
                        />
                        <span style={{ fontSize: '0.88rem', fontWeight: 800, color: '#0f172a' }}>
                          Easypaisa (Online)
                        </span>
                      </div>
                      <p style={{ margin: 0, fontSize: '0.73rem', color: '#15803d', fontWeight: 600, paddingLeft: '22px' }}>
                        Advance transfer; confirm final discount and amount.
                      </p>
                    </label>
                  </div>

                  {/* Online Account Transfer Box (Shown when JazzCash or Easypaisa is selected) */}
                  {paymentMethod !== 'COD' && (
                    <div style={{
                      marginTop: '12px',
                      background: '#f8fafc',
                      border: '1.5px dashed #86efac',
                      borderRadius: '10px',
                      padding: '12px 16px',
                    }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px', flexWrap: 'wrap', gap: '6px' }}>
                        <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#0f172a' }}>
                          📲 Official {paymentMethod} Account Details:
                        </span>
                        <span style={{ fontSize: '0.7rem', fontWeight: 800, color: '#15803d', background: '#dcfce7', padding: '2px 8px', borderRadius: '4px' }}>
                          Manual verification
                        </span>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: '#fff', padding: '10px 14px', borderRadius: '8px', border: '1px solid #e2e8f0', flexWrap: 'wrap', gap: '8px' }}>
                        <div>
                          <div style={{ fontSize: '0.74rem', color: '#64748b' }}>Account Title: <strong style={{ color: '#0f172a' }}>Adil Ali Shah</strong></div>
                          <div style={{ fontSize: '1rem', fontWeight: 900, color: '#0f172a', letterSpacing: '0.5px' }}>
                            0318-5205667
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleCopyAccount('03185205667', paymentMethod)}
                          style={{
                            border: 'none',
                            background: copiedAccount === paymentMethod ? '#16a34a' : '#0f172a',
                            color: '#fff',
                            borderRadius: '6px',
                            padding: '6px 12px',
                            fontSize: '0.76rem',
                            fontWeight: 700,
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '6px',
                          }}
                        >
                          <i className={copiedAccount === paymentMethod ? 'fas fa-check' : 'fas fa-copy'} />
                          <span>{copiedAccount === paymentMethod ? 'Copied!' : copiedAccount === 'unavailable' ? 'Select number to copy' : 'Copy Number'}</span>
                        </button>
                      </div>

                      <p style={{ margin: '8px 0 0', fontSize: '0.72rem', color: '#64748b', lineHeight: 1.4 }}>
                        ℹ️ Place your order first. Confirm the final amount on the order confirmation before transferring. Share your payment receipt or transaction ID on WhatsApp for verification.
                      </p>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* RIGHT COLUMN — Order Summary & Action */}
            <div className="col-12 col-lg-5">
              <div id="checkout-summary" style={{ scrollMarginTop: 100,
                background: '#fff', borderRadius: '14px', padding: '20px',
                border: '1px solid #e2e8f0', boxShadow: '0 1px 4px rgba(0,0,0,0.03)',
                position: 'sticky', top: '80px',
              }}>
                <h3 style={{ fontWeight: 800, fontSize: '0.98rem', color: '#0f172a', marginBottom: '14px', paddingBottom: '10px', borderBottom: '1px solid #f1f5f9' }}>
                  Order Summary ({cart.reduce((count, item) => count + item.quantity, 0)} items)
                </h3>

                {/* Items List */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '16px', maxHeight: '300px', overflowY: 'auto', paddingRight: '2px' }}>
                  {cart.map(item => {
                    const price = item.variant ? item.variant.price : item.product.price;
                    const variantId = item.variant?._id || '';
                    const prod = item.product;
                    const productId = prod._id ? prod._id.toString() : (prod as any).slug || '';
                    const rawStock = item.variant !== undefined ? item.variant.stock : prod.stock;
                    const isStockEnforced = typeof rawStock === 'number' && rawStock > 0;
                    const isMaxStockReached = isStockEnforced && item.quantity >= rawStock;

                    return (
                      <div
                        key={`${productId}_${variantId}`}
                        style={{
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '6px',
                          padding: '8px 10px',
                          background: '#f8fafc',
                          borderRadius: '8px',
                          border: '1px solid #f1f5f9',
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
                          <span style={{ color: '#1e293b', fontWeight: 600, fontSize: '0.84rem', lineHeight: '1.3' }}>
                            {prod.name}
                            {item.variant && (
                              <span style={{ color: '#64748b', fontSize: '0.75rem', marginLeft: '4px' }}>
                                ({item.variant.name})
                              </span>
                            )}
                          </span>
                          <span style={{ fontWeight: 700, color: '#0f172a', fontSize: '0.86rem', flexShrink: 0 }}>
                            Rs. {(price * item.quantity).toLocaleString()}
                          </span>
                        </div>

                        {/* Quantity Stepper & Actions */}
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '2px' }}>
                          <span style={{ fontSize: '0.74rem', color: '#64748b' }}>
                            Rs. {price.toLocaleString()} each
                          </span>

                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <div style={{
                              display: 'flex', alignItems: 'center',
                              border: '1px solid #cbd5e1', borderRadius: '6px',
                              background: '#fff', overflow: 'hidden',
                            }}>
                              <button
                                type="button"
                                onClick={() => updateQuantity(productId, item.quantity - 1, variantId)}
                                disabled={item.quantity <= 1}
                                aria-label="Decrease quantity"
                                style={{
                                  width: '44px', height: '44px', minWidth: '44px', minHeight: '44px',
                                  border: 'none', background: '#f1f5f9',
                                  cursor: item.quantity <= 1 ? 'not-allowed' : 'pointer',
                                  fontSize: '1rem', color: item.quantity <= 1 ? '#94a3b8' : '#1e293b',
                                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                                  fontWeight: 700, touchAction: 'manipulation',
                                  userSelect: 'none',
                                }}
                              >
                                −
                              </button>
                              <span style={{
                                width: '32px', textAlign: 'center',
                                fontSize: '0.84rem', fontWeight: 700, color: '#0f172a',
                                userSelect: 'none',
                              }}>
                                {item.quantity}
                              </span>
                              <button
                                type="button"
                                onClick={() => updateQuantity(productId, item.quantity + 1, variantId)}
                                disabled={isMaxStockReached}
                                aria-label="Increase quantity"
                                style={{
                                  width: '44px', height: '44px', minWidth: '44px', minHeight: '44px',
                                  border: 'none', background: '#f1f5f9',
                                  cursor: isMaxStockReached ? 'not-allowed' : 'pointer',
                                  fontSize: '1rem', color: isMaxStockReached ? '#94a3b8' : '#1e293b',
                                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                                  fontWeight: 700, touchAction: 'manipulation',
                                  userSelect: 'none',
                                }}
                              >
                                +
                              </button>
                            </div>

                            <button
                              type="button"
                              onClick={() => removeFromCart(productId, variantId)}
                              aria-label="Remove item"
                              title="Remove item"
                              style={{
                                border: 'none', background: 'transparent',
                                color: '#94a3b8', cursor: 'pointer',
                                padding: '10px', minHeight: '44px', minWidth: '36px', display: 'flex', alignItems: 'center', justifyContent: 'center',
                                touchAction: 'manipulation',
                              }}
                              onMouseEnter={(e) => (e.currentTarget.style.color = '#ef4444')}
                              onMouseLeave={(e) => (e.currentTarget.style.color = '#94a3b8')}
                            >
                              <i className="fas fa-trash-alt" style={{ fontSize: '13px' }} />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div style={{ height: '1px', background: '#f1f5f9', marginBottom: '14px' }} />

                {/* Pricing Calculation */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '16px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.86rem', color: '#64748b' }}>
                    <span>Subtotal</span>
                    <span style={{ fontWeight: 600, color: '#0f172a' }}>Rs. {cartTotal.toLocaleString()}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', fontSize: '0.86rem', color: '#64748b' }}>
                    <div>
                      <span>Estimated delivery</span>
                      {formData.city ? (
                        <div style={{ fontSize: '0.72rem', color: '#64748b', marginTop: '2px' }}>
                          <span style={{ fontWeight: 600, color: '#334155' }}>{shippingInfo.zone}</span> • {shippingInfo.courier} (estimated {shippingInfo.deliveryTime})
                        </div>
                      ) : (
                        <div style={{ fontSize: '0.72rem', color: '#94a3b8', marginTop: '2px' }}>
                          Select your city to calculate courier fee
                        </div>
                      )}
                    </div>
                    {formData.city ? (
                      shippingFee === 0 ? (
                        <span style={{ fontWeight: 800, color: '#16a34a', whiteSpace: 'nowrap' }}>
                          {shippingInfo.discountApplied ? (
                            <>
                              <span style={{ textDecoration: 'line-through', color: '#94a3b8', fontSize: '0.78rem', marginRight: '5px' }}>
                                Rs. {shippingInfo.originalRate}
                              </span>
                              FREE
                            </>
                          ) : (
                            'FREE (estimated)'
                          )}
                        </span>
                      ) : (
                        <div style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                          {shippingInfo.discountApplied && (
                            <span style={{ textDecoration: 'line-through', color: '#94a3b8', fontSize: '0.78rem', marginRight: '6px' }}>
                              Rs. {shippingInfo.originalRate}
                            </span>
                          )}
                          <span style={{ fontWeight: 800, color: shippingInfo.discountApplied ? '#16a34a' : '#0f172a' }}>
                            Rs. {shippingFee.toLocaleString()}
                          </span>
                        </div>
                      )
                    ) : (
                      <span style={{ fontWeight: 600, color: '#94a3b8', fontSize: '0.8rem', whiteSpace: 'nowrap' }}>--</span>
                    )}
                  </div>

                  {/* Delivery Promotion Banner (Discount Applied or Progress Upsell) */}
                  {hasCity && shippingInfo.discountMessage && (
                    <div style={{
                      fontSize: '0.73rem',
                      padding: '6px 10px',
                      borderRadius: '6px',
                      fontWeight: 600,
                      background: shippingInfo.discountApplied ? '#f0fdf4' : '#eff6ff',
                      color: shippingInfo.discountApplied ? '#15803d' : '#1d4ed8',
                      border: `1px solid ${shippingInfo.discountApplied ? '#bbf7d0' : '#bfdbfe'}`,
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px',
                    }}>
                      <i className={shippingInfo.discountApplied ? 'fas fa-check-circle' : 'fas fa-info-circle'} />
                      <span>Estimate: {shippingInfo.discountMessage}</span>
                    </div>
                  )}

                  {/* Online Advance Discount Row */}
                  {hasCity && onlineDiscount > 0 && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.86rem', color: '#16a34a', fontWeight: 700 }}>
                      <span>Estimated advance discount ({paymentMethod})</span>
                      <span>- Rs. {onlineDiscount.toLocaleString()}</span>
                    </div>
                  )}

                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '1.1rem', paddingTop: '10px', borderTop: '1px solid #f1f5f9' }}>
                    <span style={{ fontWeight: 800, color: '#0f172a' }}>{hasCity ? 'Estimated total' : 'Subtotal before delivery'}</span>
                    <span style={{ fontWeight: 900, color: 'var(--pd-primary, #ea580c)' }}>
                      Rs. {(hasCity ? grandTotal : cartTotal).toLocaleString()}
                    </span>
                  </div>
                </div>

                <p className="small text-muted mb-3">The site validates stock, current prices, delivery fees and applicable discounts when you submit. See the confirmed amount on your order confirmation.</p>

                {/* Payment Confidence Box */}
                <div style={{
                  background: paymentMethod === 'COD' ? '#f0fdf4' : '#eff6ff',
                  border: `1px solid ${paymentMethod === 'COD' ? '#bbf7d0' : '#bfdbfe'}`,
                  borderRadius: '8px',
                  padding: '10px 12px', marginBottom: '16px', fontSize: '0.78rem',
                  color: paymentMethod === 'COD' ? '#166534' : '#1e40af',
                  display: 'flex', alignItems: 'center', gap: '8px',
                }}>
                  <i className={paymentMethod === 'COD' ? 'fas fa-hand-holding-usd' : 'fas fa-bolt'} style={{ fontSize: '18px', flexShrink: 0, color: paymentMethod === 'COD' ? '#16a34a' : '#2563eb' }} />
                  <div>
                    <strong>{paymentMethod === 'COD' ? 'Cash on Delivery (COD)' : `Advance transfer (${paymentMethod})`}</strong>
                    <div style={{ fontSize: '0.7rem', color: paymentMethod === 'COD' ? '#15803d' : '#3b82f6' }}>
                      {paymentMethod === 'COD'
                        ? 'Pay with cash only when your parcel reaches your doorstep.'
                        : 'Share your payment receipt for verification after placing the order.'}
                    </div>
                  </div>
                </div>

                {/* Primary Button */}
                <button
                  type="submit"
                  disabled={loading}
                  style={{
                    border: 'none',
                    borderRadius: '10px',
                    padding: '14px',
                    fontWeight: 800,
                    fontSize: '1rem',
                    width: '100%',
                    cursor: loading ? 'not-allowed' : 'pointer',
                    opacity: loading ? 0.85 : 1,
                    background: paymentMethod === 'COD'
                      ? 'linear-gradient(135deg, #ea580c, #c2410c)'
                      : 'linear-gradient(135deg, #16a34a, #15803d)',
                    color: '#fff',
                    boxShadow: paymentMethod === 'COD'
                      ? '0 4px 16px rgba(234,88,12,0.35)'
                      : '0 4px 16px rgba(22,163,74,0.35)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '8px',
                    marginBottom: '10px',
                  }}
                >
                  {loading ? (
                    <>
                      <span className="spinner-border spinner-border-sm" />
                      <span>Placing Your Order…</span>
                    </>
                  ) : paymentMethod === 'COD' ? (
                    <>
                      <i className="fas fa-check-circle" />
                      <span>Place order · Pay on delivery</span>
                    </>
                  ) : (
                    <>
                      <i className="fas fa-bolt" />
                      <span>Place order · {paymentMethod}</span>
                    </>
                  )}
                </button>

                {/* Secondary Button: Order via WhatsApp */}
                <button
                  type="button"
                  onClick={handleOrderViaWhatsApp}
                  disabled={loading}
                  style={{
                    border: 'none',
                    borderRadius: '10px',
                    padding: '12px',
                    fontWeight: 700,
                    fontSize: '0.88rem',
                    width: '100%',
                    cursor: 'pointer',
                    background: '#25D366',
                    color: '#fff',
                    boxShadow: '0 3px 12px rgba(37,211,102,0.25)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '8px',
                  }}
                >
                  <i className="fab fa-whatsapp" style={{ fontSize: '18px' }} />
                  <span>
                    {paymentMethod === 'COD'
                      ? 'Review order on WhatsApp'
                      : 'Ask about ordering on WhatsApp'}
                  </span>
                </button>

                <p className="small text-muted mt-2 mb-0">Opens a draft message with cart and estimated price details, not your personal details. Send it and confirm delivery details in WhatsApp. It does not create a website order.</p>

                {/* Policy links, without inventing terms */}
                <div style={{
                  display: 'flex', flexWrap: 'wrap', gap: '12px', justifyContent: 'space-around', marginTop: '16px',
                  paddingTop: '12px', borderTop: '1px solid #f1f5f9', fontSize: '0.7rem', color: '#64748b',
                }}>
                  <Link href="/return-policy">7-day return policy</Link>
                  <Link href="/shipping-policy">Shipping policy</Link>
                  <Link href="/privacy-policy">Privacy policy</Link>
                </div>

              </div>
            </div>

          </div>
          </fieldset>
        </form>

      </div>
    </div>
  );
}
