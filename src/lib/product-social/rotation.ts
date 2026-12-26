import { absoluteMedia, isPublished, purchasable, type SocialProduct } from './content';

/** Two local promotion windows, with no catch-up flood after downtime. */
export function productRotationSlot(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Karachi', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', hourCycle: 'h23',
  }).formatToParts(now);
  const p = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  const hour = Number(p.hour);
  const slot = hour >= 12 && hour < 15 ? '12' : hour >= 19 && hour < 22 ? '19' : null;
  if (!slot) return null;
  // Pakistan uses UTC+05:00. We expire undelivered rotation jobs at the end of the same local window.
  return {
    id: p.year + p.month + p.day + '-' + slot,
    expiresAt: new Date(Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day), (slot === '12' ? 15 : 22) - 5)),
  };
}

export function selectRotationProduct(products: SocialProduct[], lastPosted: Map<string, number>, now = new Date()) {
  const minimumGap = 24 * 60 * 60 * 1000;
  return products
    .filter(p => isPublished(p) && purchasable(p) && !!p.image?.trim() && !!absoluteMedia(p.image) && (!lastPosted.has(String(p._id)) || now.getTime() - lastPosted.get(String(p._id))! >= minimumGap))
    .sort((a,b) => (lastPosted.get(String(a._id)) ?? 0) - (lastPosted.get(String(b._id)) ?? 0) || String(a._id).localeCompare(String(b._id)))[0];
}

export const rotationJobId = (slot: string, platform: string) => 'rotation:' + slot + ':' + platform;
