import { NextResponse } from 'next/server';
import { buildCategoriesSitemapXml } from '@/lib/seo/sitemapBuilder';

export const revalidate = 1800;

export async function GET() {
  try {
    const xml = await buildCategoriesSitemapXml();
    return new NextResponse(xml, {
      status: 200,
      headers: {
        'Content-Type': 'application/xml; charset=utf-8',
        'Cache-Control': 'public, s-maxage=1800, stale-while-revalidate=86400',
      },
    });
  } catch (error) {
    console.error('Error generating categories sitemap:', error);
    return new NextResponse('Internal Server Error', { status: 500 });
  }
}
