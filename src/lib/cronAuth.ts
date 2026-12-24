import { timingSafeEqual } from 'node:crypto';
import { NextResponse } from 'next/server';

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  return bufA.length === bufB.length && timingSafeEqual(bufA, bufB);
}

/**
 * Extracts bearer token STRICTLY from the Authorization header.
 * Never reads `?secret=` URL query parameters to avoid leaking secrets into
 * server access logs, CDN logs, browser histories, or Referer headers.
 */
function extractBearerToken(request: Request): string {
  const authHeader = request.headers.get('authorization') || '';
  if (!authHeader.toLowerCase().startsWith('bearer ')) return '';
  return authHeader.slice(7).trim();
}

/**
 * Enforces DISABLE_CRON_JOBS kill switch and constant-time CRON_SECRET verification.
 * Returns a NextResponse on rejection, or null when authorized.
 */
export function verifyCronRequest(request: Request): NextResponse | null {
  if (process.env.DISABLE_CRON_JOBS === 'true') {
    return NextResponse.json(
      { success: false, disabled: true, error: 'Background cron jobs are disabled via DISABLE_CRON_JOBS.' },
      { status: 503, headers: { 'Cache-Control': 'no-store, private' } }
    );
  }

  const expected = process.env.CRON_SECRET?.trim();
  const provided = extractBearerToken(request);

  // Always fail closed if CRON_SECRET is missing in production (or whenever configured)
  if (!expected) {
    if (process.env.NODE_ENV === 'production') {
      return NextResponse.json(
        { success: false, error: 'Cron authentication is not configured.' },
        { status: 503, headers: { 'Cache-Control': 'no-store, private' } }
      );
    }
    return NextResponse.json(
      { success: false, error: 'Unauthorized cron request.' },
      { status: 401, headers: { 'Cache-Control': 'no-store, private' } }
    );
  }

  if (!provided || !safeEqual(provided, expected)) {
    return NextResponse.json(
      { success: false, error: 'Unauthorized cron request.' },
      { status: 401, headers: { 'Cache-Control': 'no-store, private' } }
    );
  }

  return null;
}
