// This module also runs in the browser. Only a SHA-256 fingerprint and a
// randomly generated idempotency key are persisted. Customer/contact data and
// line items are never stored by this helper.
export const CHECKOUT_ATTEMPT_STORAGE_KEY = 'pakodrive:checkout-attempt:v1';

export interface CheckoutAttempt {
  fingerprint: string;
  key: string;
}

type CheckoutIdentity = {
  customerDetails: unknown;
  items: unknown;
  paymentMethod: string;
};
type AttemptStorage = Pick<Storage,'getItem'|'setItem'|'removeItem'>;

function readAttempt(storage?: AttemptStorage | null): CheckoutAttempt | null {
  try {
    const candidate = JSON.parse(storage?.getItem(CHECKOUT_ATTEMPT_STORAGE_KEY) || 'null');
    if (candidate && /^[a-f0-9]{64}$/.test(candidate.fingerprint) &&
      /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(candidate.key)) {
      return {fingerprint:candidate.fingerprint,key:candidate.key};
    }
  } catch {
    // Corrupt/blocked browser storage: the in-memory attempt still works.
  }
  return null;
}

/** Keep the identity fields aligned with the live server's order fingerprint.
 * Exclude volatile client-only totals, delivery quotes and tracking metadata:
 * they cannot justify a new order after the first response was lost. */
export async function getCheckoutAttempt(
  identity: CheckoutIdentity,
  previous: CheckoutAttempt | null,
  storage?: AttemptStorage | null
): Promise<CheckoutAttempt> {
  const encoded = new TextEncoder().encode(JSON.stringify({
    customerDetails: identity.customerDetails,
    items: identity.items,
    paymentMethod: identity.paymentMethod,
  }));
  const digest = await crypto.subtle.digest('SHA-256', encoded);
  const fingerprint = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2,'0')).join('');
  const stored = readAttempt(storage);
  const attempt = previous?.fingerprint === fingerprint ? previous
    : stored?.fingerprint === fingerprint ? stored
    : {fingerprint,key:crypto.randomUUID()};
  try {
    storage?.setItem(CHECKOUT_ATTEMPT_STORAGE_KEY,JSON.stringify(attempt));
  } catch {
    // No persistent storage permission: retain this attempt in memory.
  }
  return attempt;
}

/** Do not clear a different attempt if another operation replaced this key. */
export function clearCheckoutAttempt(key: string, storage?: AttemptStorage | null) {
  try {
    if (readAttempt(storage)?.key === key) storage?.removeItem(CHECKOUT_ATTEMPT_STORAGE_KEY);
  } catch {
    // Unavailable browser storage.
  }
}
