import { NextResponse } from 'next/server';
import dbConnect from '@/lib/mongodb';
import { getActiveCommercePolicy } from '@/lib/commerce/policyService';

export const dynamic = 'force-dynamic';

/**
 * Public read-only endpoint exposing the active non-sensitive shipping, return,
 * and payment discount configuration for storefront pages, cart, checkout, and badges.
 */
export async function GET() {
  try {
    await dbConnect();
    const { policy, source } = await getActiveCommercePolicy();
    return NextResponse.json(
      {
        success: true,
        source,
        version: policy.version,
        data: {
          shippingZones: policy.shippingZones.filter((z) => z.isActive),
          defaultShippingFee: policy.defaultShippingFee,
          defaultFreeThreshold: policy.defaultFreeThreshold,
          defaultDeliveryEstimate: policy.defaultDeliveryEstimate,
          paymentDiscounts: (policy.paymentDiscounts || []).filter((d) => d.enabled),
          returnPolicy: policy.returnPolicy,
          codVerification: {
            enabled: policy.codVerification?.enabled,
            thresholdAmount: policy.codVerification?.thresholdAmount,
          },
        },
      },
      { headers: { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300' } }
    );
  } catch (error) {
    console.error('Error fetching active commerce policy:', error);
    return NextResponse.json({ success: false, error: 'Policy unavailable.' }, { status: 500 });
  }
}
