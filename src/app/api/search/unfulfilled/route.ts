import { NextResponse } from 'next/server';
import { isAdminAuthenticated } from '@/lib/adminAuth';
import { normalizeSearchQuery, readSearchLogBody } from '@/lib/searchSafety';
import { checkSearchRateLimit } from '@/lib/searchRateLimit';

interface UnfulfilledLog {
  query: string;
  timestamp: string;
}

// Keep recent 200 unfulfilled searches in memory; do not retain IPs or user agents.
const unfulfilledSearches: UnfulfilledLog[] = [];
const noStore = { 'Cache-Control': 'private, no-store' };

export async function POST(request: Request) {
  const quota = checkSearchRateLimit(request, 'unfulfilled');
  if (!quota.allowed) return NextResponse.json({ success: false, error: 'Too many search reports.' }, {
    status: 429, headers: { ...noStore, 'Retry-After': String(quota.retryAfter) },
  });

  if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    return NextResponse.json({ success: false, error: 'JSON required.' }, { status: 415, headers: noStore });
  }

  try {
    const body = await readSearchLogBody(request);
    const query = typeof body === 'object' && body !== null && !Array.isArray(body) && 'query' in body
      ? normalizeSearchQuery(body.query) : null;
    if (!query || query.length < 3) return NextResponse.json({ success: false, error: 'Invalid search query.' }, { status: 400, headers: noStore });

    // Accidental contact information typed into the search field is not a product lead.
    if (query.includes('@') || /(?:\d[\s().+-]*){8,}/.test(query)) {
      return NextResponse.json({ success: true, logged: false }, { headers: noStore });
    }

    const now = Date.now();
    const isRecentDuplicate = unfulfilledSearches.some(
      l => l.query.toLowerCase() === query.toLowerCase() && now - Date.parse(l.timestamp) < 10_000
    );
    if (!isRecentDuplicate) {
      unfulfilledSearches.unshift({ query, timestamp: new Date(now).toISOString() });
      if (unfulfilledSearches.length > 200) unfulfilledSearches.pop();
    }

    return NextResponse.json({ success: true, logged: !isRecentDuplicate }, { headers: noStore });
  } catch {
    return NextResponse.json({ success: false, error: 'Invalid search report.' }, { status: 400, headers: noStore });
  }
}

export async function GET() {
  if (!(await isAdminAuthenticated())) return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401, headers: noStore });
  return NextResponse.json({
    success: true,
    total: unfulfilledSearches.length,
    recentSearches: unfulfilledSearches.slice(0, 50),
  }, { headers: noStore });
}
