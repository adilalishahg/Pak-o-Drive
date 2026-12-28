// First-party marketing attribution uses fixed, non-personal labels only.
// UTM values are hints, not proof that the platform actually sent the visitor.
const SOURCES = ['google', 'facebook', 'tiktok', 'instagram', 'whatsapp', 'bing', 'youtube', 'linkedin', 'direct', 'referral', 'unknown', 'other'] as const;
const MEDIA = ['organic', 'social', 'group', 'profile', 'referral', 'cpc', 'email', 'direct', 'unknown', 'other'] as const;
const CAMPAIGNS = ['product_launch', 'product_rotation', 'twin_cities', 'profile', 'organic', 'other'] as const;
const aliases: Record<string, string> = { fb: 'facebook', ig: 'instagram', tt: 'tiktok', meta: 'facebook' };
const norm = (v: unknown) => typeof v === 'string' ? v.trim().toLowerCase() : '';
export const analyticsSources = SOURCES;
export const analyticsCampaigns = CAMPAIGNS;
export const sessionPattern = /^sess_[a-f0-9]{32}$/;
export function cleanSessionId(v: unknown): string | undefined {
  return typeof v === 'string' && sessionPattern.test(v) ? v : undefined;
}
export function cleanSource(v: unknown): string {
  const name=norm(v);
  const value = Object.hasOwn(aliases,name) ? aliases[name] : name;
  return (SOURCES as readonly string[]).includes(value) ? value : value ? 'other' : 'unknown';
}
export function cleanMedium(v: unknown): string | undefined {
  const value = norm(v);
  return (MEDIA as readonly string[]).includes(value) ? value : value ? 'other' : undefined;
}
export function cleanCampaign(v: unknown): string | undefined {
  const value = norm(v);
  return (CAMPAIGNS as readonly string[]).includes(value) ? value : value ? 'other' : undefined;
}
const hostMatches = (host: string, domain: string) => host === domain || host.endsWith('.' + domain);
export function getAttribution(params: Pick<URLSearchParams, 'get'>, referrer: string) {
  const src = params.get('utm_source');
  if (src) return { source: cleanSource(src), medium: cleanMedium(params.get('utm_medium')), campaign: cleanCampaign(params.get('utm_campaign')) };
  let host = '';
  try { host = new URL(referrer).hostname.toLowerCase(); } catch { /* absent */ }
  if (!host || hostMatches(host, 'pakodrive.pk')) return { source: 'unknown' };
  if (['google.com', 'google.com.pk', 'google.co.uk', 'google.ae'].some(domain => hostMatches(host, domain))) return { source: 'google', medium: 'organic' };
  for (const [domain, source] of [['facebook.com', 'facebook'], ['fb.com', 'facebook'], ['tiktok.com', 'tiktok'], ['instagram.com', 'instagram'], ['whatsapp.com', 'whatsapp'], ['wa.me', 'whatsapp'], ['youtube.com', 'youtube'], ['linkedin.com', 'linkedin'], ['bing.com', 'bing']]) {
    if (hostMatches(host, domain)) return { source, medium: source === 'bing' ? 'organic' : 'social' };
  }
  return { source: 'referral', medium: 'referral' };
}
// Report only route kinds. Never persist query strings, slugs, receipt IDs, or free text.
export function cleanAnalyticsPath(value: unknown): string | undefined {
  if (typeof value !== 'string' || value.length > 512) return undefined;
  const path = value.split(/[?#]/, 1)[0].replace(/\/$/, '') || '/';
  if (['/', '/shop', '/cart', '/checkout', '/wishlist', '/about', '/contact', '/blog', '/auto', '/general', '/car-accessories-rawalpindi-islamabad', '/privacy-policy', '/return-policy', '/shipping-policy', '/terms'].includes(path)) return path;
  const category = path.match(/^\/(product|category|blog|auto|general)\/[^/]+$/)?.[1];
  return category ? '/' + category + '/:item' : undefined;
}
const interactions = ['view_product', 'add_to_cart', 'search_intent', 'scroll_depth', 'begin_checkout', 'checkout_success', 'whatsapp_click'] as const;
export function sanitizeAnalyticsEvent(input: unknown, timestamp = new Date()) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
  const item = input as Record<string, unknown>;
  const path = cleanAnalyticsPath(item.path);
  const session_id = cleanSessionId(item.session_id);
  if (!path || !session_id || (item.type !== 'pageview' && item.type !== 'interaction')) return null;
  if (item.type === 'interaction' && !(interactions as readonly unknown[]).includes(item.interactionType)) return null;
  return {
    schemaVersion: 2,
    type: item.type,
    path,
    ...(item.type === 'interaction' ? { interactionType: item.interactionType } : {}),
    session_id,
    utm_source: cleanSource(item.utm_source),
    utm_medium: cleanMedium(item.utm_medium),
    utm_campaign: cleanCampaign(item.utm_campaign),
    device: item.device === 'Mobile' || item.device === 'Desktop' ? item.device : undefined,
    timestamp,
  };
}
