import { NextResponse } from 'next/server';
import {
  fetchDashboardAnalytics,
  trackAnalyticsInteraction,
  trackAnalyticsInteractionsBatch,
} from '@/lib/analytics/analyticsService';
import { isAdminAuthenticated } from '@/lib/adminAuth';

export async function GET(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }
  try {
    const { searchParams } = new URL(request.url);
    const range = searchParams.get('range') || '7days';

    const data = await fetchDashboardAnalytics(range);

    return NextResponse.json({
      success: true,
      data
    });
  } catch (error: any) {
    console.error('Error fetching dashboard analytics:', error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    // Support batched analytics payloads (1 HTTP request + 1 MongoDB insertMany write)
    if (Array.isArray(body?.batch)) {
      const events = body.batch.slice(0, 25);
      const { recorded } = await trackAnalyticsInteractionsBatch(events);
      return NextResponse.json({ success: true, recorded, total: events.length });
    }
    const doc = await trackAnalyticsInteraction(body);

    return NextResponse.json({ success: true, doc });
  } catch (error: any) {
    console.error('Error recording analytics event:', error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
