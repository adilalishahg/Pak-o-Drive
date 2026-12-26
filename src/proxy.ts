import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

/**
 * Known social media and chat link preview crawlers
 */
const SOCIAL_BOTS = [
  'whatsapp',
  'facebookexternalhit',
  'facebot',
  'twitterbot',
  'linkedinbot',
  'telegrambot',
  'slackbot',
  'discordbot',
];

/**
 * Next.js 16 Proxy Convention (formerly Middleware)
 * 1. Enforces canonical www host (https://pakodrive.pk -> https://www.pakodrive.pk, 308 permanent).
 * 2. Serves lightweight OG crawler HTML for social media bots only.
 */
export function proxy(request: NextRequest) {
  const host = (request.headers.get('host') || '').toLowerCase().split(':')[0];

  // Canonical host enforcement: permanent redirect apex domain -> www
  if (host === 'pakodrive.pk') {
    const redirectUrl = new URL('https://www.pakodrive.pk/');
    redirectUrl.pathname = request.nextUrl.pathname;
    redirectUrl.search = request.nextUrl.search;
    return NextResponse.redirect(redirectUrl, 308);
  }

  const userAgent = request.headers.get('user-agent')?.toLowerCase() || '';

  // Fast check: is this a social preview crawler?
  const isSocialCrawler = SOCIAL_BOTS.some((bot) => userAgent.includes(bot));
  if (!isSocialCrawler) {
    return NextResponse.next();
  }

  const { pathname } = request.nextUrl;

  // Don't intercept static assets, APIs, feeds, sitemaps, or files with extensions
  if (
    pathname.startsWith('/_next') ||
    pathname.startsWith('/api') ||
    pathname.startsWith('/feeds') ||
    pathname.includes('.')
  ) {
    return NextResponse.next();
  }

  // Rewrite to the lightweight OG crawler response
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-og-target-path', pathname);

  const url = request.nextUrl.clone();
  url.pathname = '/api/og/crawler';
  url.search = `?path=${encodeURIComponent(pathname)}`;

  return NextResponse.rewrite(url, {
    request: {
      headers: requestHeaders,
    },
  });
}

export const config = {
  matcher: [
    '/((?!api|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|avif|ico|css|js|woff|woff2|ttf|xml|txt|json|map)$).*)',
  ],
};
