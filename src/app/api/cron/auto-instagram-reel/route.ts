import { NextResponse } from 'next/server';
import { verifyCronRequest } from '@/lib/cronAuth';
import { executeAutoInstagramReelPost } from '@/lib/instagramReelPostService';

export const dynamic = 'force-dynamic';
export const maxDuration = 300; // 5-minute maximum duration for full video synthesis & Meta queue

export async function GET(request: Request) {
  if (process.env.DISABLE_CRON_JOBS === 'true') return Response.json({ disabled: true }, { status: 503 });
  return handleInstagramReelPost(request);
}

export async function POST(request: Request) {
  if (process.env.DISABLE_CRON_JOBS === 'true') return Response.json({ disabled: true }, { status: 503 });
  return handleInstagramReelPost(request);
}

async function handleInstagramReelPost(request: Request) {
  const { searchParams } = new URL(request.url);
  const rejection = verifyCronRequest(request);
  if (rejection) return rejection;

  const customTool = searchParams.get('tool') || undefined;
  const reelType = (searchParams.get('type') as 'viral-motion' | 'cinematic-ai') || 'viral-motion';
  const category = (searchParams.get('category') as any) || undefined;

  try {
    console.log(`🎬 [CronAutoInstagramReel] Triggering Automated Reel (${reelType}, category: ${category || 'auto-day'})...`);
    const result = await executeAutoInstagramReelPost({
      source: 'cron',
      customToolName: customTool,
      reelType,
      category,
    });

    if (!result.success) {
      return NextResponse.json(
        {
          success: false,
          error: result.error,
          tool: result.toolName,
          videoUrl: result.videoUrl,
        },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      message: 'Automated Viral Reel published successfully to social channels!',
      toolName: result.toolName,
      postId: result.postId,
      permalink: result.permalink,
      storyId: result.storyId,
      tikTokPublishId: result.tikTokPublishId,
      videoUrl: result.videoUrl,
      duration: result.durationSeconds,
    });
  } catch (err: any) {
    console.error('❌ [CronAutoInstagramReel] Task failed:', err);
    return NextResponse.json(
      {
        success: false,
        error: err.message || 'Instagram Reel execution failed',
      },
      { status: 500 }
    );
  }
}
