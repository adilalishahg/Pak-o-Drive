'use client';

import type { SavedDeliveryProfile } from '@/lib/commerce/savedDeliveryProfile';

interface SavedAddressQuickCardProps {
  savedProfile: SavedDeliveryProfile | null;
  isDismissed: boolean;
  onApply: () => void;
  onDismiss: () => void;
  onForget: () => void;
  isHydrated: boolean;
}

export function SavedAddressQuickCard({ savedProfile, isDismissed, onApply, onDismiss, onForget, isHydrated }: SavedAddressQuickCardProps) {
  if (!isHydrated || !savedProfile) return null;

  return (
    <div className="mb-3 p-3 border rounded-3" style={{ background: '#fff7ed', borderColor: '#fed7aa', color: '#334155' }}>
      <p className="mb-2 fw-semibold" style={{ fontSize: '0.85rem' }}>
        Delivery details saved on this browser
      </p>
      {!isDismissed && (
        <p className="mb-2" style={{ fontSize: '0.78rem' }}>
          Use your saved details only if they belong to you. You can edit them before ordering.
        </p>
      )}
      <div className="d-flex flex-wrap align-items-center gap-2">
        <button type="button" onClick={onApply} className="btn btn-sm btn-outline-primary" style={{ minHeight: 44 }}>
          Use saved details
        </button>
        {!isDismissed && <button type="button" onClick={onDismiss} className="btn btn-sm btn-outline-secondary" style={{ minHeight: 44 }}>Enter manually</button>}
        <button type="button" onClick={onForget} className="btn btn-sm btn-link text-danger" style={{ minHeight: 44 }}>
          Forget saved details
        </button>
      </div>
    </div>
  );
}
