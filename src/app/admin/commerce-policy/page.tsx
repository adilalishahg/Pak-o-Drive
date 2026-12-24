'use client';

import React, { useState } from 'react';
import { useAdminCommercePolicy } from '@/hooks/useAdminCommercePolicy';

export default function AdminCommercePolicyPage() {
  const {
    active,
    activeSource,
    draft,
    loading,
    saving,
    activating,
    dirty,
    error,
    message,
    updateZoneField,
    updatePaymentDiscount,
    updateReturnPolicy,
    updateCodVerification,
    saveDraft,
    activateDraft,
  } = useAdminCommercePolicy();

  const [confirmOpen, setConfirmOpen] = useState(false);

  if (loading) {
    return (
      <div className="p-4">
        <p className="text-muted mb-0">Loading commerce policy configuration…</p>
      </div>
    );
  }

  if (!draft) {
    return (
      <div className="p-4">
        <div className="alert alert-danger mb-0">{error || 'Unable to load policy configuration.'}</div>
      </div>
    );
  }

  return (
    <div className="container-fluid py-3" style={{ maxWidth: '1080px' }}>
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-4">
        <div>
          <h1 className="h4 fw-bold mb-1 text-dark">Commerce Policy &amp; Shipping</h1>
          <p className="text-muted small mb-0">
            Active source:{' '}
            <strong>
              {activeSource === 'active_policy'
                ? `Active Policy v${active?.version ?? 1}`
                : 'Legacy Fallback (Existing Production Rules)'}
            </strong>
            {' · '}Changes save to Draft first and never affect checkout until activated.
          </p>
        </div>
        <div className="d-flex gap-2">
          <button
            type="button"
            className="btn btn-outline-dark btn-sm px-3"
            onClick={() => void saveDraft()}
            disabled={saving || !dirty}
          >
            {saving ? 'Saving…' : 'Save Draft'}
          </button>
          <button
            type="button"
            className="btn btn-dark btn-sm px-3"
            onClick={() => setConfirmOpen(true)}
            disabled={activating || dirty}
            title={dirty ? 'Save draft changes before activating' : 'Promote draft to active policy'}
          >
            {activating ? 'Activating…' : 'Activate Draft'}
          </button>
        </div>
      </div>

      {error && (
        <div className="alert alert-danger py-2 small" role="alert">
          {error}
        </div>
      )}
      {message && (
        <div className="alert alert-success py-2 small" role="status">
          {message}
        </div>
      )}

      {/* Shipping Zones */}
      <section className="card border shadow-sm mb-4">
        <div className="card-header bg-white py-3">
          <h2 className="h6 fw-bold mb-0 text-dark">Shipping Zones (Draft Configuration)</h2>
        </div>
        <div className="card-body p-0">
          <div className="table-responsive">
            <table className="table table-hover align-middle mb-0 small">
              <thead className="table-light">
                <tr>
                  <th>Zone</th>
                  <th>Standard Fee (PKR)</th>
                  <th>Free Threshold (PKR)</th>
                  <th>Delivery Estimate</th>
                  <th>COD</th>
                  <th>Free Eligible</th>
                  <th>Active</th>
                </tr>
              </thead>
              <tbody>
                {draft.shippingZones.map((zone) => (
                  <tr key={zone.id}>
                    <td className="fw-semibold">{zone.name}</td>
                    <td>
                      <input
                        type="number"
                        min={0}
                        aria-label={`${zone.name} standard fee`}
                        className="form-control form-control-sm"
                        style={{ width: '110px' }}
                        value={zone.standardFee}
                        onChange={(e) =>
                          updateZoneField(zone.id, 'standardFee', Math.max(0, Number(e.target.value) || 0))
                        }
                      />
                    </td>
                    <td>
                      <input
                        type="number"
                        min={0}
                        aria-label={`${zone.name} free delivery threshold`}
                        className="form-control form-control-sm"
                        style={{ width: '120px' }}
                        value={zone.freeDeliveryThreshold ?? ''}
                        placeholder="None"
                        onChange={(e) =>
                          updateZoneField(
                            zone.id,
                            'freeDeliveryThreshold',
                            e.target.value === '' ? null : Math.max(0, Number(e.target.value) || 0)
                          )
                        }
                      />
                    </td>
                    <td>
                      <input
                        type="text"
                        aria-label={`${zone.name} delivery estimate`}
                        className="form-control form-control-sm"
                        style={{ width: '170px' }}
                        value={zone.deliveryEstimate}
                        onChange={(e) => updateZoneField(zone.id, 'deliveryEstimate', e.target.value)}
                      />
                    </td>
                    <td>
                      <input
                        type="checkbox"
                        className="form-check-input"
                        aria-label={`${zone.name} COD available`}
                        checked={zone.codAvailable}
                        onChange={(e) => updateZoneField(zone.id, 'codAvailable', e.target.checked)}
                      />
                    </td>
                    <td>
                      <input
                        type="checkbox"
                        className="form-check-input"
                        aria-label={`${zone.name} free delivery eligible`}
                        checked={zone.freeDeliveryEligible}
                        onChange={(e) => updateZoneField(zone.id, 'freeDeliveryEligible', e.target.checked)}
                      />
                    </td>
                    <td>
                      <input
                        type="checkbox"
                        className="form-check-input"
                        aria-label={`${zone.name} active`}
                        checked={zone.isActive}
                        onChange={(e) => updateZoneField(zone.id, 'isActive', e.target.checked)}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Online Payment Discounts */}
      <section className="card border shadow-sm mb-4">
        <div className="card-header bg-white py-3">
          <h2 className="h6 fw-bold mb-0 text-dark">Online Payment Discounts (Never applies to COD)</h2>
        </div>
        <div className="card-body">
          {draft.paymentDiscounts.map((rule) => (
            <div key={rule.id} className="row g-3 align-items-end">
              <div className="col-12 col-md-3">
                <div className="form-check mb-2">
                  <input
                    id={`discount-enabled-${rule.id}`}
                    type="checkbox"
                    className="form-check-input"
                    checked={rule.enabled}
                    onChange={(e) => updatePaymentDiscount(rule.id, { enabled: e.target.checked })}
                  />
                  <label className="form-check-label fw-semibold small" htmlFor={`discount-enabled-${rule.id}`}>
                    {rule.label}
                  </label>
                </div>
              </div>
              <div className="col-6 col-md-2">
                <label className="form-label small mb-1" htmlFor={`discount-type-${rule.id}`}>
                  Type
                </label>
                <select
                  id={`discount-type-${rule.id}`}
                  className="form-select form-select-sm"
                  value={rule.type}
                  onChange={(e) =>
                    updatePaymentDiscount(rule.id, { type: e.target.value as 'fixed' | 'percent' })
                  }
                >
                  <option value="fixed">Fixed (PKR)</option>
                  <option value="percent">Percent (%)</option>
                </select>
              </div>
              <div className="col-6 col-md-2">
                <label className="form-label small mb-1" htmlFor={`discount-val-${rule.id}`}>
                  Value
                </label>
                <input
                  id={`discount-val-${rule.id}`}
                  type="number"
                  min={0}
                  className="form-control form-control-sm"
                  value={rule.value}
                  onChange={(e) =>
                    updatePaymentDiscount(rule.id, { value: Math.max(0, Number(e.target.value) || 0) })
                  }
                />
              </div>
              <div className="col-6 col-md-2">
                <label className="form-label small mb-1" htmlFor={`discount-min-${rule.id}`}>
                  Min Order (PKR)
                </label>
                <input
                  id={`discount-min-${rule.id}`}
                  type="number"
                  min={0}
                  className="form-control form-control-sm"
                  value={rule.minOrderValue}
                  onChange={(e) =>
                    updatePaymentDiscount(rule.id, {
                      minOrderValue: Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                />
              </div>
              <div className="col-6 col-md-3">
                <label className="form-label small mb-1" htmlFor={`discount-max-${rule.id}`}>
                  Max Cap (PKR)
                </label>
                <input
                  id={`discount-max-${rule.id}`}
                  type="number"
                  min={0}
                  placeholder="No cap"
                  className="form-control form-control-sm"
                  value={rule.maxDiscount ?? ''}
                  onChange={(e) =>
                    updatePaymentDiscount(rule.id, {
                      maxDiscount: e.target.value === '' ? null : Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                />
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Return & High-Value COD Confirmation */}
      <div className="row g-4">
        <div className="col-12 col-md-6">
          <section className="card border shadow-sm h-100">
            <div className="card-header bg-white py-3">
              <h2 className="h6 fw-bold mb-0 text-dark">Return &amp; Replacement Policy</h2>
            </div>
            <div className="card-body">
              <div className="mb-3">
                <label className="form-label small mb-1" htmlFor="return-window-days">
                  Request Window (Days)
                </label>
                <input
                  id="return-window-days"
                  type="number"
                  min={0}
                  max={60}
                  className="form-control form-control-sm"
                  style={{ width: '120px' }}
                  value={draft.returnPolicy.windowDays}
                  onChange={(e) =>
                    updateReturnPolicy({ windowDays: Math.max(0, Math.min(60, Number(e.target.value) || 0)) })
                  }
                />
              </div>
              <div className="mb-3">
                <label className="form-label small mb-1" htmlFor="return-summary">
                  Customer-Facing Summary
                </label>
                <textarea
                  id="return-summary"
                  rows={3}
                  className="form-control form-control-sm"
                  value={draft.returnPolicy.summary}
                  onChange={(e) => updateReturnPolicy({ summary: e.target.value })}
                />
              </div>
              <div className="form-check">
                <input
                  id="return-evidence"
                  type="checkbox"
                  className="form-check-input"
                  checked={draft.returnPolicy.requiresEvidence}
                  onChange={(e) => updateReturnPolicy({ requiresEvidence: e.target.checked })}
                />
                <label className="form-check-label small" htmlFor="return-evidence">
                  Require photo/video evidence for damaged or defective claims
                </label>
              </div>
            </div>
          </section>
        </div>

        <div className="col-12 col-md-6">
          <section className="card border shadow-sm h-100">
            <div className="card-header bg-white py-3">
              <h2 className="h6 fw-bold mb-0 text-dark">High-Value COD Manual Confirmation</h2>
            </div>
            <div className="card-body">
              <div className="form-check mb-3">
                <input
                  id="cod-verify-enabled"
                  type="checkbox"
                  className="form-check-input"
                  checked={draft.codVerification.enabled}
                  onChange={(e) => updateCodVerification({ enabled: e.target.checked })}
                />
                <label className="form-check-label small fw-semibold" htmlFor="cod-verify-enabled">
                  Flag high-value COD orders for manual phone/WhatsApp confirmation
                </label>
              </div>
              <div className="mb-2">
                <label className="form-label small mb-1" htmlFor="cod-threshold">
                  Threshold Amount (PKR)
                </label>
                <input
                  id="cod-threshold"
                  type="number"
                  min={0}
                  className="form-control form-control-sm"
                  style={{ width: '160px' }}
                  value={draft.codVerification.thresholdAmount}
                  onChange={(e) =>
                    updateCodVerification({ thresholdAmount: Math.max(0, Number(e.target.value) || 0) })
                  }
                />
              </div>
              <p className="text-muted small mb-0">
                Orders above this amount remain placed as Pending Confirmation and are never auto-cancelled.
              </p>
            </div>
          </section>
        </div>
      </div>

      {/* Custom accessible activation confirmation dialog (zero native confirm()) */}
      {confirmOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="activate-policy-title"
          className="position-fixed top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center"
          style={{ background: 'rgba(15, 23, 42, 0.55)', zIndex: 1100 }}
        >
          <div className="bg-white rounded-3 border shadow-lg p-4" style={{ maxWidth: '420px', width: '92%' }}>
            <h3 id="activate-policy-title" className="h6 fw-bold mb-2 text-dark">
              Activate Draft Commerce Policy?
            </h3>
            <p className="small text-muted mb-3">
              This will replace live shipping charges, payment discounts, return policy settings, and COD
              thresholds for all <strong>new</strong> orders. Historical orders remain unchanged.
            </p>
            <div className="d-flex justify-content-end gap-2">
              <button
                type="button"
                className="btn btn-outline-secondary btn-sm"
                onClick={() => setConfirmOpen(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-dark btn-sm"
                onClick={() => {
                  setConfirmOpen(false);
                  void activateDraft();
                }}
              >
                Confirm Activation
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
