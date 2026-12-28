import { NextResponse } from 'next/server';
import { TikTokPostResult, TikTokApiResponse } from '@/types';
import { isAdminAuthenticated } from '@/lib/adminAuth';


// ── GET Handler ──
export async function GET(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }
  try {
    const { searchParams } = new URL(request.url);
    const query = searchParams.get('q') || 'smartwatch';
    const cursor = searchParams.get('cursor') || '0';
    const apiKey = process.env.RAPIDAPI_KEY;

    if (!apiKey) {
      // Return simulated trending dataset if RapidAPI key is not configured
      return NextResponse.json({
        success: true,
        data: [],
        query,
        error: 'TikTok comparison data connection unavailable. No simulated posts are shown.',
        nextCursor: 0,
        hasMore: false,
      } satisfies TikTokApiResponse);
    }

    const host = process.env.RAPIDAPI_HOST || 'tiktok-all-in-one-api.p.rapidapi.com';
    const path = host.includes('tiktok-api23') ? '/api/search/video' : '/api/v1/search/post';
    const url = new URL(`https://${host}${path}`);
    
    url.searchParams.set('keywords', query);
    url.searchParams.set('keyword', query); // Set both parameter formats to be safe
    url.searchParams.set('count', '10');
    url.searchParams.set('cursor', cursor);

    const res = await fetch(url.toString(), {
      method: 'GET',
      headers: {
        'x-rapidapi-key': apiKey,
        'x-rapidapi-host': host,
      },
      next: { revalidate: 300 } // cache 5 min
    });

    const json = await res.json().catch(() => null);

    if (!res.ok || !json || json.error || json.message === "Endpoint '/api/search/post' does not exist") {
      console.error('TikTok API error response:', json);
      return NextResponse.json({
        success: true,
        data: [],
        query,
        error: `TikTok comparison data could not be retrieved.`,
        nextCursor: 0,
        hasMore: false,
      } satisfies TikTokApiResponse);
    }

    // Parse the API results (adapting for common TikTok search responses)
    const items = json.item_list || json.itemList || json.data?.itemList || json.data?.posts || json.data || [];
    const metric=(value:unknown)=>value!==null&&value!==undefined&&value!==''&&Number.isFinite(Number(value))&&Number(value)>=0?Number(value):undefined;
    const posts: TikTokPostResult[] = (Array.isArray(items)?items:[]).flatMap((post: any) => {
      const statsObj = post.statistics || post.stats || {};
      const views = metric(statsObj.play_count ?? statsObj.playCount ?? post.play_count);
      const likes = metric(statsObj.digg_count ?? statsObj.diggCount ?? post.digg_count);
      const comments = metric(statsObj.comment_count ?? statsObj.commentCount ?? post.comment_count);
      const shares = metric(statsObj.share_count ?? statsObj.shareCount ?? post.share_count);
      if(views===undefined||likes===undefined||comments===undefined||shares===undefined||views===0) return [];
      
      // Exact engagement rate calculation: ((likes + comments + shares) / views) * 100
      const er = views > 0 ? parseFloat((((likes + comments + shares) / views) * 100).toFixed(2)) : 0;

      const idVal = post.aweme_id || post.id || '';
      if(!idVal)return [];
      const handleVal = post.author?.unique_id || post.author?.uniqueId || post.author?.nickname || 'tiktok_creator';
      const webVideoUrl = idVal ? `https://www.tiktok.com/@${handleVal}/video/${idVal}` : (post.video?.play_addr?.url_list?.[0] || '');

      return {
        id: String(idVal),
        creatorHandle: handleVal,
        creatorAvatar: post.author?.avatar_thumb?.url_list?.[0] || '',
        videoUrl: webVideoUrl,
        caption: post.desc || 'No caption available',
        viewsCount: views,
        likesCount: likes,
        commentsCount: comments,
        sharesCount: shares,
        engagementRate: er,
      };
    });

    return NextResponse.json({
      success: true,
      data: posts,
      query,
      nextCursor: json.cursor !== undefined ? json.cursor : 0,
      hasMore: json.has_more !== undefined ? json.has_more : json.hasMore !== undefined ? json.hasMore : false,
    } satisfies TikTokApiResponse);

  } catch (err: any) {
    console.error('TikTok API route error:', err);
    return NextResponse.json({
      success: false,
      data: [],
      query: '',
      error: err.message || 'Internal Server Error',
    } satisfies TikTokApiResponse, { status: 500 });
  }
}
