import { checkRateLimit } from '@/lib/rateLimiter';
import { NextRequest, NextResponse } from 'next/server';
import dbConnect from '@/lib/mongodb';
import WebChatSession from '@/models/WebChatSession';

export async function GET(req: NextRequest) {
  const quota=checkRateLimit(req,{limit:90,windowMs:60000,keyPrefix:'chat_sync'});
  if(!quota.success) return NextResponse.json({success:false,error:'Please try again shortly.'},{status:429,headers:{'Retry-After':String(quota.reset)}});
  try {
    const sessionId = req.headers.get('X-Chat-Session');

    if (!sessionId || !/^web_[a-f0-9]{32}$/.test(sessionId)) {
      return NextResponse.json({ success: false, error: 'sessionId required' }, { status: 400 });
    }

    await dbConnect();
    const session = await WebChatSession.findOne({ sessionId })
      .select('isAgentLive shortCode messages.id messages.sender messages.text messages.timestamp').lean();
    if (!session) {
      return NextResponse.json({ success: true, messages: [], isAgentLive: false }, { headers: { 'Cache-Control': 'private, no-store' } });
    }

    const replies = (session.messages || []).filter(m => m.sender === 'agent');
    const after = req.headers.get('X-Last-Reply');
    // A missing or expired cursor replays agent replies for local deduplication.
    const start = after ? replies.findIndex(m => m.id === after) + 1 : 0;
    return NextResponse.json({
      success: true,
      messages: replies.slice(start),
      isAgentLive: session.isAgentLive,
      shortCode: session.shortCode,
    }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (err: any) {
    console.error('[ChatSyncAPI Error]:', err);
    return NextResponse.json({ success: false, error: 'Chat unavailable' }, { status: 500 });
  }
}
