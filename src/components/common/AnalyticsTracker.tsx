'use client';

import { useEffect, useRef, Suspense } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { cleanAnalyticsPath, cleanSessionId, cleanSource, cleanMedium, cleanCampaign, getAttribution, sanitizeAnalyticsEvent } from '@/lib/analytics/attribution';

const OPT_OUT_KEY = 'pakodrive_analytics_opt_out';
const SESSION_TTL = 30 * 60 * 1000;
const eventQueue: Record<string, unknown>[] = [];
let flushTimer: ReturnType<typeof setTimeout> | undefined;
let listenersBound = false;
const seen = new Set<string>();

function canTrack() {
  if (typeof window === 'undefined' || typeof navigator === 'undefined' || navigator.webdriver ||
      /bot|crawler|spider|headless|lighthouse/i.test(navigator.userAgent || '')) return false;
  const nav = navigator as Navigator & {globalPrivacyControl?: boolean; msDoNotTrack?: string};
  try {
    return nav.doNotTrack !== '1' && nav.msDoNotTrack !== '1' &&
      (window as Window & {doNotTrack?: string}).doNotTrack !== '1' &&
      !nav.globalPrivacyControl && localStorage.getItem(OPT_OUT_KEY) !== '1';
  } catch { return false; }
}

export function setFirstPartyAnalyticsOptOut(optOut: boolean) {
  try {
    if (optOut) {
      localStorage.setItem(OPT_OUT_KEY, '1');
      for (const key of ['pako_session_id','pako_session_last','utm_source','utm_medium','utm_campaign']) sessionStorage.removeItem(key);
      eventQueue.length = 0;
      seen.clear();
    } else localStorage.removeItem(OPT_OUT_KEY);
  } catch { /* blocked storage means tracking remains disabled */ }
}
export function isFirstPartyAnalyticsOptedOut() { return !canTrack(); }

export function getCheckoutAnalytics(): {analyticsSessionId?: string;utmSource?: string;utmMedium?: string;utmCampaign?: string} {
  if (!canTrack() || !cleanAnalyticsPath(window.location.pathname)) return {};
  try {
    const now = Date.now();
    let sid = cleanSessionId(sessionStorage.getItem('pako_session_id'));
    const last = Number(sessionStorage.getItem('pako_session_last'));
    if (!sid || !last || now - last > SESSION_TTL) {
      sid = 'sess_' + Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2,'0')).join('');
      const attribution = getAttribution(new URLSearchParams(window.location.search), document.referrer);
      sessionStorage.setItem('pako_session_id', sid);
      sessionStorage.setItem('utm_source', attribution.source);
      sessionStorage.setItem('utm_medium', attribution.medium || '');
      sessionStorage.setItem('utm_campaign', attribution.campaign || '');
      seen.clear();
    }
    sessionStorage.setItem('pako_session_last', String(now));
    return {
      analyticsSessionId: sid,
      utmSource: cleanSource(sessionStorage.getItem('utm_source')),
      utmMedium: cleanMedium(sessionStorage.getItem('utm_medium')),
      utmCampaign: cleanCampaign(sessionStorage.getItem('utm_campaign')),
    };
  } catch { return {}; }
}

function flushAnalyticsQueue() {
  if (flushTimer) clearTimeout(flushTimer);
  flushTimer = undefined;
  if (!canTrack()) { eventQueue.length = 0; return; }
  if (!eventQueue.length) return;
  const body = JSON.stringify({batch: eventQueue.splice(0, 25)});
  try {
    const sent = navigator.sendBeacon?.('/api/analytics', new Blob([body], {type: 'application/json'}));
    if (!sent) void fetch('/api/analytics', {method:'POST',headers:{'Content-Type':'application/json'},body,keepalive:true}).catch(() => {});
  } catch { /* analytics must not block shopping */ }
  if (eventQueue.length) flushTimer = setTimeout(flushAnalyticsQueue, 1000);
}

function enqueue(type: 'pageview'|'interaction', path: string, interactionType?: string) {
  const tracking = getCheckoutAnalytics();
  if (!tracking.analyticsSessionId) return;
  const safe = sanitizeAnalyticsEvent({
    type, path, interactionType,
    session_id: tracking.analyticsSessionId,
    utm_source: tracking.utmSource, utm_medium: tracking.utmMedium, utm_campaign: tracking.utmCampaign,
    device: window.innerWidth < 768 ? 'Mobile' : 'Desktop'
  });
  if (!safe) return;
  // Deduplicate lifecycle events per session; explicit user cart and WhatsApp clicks remain separate.
  if (type === 'interaction' && ['begin_checkout','checkout_success'].includes(interactionType || '')) {
    const key = tracking.analyticsSessionId + ':' + interactionType;
    if (seen.has(key)) return;
    seen.add(key);
  }
  eventQueue.push(safe);
  if (!listenersBound) {
    listenersBound = true;
    window.addEventListener('pagehide', flushAnalyticsQueue);
    document.addEventListener('visibilitychange', () => { if (document.hidden) flushAnalyticsQueue(); });
  }
  if (eventQueue.length >= 10) flushAnalyticsQueue();
  else if (!flushTimer) flushTimer = setTimeout(flushAnalyticsQueue, 5000);
}
export async function logInteraction(type: string, path: string, _metadata: Record<string, unknown> = {}) {
  // No raw metadata (including free-form search, order IDs or customer data) is collected.
  if (!canTrack()) return;
  enqueue('interaction', path, type);
  if (type === 'whatsapp_click' || type === 'checkout_success') flushAnalyticsQueue();
}

function TrackerInner() {
  const pathname = usePathname();
  const params = useSearchParams();
  const lastTrackedPath = useRef<string | null>(null);
  useEffect(() => {
    if (!pathname || !cleanAnalyticsPath(pathname) || !canTrack()) return;
    // Compare actual pathname locally so moving between two products is tracked,
    // but only the template route is sent. Query changes don't duplicate pageviews.
    if (lastTrackedPath.current === pathname) return;
    lastTrackedPath.current = pathname;
    enqueue('pageview', pathname);
  }, [pathname, params]);
  return null;
}
export default function AnalyticsTracker() {
  return <Suspense fallback={null}><TrackerInner /></Suspense>;
}
