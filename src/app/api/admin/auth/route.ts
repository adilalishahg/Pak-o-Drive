import { checkRateLimit } from '@/lib/rateLimiter';
import { NextResponse } from 'next/server';
import {
  ADMIN_SESSION_COOKIE,
  adminSessionCookieOptions,
  createAdminSessionToken,
  hasAdminSessionSecret,
  isAdminAuthenticated,
  verifyAdminCredentials,
} from '@/lib/adminAuth';

export const dynamic = 'force-dynamic';

export async function GET() {
  const authenticated = await isAdminAuthenticated();
  return NextResponse.json(
    { authenticated },
    { headers: { 'Cache-Control': 'no-store, private' } }
  );
}

export async function POST(request: Request) {
  try {
    const quota = checkRateLimit(request, {limit: 10, windowMs: 60000, keyPrefix:'admin_login'});
    if (!quota.success) return NextResponse.json({success:false}, {status:429,headers:{'Retry-After':String(quota.reset)}});
    if (Number(request.headers.get('content-length') || 0) > 8192) return NextResponse.json({success:false},{status:413});
    const text = await request.text();
    if (text.length > 8192) return NextResponse.json({success:false},{status:413});
    let body:any;
    try { body=JSON.parse(text); } catch {body={};}
    const username = String(body?.username ?? '');
    const password = String(body?.password ?? '');

    if (!hasAdminSessionSecret()) {
      return NextResponse.json(
        {
          success: false,
          error: 'ADMIN_SESSION_SECRET (min 16 chars) is not configured on the server.',
        },
        { status: 503 }
      );
    }

    const auth = await verifyAdminCredentials(username, password);
    if (!auth.ok || !auth.username) {
      return NextResponse.json(
        { success: false, error: 'Invalid credentials.' },
        { status: 401 }
      );
    }

    const token = createAdminSessionToken(auth.username);
    const res = NextResponse.json({ success: true });
    res.cookies.set(ADMIN_SESSION_COOKIE, token, adminSessionCookieOptions());
    return res;
  } catch (err) {
    console.error('[admin/auth] Login error:', err);
    return NextResponse.json(
      { success: false, error: 'Authentication service error.' },
      { status: 500 }
    );
  }
}

export async function DELETE() {
  const res = NextResponse.json({ success: true });
  res.cookies.set(ADMIN_SESSION_COOKIE, '', adminSessionCookieOptions(0));
  return res;
}
