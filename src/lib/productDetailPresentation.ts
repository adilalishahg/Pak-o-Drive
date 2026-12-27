import type { IProduct } from '../types/product';

// Shipping and stock labels are supplied by the current policy/stock state,
// never by outdated price-threshold marketing sentences in stored descriptions.
export function cleanProductDescription(description: string): string {
  return description
    .replace(/\b(?:add(?: items)?(?: worth)?|spend|shop for|order worth|buy items worth)\s+(?:Rs\.?|PKR)\s*[\d,]+\s+(?:for|to get|to qualify for)\s+free (?:delivery|shipping)[.!?]?/gi, '')
    .replace(/\b(?:free (?:delivery|shipping))\s+(?:on|over|above|for)\s+(?:(?:orders?|purchases?)\s+)?(?:worth\s+)?(?:Rs\.?|PKR)\s*[\d,]+[^.!?\n]*[.!?]?/gi, '')
    .replace(/(?:\*\*)?Limited Stock Available!?(?:\*\*)?/gi, '')
    .replace(/^[\s🛒]+$/gmu, '')
    .trim();
}

// Never select the first arbitrary item in a broad category: offer a relevant,
// independently purchasable add-on only within the exact subcategory.
export function chooseCompanion(current: IProduct, products: IProduct[]): IProduct | null {
  const category = current.subcategory?.trim().toLowerCase();
  if (!category) return null;
  const name = current.name.toLowerCase();
  const includesCombo = /\b(combo|bundle|kit)\b/.test(name);
  if (includesCombo) return null;
  const candidates = products.filter(p =>
    p._id !== current._id && !p.variants?.length && p.stock !== 0 &&
    p.subcategory?.trim().toLowerCase() === category &&
    !/\b(combo|bundle|kit)\b/i.test(p.name)
  );
  const isT10 = /\bt10\b/i.test(name);
  const isDrl = /\b(drls?|daytime running)\b/i.test(name);
  // Avoid offering another set of the same lights or a combo that duplicates them.
  if (isT10) return candidates.find(p => /\b(drls?|daytime running)\b/i.test(p.name)) ?? null;
  if (isDrl) return candidates.find(p => /\bt10\b/i.test(p.name)) ?? null;
  return null; // Without a known complementary pair, show related products only.
}
