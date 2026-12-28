/**
 * Editorial shopping shortcuts for actual catalog slugs, not keyword-stuffed URL generation.
 * A guide without a relevant product should not advertise an unrelated one.
 */
export const PRODUCT_SLUGS = {
  perfumeTank: 'pakistan-flag-solar-tank-car-perfume-black',
  perfumeBike: 'bushin-solar-powered-motorcycle-model-dashboard-perfume-diff-1030',
  perfumeDucks: 'solar-blue-ducks-rotating-car-freshner-perfume',
  perfumeSpray: 'al-arabia-aseel-luxury-room-car-spray-pakistan',
  drl: '17cm-cob-led-drl-daytime-running-lights-car-bike-waterproof-pakistan',
  parking: 't10-rgb-remote-led-parking-lights-car-bike-mod',
  headlight: 'mother-6-copper-led-headlights-h4-h7-h11-9005-pakistan',
  foam: 'flamingo-multi-foam-cleaner-for-car-seat-and-interior-650ml',
  dashboard: 'flamingo-dashboard-polish-and-interior-uv-protectant-spray-450ml',
  microfiber: 'large-extra-thick-microfiber-drying-towel-car-wash-pakistan',
  wax: 'cosmic-car-wax-polish-200g-shine-protection-cod-pakistan',
  tape: '3m-heavy-duty-double-sided-foam-tape-car-home-fix-waterproof',
} as const;

export const TWIN_CITIES_PRODUCT_SHORTCUTS = [
  PRODUCT_SLUGS.perfumeBike, PRODUCT_SLUGS.perfumeTank, PRODUCT_SLUGS.drl,
  PRODUCT_SLUGS.parking, PRODUCT_SLUGS.tape, PRODUCT_SLUGS.foam,
] as const;

export function guideProductSlugs(slug: string): readonly string[] {
  const topic = slug.toLowerCase();
  if (/(?:air-fresheners?|car-perfumes?|fragrance)/.test(topic)) {
    return [PRODUCT_SLUGS.perfumeTank, PRODUCT_SLUGS.perfumeBike, PRODUCT_SLUGS.perfumeDucks, PRODUCT_SLUGS.perfumeSpray];
  }
  if (/(?:interior-deep-cleaning|dashboard-cleaning|interior-detailing)/.test(topic)) {
    return [PRODUCT_SLUGS.foam, PRODUCT_SLUGS.dashboard, PRODUCT_SLUGS.microfiber];
  }
  if (/(?:car-paint|exterior-preservation|paint-protection|swirl-marks)/.test(topic)) {
    return [PRODUCT_SLUGS.wax, PRODUCT_SLUGS.microfiber];
  }
  if (/monsoon-rain-car-care/.test(topic)) {
    return [PRODUCT_SLUGS.microfiber, PRODUCT_SLUGS.foam];
  }
  // Do not treat decorative lights as fog lamps or emergency equipment.
  if (/(?:headlight-upgrade|led-headlights?|daytime-running-lights?|parking-lights?)/.test(topic) &&
      !/(?:fog|smog|emergency)/.test(topic)) {
    if (/parking-light/.test(topic)) return [PRODUCT_SLUGS.parking];
    if (/daytime-running-light/.test(topic)) return [PRODUCT_SLUGS.drl];
    return [PRODUCT_SLUGS.headlight];
  }
  if (/(?:double-sided-(?:foam-)?tape|mounting-tape)/.test(topic)) {
    return [PRODUCT_SLUGS.tape];
  }
  return [];
}

export interface CuratedProduct {
  _id: string;
  name: string;
  slug: string;
  price: number;
  originalPrice?: number;
  image?: string;
  images?: string[];
  stock: number;
  status?: string;
  seoNoIndex?: boolean;
  category?: string;
}

/** Recheck public eligibility and preserve an intentional ordering rather than DB order. */
export function selectCuratedProducts<T extends CuratedProduct>(
  slugs: readonly string[],
  candidates: readonly T[],
  limit = 6
): T[] {
  const bySlug = new Map(candidates.filter(product =>
    (product.status === undefined || product.status === 'published') &&
    !product.seoNoIndex &&
    Boolean(product.slug && product.name) &&
    Number.isFinite(product.price) && product.price >= 0 &&
    Number.isFinite(product.stock) && product.stock > 0
  ).map(product => [product.slug, product]));
  const selected: T[] = [];
  for (const slug of new Set(slugs)) {
    const product = bySlug.get(slug);
    if (product) selected.push(product);
  }
  return selected.slice(0, Math.max(0, limit));
}
