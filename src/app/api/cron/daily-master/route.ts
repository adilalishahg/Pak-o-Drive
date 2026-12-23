import { timingSafeEqual } from 'node:crypto';
import { NextResponse } from 'next/server';
import { executeAutoBlogPost } from '@/lib/autoBlogService';
import { executeAutoLinkedInPost } from '@/lib/socialAutoPostService';
import { executeAutoInstagramReelPost } from '@/lib/instagramReelPostService';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

function isAuthorizedCron(provided: string, expected: string | undefined): boolean {
  if (!expected || !provided) return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * GET / POST /api/cron/daily-master
 * 
 * Master Cron Runner for Vercel Free / Pro Plan:
 * - Executes AI Blog Generation, LinkedIn Tech Post, and Viral Instagram Reel + TikTok dispatches in a single unified execution.
 * - Each job runs with isolated error handling so failure in one never blocks the others.
 */
export async function GET(request: Request) {
  return handleMasterCron(request);
}

export async function POST(request: Request) {
  return handleMasterCron(request);
}

async function handleMasterCron(request: Request) {
  if (process.env.DISABLE_CRON_JOBS === 'true') {
    return NextResponse.json(
      { success: false, disabled: true, error: 'Background cron jobs are disabled via DISABLE_CRON_JOBS.' },
      { status: 503 }
    );
  }
  const startTime = Date.now();
  const { searchParams } = new URL(request.url);
  const authHeader = request.headers.get('authorization');
  const secret = searchParams.get('secret') || (authHeader ? authHeader.replace('Bearer ', '').trim() : '');
  const cronSecret = process.env.CRON_SECRET;

  // Fail closed in production — no hardcoded fallback secrets allowed
  if (!isAuthorizedCron(secret, cronSecret) && (process.env.NODE_ENV === 'production' || Boolean(cronSecret))) {
    return NextResponse.json(
      { success: false, error: 'Unauthorized master cron request.' },
      { status: 401 }
    );
  }

  const results: Record<string, any> = {};

  // 1. Run Auto-Blog Engine
  try {
    console.log('🤖 [MasterCron] 1/2: Executing Autonomous AI Blog Generation...');
    const blogRes = await executeAutoBlogPost();
    results.blog = {
      success: blogRes.success,
      title: blogRes.post?.title,
      slug: blogRes.post?.slug,
      error: blogRes.error,
    };
  } catch (err: any) {
    console.error('❌ [MasterCron] Blog task failed:', err);
    results.blog = { success: false, error: err.message || 'Blog task error' };
  }

  // 2. Run LinkedIn Auto-Post Engine
  try {
    console.log('🚀 [MasterCron] 2/3: Executing LinkedIn Tech Carousel Auto-Post...');
    const socialRes = await executeAutoLinkedInPost();
    results.social = {
      success: socialRes.success,
      topic: socialRes.topic,
      postId: socialRes.postId,
      isCarousel: socialRes.isCarousel,
      error: socialRes.error,
    };
  } catch (err: any) {
    console.error('❌ [MasterCron] LinkedIn task failed:', err);
    results.social = { success: false, error: err.message || 'LinkedIn task error' };
  }

  // 3. Instagram Reels & TikTok Auto-Post
  try {
    console.log('🎬 [MasterCron] 3/3: Executing Automated Reel Dispatcher (Instagram + TikTok)...');
    const reelRes = await executeAutoInstagramReelPost({ source: 'cron' });
    results.reel = {
      success: reelRes.success,
      toolName: reelRes.toolName,
      postId: reelRes.postId,
      permalink: reelRes.permalink,
      storyId: reelRes.storyId,
      tikTokPublishId: reelRes.tikTokPublishId,
      videoUrl: reelRes.videoUrl,
      error: reelRes.error,
    };
  } catch (err: any) {
    console.error('❌ [MasterCron] Reel dispatch task failed:', err);
    results.reel = { success: false, error: err.message || 'Reel dispatch task error' };
  }

  const durationMs = Date.now() - startTime;

  return NextResponse.json({
    success: results.blog?.success || results.social?.success || results.instagram?.success,
    timestamp: new Date().toISOString(),
    durationMs,
    results,
  });
}
