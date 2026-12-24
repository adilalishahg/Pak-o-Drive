import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { purgeCacheTags } from '@/lib/cache';
import dbConnect from '../../../lib/mongodb';
import SiteInfo from '../../../models/SiteInfo';
import { isAdminAuthenticated } from '@/lib/adminAuth';

export async function GET() {
  try {
    await dbConnect();
    let info = await SiteInfo.findOne({}).lean();
    if (!info) info = await SiteInfo.create({});
    return NextResponse.json(
      { success: true, data: info },
      {
        headers: {
          'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600',
        },
      }
    );
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }
  try {
    await dbConnect();
    const body = await request.json();
    delete body._id; delete body.__v; delete body.createdAt;
    const info = await SiteInfo.findOneAndUpdate(
      {},
      { $set: body },
      { upsert: true, new: true, runValidators: true }
    );
    purgeCacheTags('site-info');
    try {
      revalidatePath('/', 'layout');
    } catch (err) {
      console.warn('Revalidation warning for site-info:', err);
    }
    return NextResponse.json({ success: true, message: 'Site info saved!', data: info });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
