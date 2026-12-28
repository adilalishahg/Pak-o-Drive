/** Browser-local, explicitly opted-in delivery details; never stores notes, email, payment or analytics data. */
export const SAVED_DELIVERY_PROFILE_KEY = 'pakodrive_saved_profile';
export const SAVED_DELIVERY_PROFILE_TTL = 30 * 24 * 60 * 60 * 1000;

export interface SavedDeliveryProfile {
  fullName: string;
  phone: string;
  city: string;
  address: string;
}

type ProfileStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
const fields = ['fullName', 'phone', 'city', 'address'] as const;
const maxLengths = { fullName:120, phone:25, city:100, address:500 } as const;
const minLengths = { fullName:2, phone:10, city:2, address:5 } as const;

function sanitize(value: unknown): SavedDeliveryProfile | null {
  if (!value || typeof value !== 'object') return null;
  const input = value as Record<string, unknown>;
  const result: Partial<SavedDeliveryProfile> = {};
  for (const key of fields) {
    const text = typeof input[key] === 'string' ? input[key].trim() : '';
    if (text.length < minLengths[key] || text.length > maxLengths[key]) return null;
    result[key] = text;
  }
  return result as SavedDeliveryProfile;
}

export function forgetSavedDeliveryProfile(storage: ProfileStorage): boolean {
  try { storage.removeItem(SAVED_DELIVERY_PROFILE_KEY); return true; }
  catch { return false; }
}

export function readSavedDeliveryProfile(storage: ProfileStorage, now = Date.now()): SavedDeliveryProfile | null {
  try {
    const raw = storage.getItem(SAVED_DELIVERY_PROFILE_KEY);
    if (!raw) return null;
    const record = JSON.parse(raw);
    if (record?.version === 2 && record.optedIn === true &&
        typeof record.expiresAt === 'number' && Number.isFinite(record.expiresAt) &&
        record.expiresAt > now && record.expiresAt <= now + SAVED_DELIVERY_PROFILE_TTL) {
      const profile = sanitize(record.profile);
      if (profile) return profile;
    }
  } catch { /* Malformed or blocked storage: no saved profile is shown. */ }
  forgetSavedDeliveryProfile(storage); // Includes legacy auto-saved and expired profiles.
  return null;
}

export function saveDeliveryProfileAfterOrder(
  storage: ProfileStorage,
  form: unknown,
  optedIn: boolean,
  now = Date.now()
): boolean {
  if (!optedIn) return false;
  const profile = sanitize(form);
  if (!profile) return false;
  try {
    storage.setItem(SAVED_DELIVERY_PROFILE_KEY, JSON.stringify({
      version: 2, optedIn: true, expiresAt: now + SAVED_DELIVERY_PROFILE_TTL, profile,
    }));
    return true;
  } catch { return false; }
}
