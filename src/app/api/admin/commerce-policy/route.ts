import { NextResponse } from 'next/server';
import dbConnect from '@/lib/mongodb';
import CommercePolicy from '@/models/CommercePolicy';
import { isAdminAuthenticated } from '@/lib/adminAuth';
import { CommercePolicyUpdateSchema } from '@/lib/commerce/validation';
import {
  getActiveCommercePolicy,
  getDraftCommercePolicy,
} from '@/lib/commerce/policyService';

export async function GET() {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }
  try {
    await dbConnect();
    const [{ policy: active, source }, draft] = await Promise.all([
      getActiveCommercePolicy(),
      getDraftCommercePolicy(),
    ]);
    return NextResponse.json({
      success: true,
      activeSource: source,
      active,
      draft,
    });
  } catch (error) {
    console.error('Error loading commerce policy:', error);
    return NextResponse.json({ success: false, error: 'Failed to load commerce policy.' }, { status: 500 });
  }
}

/**
 * Updates the DRAFT policy only — never silently alters live active shipping/discount rules.
 */
export async function PUT(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }
  try {
    await dbConnect();
    const rawBody = await request.json().catch(() => null);
    const parsed = CommercePolicyUpdateSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.issues[0]?.message || 'Invalid commerce policy configuration.' },
        { status: 400 }
      );
    }

    const existingDraft = await CommercePolicy.findOne({ key: 'draft' }).lean();
    const nextVersion = existingDraft ? (existingDraft.version || 1) + 1 : 1;

    const saved = await CommercePolicy.findOneAndUpdate(
      { key: 'draft' },
      {
        $set: {
          ...parsed.data,
          key: 'draft',
          status: 'draft',
          version: nextVersion,
          updatedBy: 'admin',
        },
      },
      { upsert: true, new: true, runValidators: true }
    );

    return NextResponse.json({
      success: true,
      message: 'Draft commerce policy saved. Active checkout rules remain unchanged until activated.',
      data: saved,
    });
  } catch (error) {
    console.error('Error saving draft commerce policy:', error);
    return NextResponse.json({ success: false, error: 'Failed to save commerce policy.' }, { status: 500 });
  }
}

/**
 * Explicitly promotes the validated DRAFT policy to ACTIVE (bumps version).
 */
export async function POST(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }
  try {
    await dbConnect();
    const body = await request.json().catch(() => ({}));
    if ((body as Record<string, unknown>)?.confirmActivation !== true) {
      return NextResponse.json(
        { success: false, error: 'Explicit confirmActivation: true is required to activate policy changes.' },
        { status: 400 }
      );
    }

    const draft = await CommercePolicy.findOne({ key: 'draft' }).lean();
    if (!draft) {
      return NextResponse.json({ success: false, error: 'No draft commerce policy found to activate.' }, { status: 404 });
    }

    const active = await CommercePolicy.findOne({ key: 'active' }).lean();
    const nextVersion = active ? (active.version || 1) + 1 : 1;

    const promoted = await CommercePolicy.findOneAndUpdate(
      { key: 'active' },
      {
        $set: {
          shippingZones: draft.shippingZones,
          defaultShippingFee: draft.defaultShippingFee,
          defaultFreeThreshold: draft.defaultFreeThreshold,
          defaultDeliveryEstimate: draft.defaultDeliveryEstimate,
          productShippingRestrictions: draft.productShippingRestrictions || [],
          promotionalShippingRules: draft.promotionalShippingRules || [],
          paymentDiscounts: draft.paymentDiscounts || [],
          returnPolicy: draft.returnPolicy,
          codVerification: draft.codVerification,
          key: 'active',
          status: 'active',
          version: nextVersion,
          updatedBy: 'admin',
        },
      },
      { upsert: true, new: true, runValidators: true }
    );

    return NextResponse.json({
      success: true,
      message: `Commerce policy v${nextVersion} activated.`,
      data: promoted,
    });
  } catch (error) {
    console.error('Error activating commerce policy:', error);
    return NextResponse.json({ success: false, error: 'Failed to activate commerce policy.' }, { status: 500 });
  }
}
