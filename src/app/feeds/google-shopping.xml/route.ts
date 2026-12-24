import { NextResponse } from 'next/server';
import { buildGoogleMerchantFeed } from '@/lib/seo/merchantFeed';

export const revalidate = 3600;

export async function GET() {
  try {
    const { xml } = await buildGoogleMerchantFeed();
    return new NextResponse(xml, {
      status: 200,
      headers: {
        'Content-Type': 'application/xml; charset=utf-8',
        'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400',
      },
    });
  } catch (error) {
    console.error('Error generating Google Shopping feed:', error);
    return new NextResponse('Internal Server Error', { status: 500 });
  }
}
