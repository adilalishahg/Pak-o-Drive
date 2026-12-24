/**
 * Monetary precision utilities using integer minor units (paisa = 1/100 PKR).
 * Prevents floating-point rounding drift in subtotals, discounts, shipping, and order totals.
 */

export function toMinorUnits(amountPkr: number): number {
  if (!Number.isFinite(amountPkr)) {
    throw new Error(`Invalid monetary amount: ${String(amountPkr)}`);
  }
  return Math.round(amountPkr * 100);
}

export function fromMinorUnits(minor: number): number {
  if (!Number.isFinite(minor)) {
    throw new Error(`Invalid minor monetary value: ${String(minor)}`);
  }
  return Math.round(minor) / 100;
}

export function multiplyMinor(unitMinor: number, quantity: number): number {
  if (!Number.isSafeInteger(quantity) || quantity < 0) {
    throw new Error(`Invalid quantity: ${String(quantity)}`);
  }
  return unitMinor * quantity;
}

export function sumMinor(values: number[]): number {
  return values.reduce((acc, v) => acc + v, 0);
}

export function calculatePercentDiscountMinor(
  baseMinor: number,
  percent: number,
  maxDiscountMinor: number | null = null
): number {
  if (baseMinor <= 0 || !Number.isFinite(percent) || percent <= 0) return 0;
  const clampedPercent = Math.min(100, percent);
  let discount = Math.round((baseMinor * clampedPercent) / 100);
  if (maxDiscountMinor !== null && Number.isFinite(maxDiscountMinor) && maxDiscountMinor >= 0) {
    discount = Math.min(discount, Math.round(maxDiscountMinor));
  }
  return Math.min(discount, baseMinor);
}

export function formatPKR(amountPkr: number): string {
  const safe = Number.isFinite(amountPkr) ? amountPkr : 0;
  return `PKR ${safe.toLocaleString('en-PK', { maximumFractionDigits: 2 })}`;
}
