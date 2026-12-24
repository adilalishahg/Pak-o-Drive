'use client';

import { useCallback, useEffect, useState } from 'react';
import type { PolicySnapshot } from '@/lib/commerce/policyCalculator';

export function useAdminCommercePolicy() {
  const [active, setActive] = useState<PolicySnapshot | null>(null);
  const [activeSource, setActiveSource] = useState<'active_policy' | 'legacy_fallback'>('legacy_fallback');
  const [draft, setDraft] = useState<PolicySnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [activating, setActivating] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/commerce-policy', { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Failed to load commerce policy.');
      }
      setActive(json.active);
      setActiveSource(json.activeSource || 'legacy_fallback');
      setDraft(json.draft);
      setDirty(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load commerce policy.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let activeFlag = true;
    fetch('/api/admin/commerce-policy', { cache: 'no-store' })
      .then((res) => res.json().then((json) => ({ ok: res.ok, json })))
      .then(({ ok, json }) => {
        if (!activeFlag) return;
        if (!ok || !json.success) {
          setError(json?.error || 'Failed to load commerce policy.');
          return;
        }
        setActive(json.active);
        setActiveSource(json.activeSource || 'legacy_fallback');
        setDraft(json.draft);
        setDirty(false);
      })
      .catch((err) => {
        if (!activeFlag) return;
        setError(err instanceof Error ? err.message : 'Failed to load commerce policy.');
      })
      .finally(() => {
        if (activeFlag) setLoading(false);
      });
    return () => {
      activeFlag = false;
    };
  }, []);

  const updateZoneField = (
    zoneId: string,
    field: 'standardFee' | 'freeDeliveryThreshold' | 'remoteSurcharge' | 'deliveryEstimate' | 'isActive' | 'codAvailable' | 'freeDeliveryEligible',
    value: string | number | boolean | null
  ) => {
    setDraft((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        shippingZones: prev.shippingZones.map((z) => (z.id === zoneId ? { ...z, [field]: value } : z)),
      };
    });
    setDirty(true);
    setMessage(null);
  };

  const updatePaymentDiscount = (
    ruleId: string,
    patch: Partial<PolicySnapshot['paymentDiscounts'][number]>
  ) => {
    setDraft((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        paymentDiscounts: prev.paymentDiscounts.map((r) => (r.id === ruleId ? { ...r, ...patch } : r)),
      };
    });
    setDirty(true);
    setMessage(null);
  };

  const updateReturnPolicy = (patch: Partial<PolicySnapshot['returnPolicy']>) => {
    setDraft((prev) => (prev ? { ...prev, returnPolicy: { ...prev.returnPolicy, ...patch } } : prev));
    setDirty(true);
    setMessage(null);
  };

  const updateCodVerification = (patch: Partial<PolicySnapshot['codVerification']>) => {
    setDraft((prev) => (prev ? { ...prev, codVerification: { ...prev.codVerification, ...patch } } : prev));
    setDirty(true);
    setMessage(null);
  };

  const saveDraft = async () => {
    if (!draft) return;
    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch('/api/admin/commerce-policy', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          shippingZones: draft.shippingZones,
          defaultShippingFee: draft.defaultShippingFee,
          defaultFreeThreshold: draft.defaultFreeThreshold,
          defaultDeliveryEstimate: draft.defaultDeliveryEstimate,
          paymentDiscounts: draft.paymentDiscounts,
          returnPolicy: draft.returnPolicy,
          codVerification: draft.codVerification,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Failed to save draft policy.');
      }
      setDraft(json.data);
      setDirty(false);
      setMessage('Draft saved. Live checkout remains unchanged until you activate this draft.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save draft policy.');
    } finally {
      setSaving(false);
    }
  };

  const activateDraft = async () => {
    setActivating(true);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch('/api/admin/commerce-policy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirmActivation: true }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Failed to activate policy.');
      }
      setActive(json.data);
      setActiveSource('active_policy');
      setMessage(`Policy v${json.data.version} is now active.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to activate policy.');
    } finally {
      setActivating(false);
    }
  };

  return {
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
    reload: load,
  };
}
