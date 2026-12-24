import { NextResponse } from 'next/server';
import dbConnect from '@/lib/mongodb';
import WhatsAppRule, { DEFAULT_WHATSAPP_RULES } from '@/models/WhatsAppRule';
import { isAdminAuthenticated } from '@/lib/adminAuth';

export async function POST() {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }
  try {
    await dbConnect();
    await WhatsAppRule.deleteMany({});
    const seeded = await WhatsAppRule.insertMany(DEFAULT_WHATSAPP_RULES);

    return NextResponse.json({
      success: true,
      data: seeded,
      message: 'Reset to default Pakistani e-commerce rules successfully.',
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
