import type { ExtendedOrderStatus } from '@/models/Order';

/**
 * Controlled order lifecycle state machine.
 * Preserves compatibility with legacy status `"On the Way"`.
 */
export const ORDER_TRANSITIONS: Record<ExtendedOrderStatus, readonly ExtendedOrderStatus[]> = {
  Pending: ['Confirmed', 'Processing', 'Cancelled'],
  Confirmed: ['Processing', 'Packed', 'Cancelled'],
  Processing: ['Packed', 'On the Way', 'Shipped', 'Cancelled'],
  Packed: ['On the Way', 'Shipped', 'Cancelled'],
  'On the Way': ['Shipped', 'Delivered', 'Cancelled', 'Return Requested'],
  Shipped: ['Delivered', 'Cancelled', 'Return Requested', 'Returned'],
  Delivered: ['Return Requested', 'Returned', 'Refunded'],
  Cancelled: [],
  'Return Requested': ['Return Approved', 'Delivered', 'Cancelled'],
  'Return Approved': ['Returned', 'Replacement Processing', 'Refunded'],
  Returned: ['Replacement Processing', 'Refunded'],
  'Replacement Processing': ['Shipped', 'Delivered', 'Refunded'],
  Refunded: [],
};

export function isValidOrderStatus(value: unknown): value is ExtendedOrderStatus {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(ORDER_TRANSITIONS, value);
}

export function canTransitionOrderStatus(
  from: string,
  to: string
): { allowed: boolean; reason?: string } {
  if (!isValidOrderStatus(from)) {
    return { allowed: false, reason: `Unknown current order status "${from}".` };
  }
  if (!isValidOrderStatus(to)) {
    return { allowed: false, reason: `Invalid target order status "${to}".` };
  }
  if (from === to) {
    return { allowed: false, reason: `Order is already in "${to}" status.` };
  }
  const allowedTargets = ORDER_TRANSITIONS[from];
  if (!allowedTargets.includes(to)) {
    return {
      allowed: false,
      reason: `Cannot transition order from "${from}" to "${to}". Allowed: ${allowedTargets.join(', ') || 'none (terminal state)'}.`,
    };
  }
  return { allowed: true };
}

export function shouldAutoRestockOnStatus(status: ExtendedOrderStatus): boolean {
  return status === 'Cancelled';
}
