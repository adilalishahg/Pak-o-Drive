import { NextResponse } from 'next/server';
import { MetaAdResult, MetaApiResponse } from '@/types';
import { isAdminAuthenticated } from '@/lib/adminAuth';


// ── Helpers ──
function daysBetween(dateStr: string): number {
  const start = new Date(dateStr);
  const now = new Date();
  const diffMs = now.getTime() - start.getTime();
  return Math.max(0, Math.floor(diffMs / (1000 * 60 * 60 * 24)));
}

// ── GET Handler ──
export async function GET(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }
  const { searchParams } = new URL(request.url);
  const query = searchParams.get('q') || 'smartwatch';
  const region = process.env.NEXT_PUBLIC_TARGET_REGION || 'PK';
  const token = process.env.META_AD_LIBRARY_TOKEN;

  try {
    if (!token) {
      // Return demo/fallback data when no token is configured
      return NextResponse.json({
        success: true,
        data: [],
        query,
        region,
        error: 'Meta Ad Library connection unavailable. No simulated ads are shown.',
      } satisfies MetaApiResponse);
    }

    const url = new URL('https://graph.facebook.com/v20.0/ads_archive');
    url.searchParams.set('access_token', token);
    url.searchParams.set('search_terms', query);
    url.searchParams.set('ad_reached_countries', `["${region}"]`);
    url.searchParams.set('ad_active_status', 'ACTIVE');
    url.searchParams.set('fields', 'id,ad_creative_bodies,ad_creative_link_titles,page_name,page_id,ad_delivery_start_time,impressions,spend,currency');
    url.searchParams.set('limit', '15');

    const res = await fetch(url.toString(), { next: { revalidate: 300 } }); // cache 5 min
    const json = await res.json();

    if (!res.ok || json.error) {
      console.error('Meta Ad Library API error:', json.error);
      let errorMsg = json.error?.message || 'Unknown error';
      if (json.error?.code === 10 || json.error?.error_subcode === 2332002) {
        errorMsg = 'Meta Ad Library requires Identity Verification. Please go to facebook.com/ads/library/api to verify your profile ID and accept Meta terms.';
      }
      return NextResponse.json({
        success: true,
        data: [],
        query,
        region,
        error: `${errorMsg} — live comparison unavailable.`,
      } satisfies MetaApiResponse);
    }

    const ads: MetaAdResult[] = (json.data || []).filter((ad:any)=>ad.id && Number.isFinite(Date.parse(ad.ad_delivery_start_time))).map((ad: any) => {
      const startDate = ad.ad_delivery_start_time;
      const liveDays = daysBetween(startDate);
      const impressions = ad.impressions || {};
      const spend = ad.spend || {};

      return {
        id: ad.id,
        adCreativeBody: ad.ad_creative_bodies?.[0] || 'No ad body available',
        adCreativeLinkTitle: ad.ad_creative_link_titles?.[0] || '',
        pageName: ad.page_name || 'Unknown',
        pageId: ad.page_id || '',
        startDate,
        liveDays,
        impressionsLower: impressions.lower_bound ? parseInt(impressions.lower_bound) : undefined,
        impressionsUpper: impressions.upper_bound ? parseInt(impressions.upper_bound) : undefined,
        spendLower: spend.lower_bound ? parseFloat(spend.lower_bound) : undefined,
        spendUpper: spend.upper_bound ? parseFloat(spend.upper_bound) : undefined,
        currency: ad.currency,
      };
    });

    return NextResponse.json({
      success: true,
      data: ads,
      query,
      region,
    } satisfies MetaApiResponse);

  } catch (err: any) {
    console.error('Meta Ad Library route error:', err);
    return NextResponse.json({
      success: true,
      data: [],
      query,
      region,
      error: `Meta Ad Library could not be reached.`,
    } satisfies MetaApiResponse);
  }
}
