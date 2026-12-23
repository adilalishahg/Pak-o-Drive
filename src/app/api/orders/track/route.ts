import { NextResponse } from 'next/server';
import { checkRateLimit } from '@/lib/rateLimiter';
import dbConnect from '@/lib/mongodb';
import Order from '@/models/Order';

export async function POST(request: Request) {
  const quota = checkRateLimit(request, {limit:10,windowMs:60000,keyPrefix:'track'});
  if (!quota.success) return NextResponse.json({success:false,error:'Try again in a minute.'},{status:429});
  const body = await request.json().catch(()=>null);
  const text = (v: unknown) => typeof v === 'string' ? v.trim() : '';
  const email = text(body?.email);
  const phone = text(body?.phone);
  const code = text(body?.code).replace(/^#/,'').toLowerCase();
  if (!/^[a-f0-9]{8}$/.test(code) || !(email || phone) || email.length > 254 || phone.length > 32) {
    return NextResponse.json({success:false,error:'Enter your 8-character order number and checkout email or phone.'},{status:400});
  }
  try {
    await dbConnect();
    const match = email ? {'customerDetails.email':email} : {'customerDetails.phone':phone};
    const order = await Order.findOne({...match,
      $expr:{$eq:[{$substrBytes:[{$toString:'$_id'},16,8]},code]}
    }).collation({locale:'en',strength:2}).select('status createdAt items.name items.price items.quantity items.image totalAmount statusHistory.status statusHistory.changedAt').lean();
    if (!order) return NextResponse.json({success:false,error:'No matching order.'},{status:404});
    return NextResponse.json({success:true,data:[{...order,_id:code}]},{headers:{'Cache-Control':'private, no-store'}});
  } catch {
    return NextResponse.json({success:false,error:'Tracking unavailable.'},{status:503});
  }
}
