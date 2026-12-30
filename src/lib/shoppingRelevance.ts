/** Server-only query criteria derived from public catalog titles, not invented fitment. */
const topics = [
  /\b(?:chargers?|charging cables?|usb cables?|power banks?)\b/i,
  /\b(?:earbuds?|earphones?|headphones?|headsets?|tws)\b/i,
  /\b(?:perfumes?|fresheners?|freshners?|fragrances?|diffusers?|room\s*&\s*car spray)\b/i,
  /\b(?:headlights?|drls?|daytime running lights?|parking lights?|fog lights?|headlamps?)\b/i,
  /\b(?:wax|polish|foam cleaner|microfib(?:er|re)|drying towels?|detailing|car shampoo)\b/i,
  /\b(?:side mirrors?|door mirrors?|view mirrors?)\b/i,
  /\b(?:double sided|foam tape|adhesive tape)\b/i,
  /\b(?:phone holders?|mobile mounts?|phone mounts?)\b/i,
  /\b(?:smartwatches?|smart watches?|fitness bands?)\b/i,
] as const;

export function relatedProductCriteria(name: string, category: string, subcategory: string) {
  const topic = topics.find(pattern => pattern.test(name));
  // A recognized product type is stronger evidence than a broad parent category.
  // Do not pad results with unrelated items when only a few matches exist.
  if (topic) return { name: topic };
  const precise = subcategory.trim();
  if (precise && precise.toLowerCase() !== category.trim().toLowerCase()) {
    return { $or: [{ category: precise }, { subcategory: precise }] };
  }
  const general = category.trim();
  return general ? { $or: [{ category: general }, { subcategory: general }] } : null;
}

// Only an audited fragrance guide is recommended until more guides are reviewed.
export const FRAGRANCE_GUIDE_SLUG = "solar-powered-car-air-fresheners-vs-traditional-perfume-sprays-9677";

export function categoryGuideCriteria(categorySlug: string, categoryName: string) {
  if (categorySlug === 'perfumes') {
    return { hub: 'auto', slug: FRAGRANCE_GUIDE_SLUG };
  }
  const escaped = categoryName.trim().split(/\s+/)[0]?.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  if (!escaped) return null;
  const keyword = new RegExp(escaped, 'i');
  return { $or: [{ tags: keyword }, { title: keyword }] };
}
