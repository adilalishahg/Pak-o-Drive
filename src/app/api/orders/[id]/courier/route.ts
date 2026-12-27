import { NextRequest, NextResponse } from 'next/server';
import dbConnect from '@/lib/mongodb';
import Order from '@/models/Order';
import { getCourierTrackingUrl } from '@/lib/couriers';
import { CourierProvider } from '@/lib/couriers/types';
import { isAdminAuthenticated } from '@/lib/adminAuth';
import { PRE_DISPATCH } from '@/lib/commerce/adminOrderService';

const providers = ['TCS','Leopards','Trax','PostEx','CallCourier','Manual'];
export async function POST(req: NextRequest,{params}:{params:Promise<{id:string}>}) {
  if (!(await isAdminAuthenticated())) return NextResponse.json({success:false,error:'Unauthorized'},{status:401});
  try {
    const {id} = await params;
    const body = await req.json();
    const courier = body?.courier as CourierProvider;
    const cn = typeof body?.trackingNumber === 'string' ? body.trackingNumber.trim() : '';
    if (!providers.includes(courier) || !/^[A-Za-z0-9][A-Za-z0-9-]{3,39}$/.test(cn) || body.confirmed !== true) {
      return NextResponse.json({success:false,error:'Enter and confirm the real consignment number from the selected courier or local rider.'},{status:400});
    }
    await dbConnect();
    const order = await Order.findById(id);
    if (!order) return NextResponse.json({success:false,error:'Order not found.'},{status:404});
    if (order.paymentMethod !== 'COD' && order.paymentStatus !== 'paid') return NextResponse.json({success:false,error:'Verify online payment first.'},{status:409});
    if (order.trackingVerified) {
      if (order.courierName === courier && order.trackingNumber === cn) return NextResponse.json({success:true,data:order});
      return NextResponse.json({success:false,error:'Tracking already recorded. Review with courier before making changes.'},{status:409});
    }
    if (![...PRE_DISPATCH,'On the Way','Shipped'].includes(order.status)) return NextResponse.json({success:false,error:'Order cannot be booked from this status.'},{status:409});
    const duplicate = await Order.exists({_id:{$ne:id},courierName:courier,trackingNumber:cn});
    if (duplicate) return NextResponse.json({success:false,error:'Tracking number belongs to another order.'},{status:409});
    const updated = await Order.findOneAndUpdate({_id:id,status:order.status,trackingVerified:{$ne:true}},
      {$set:{courierName:courier,trackingNumber:cn,trackingUrl:courier==='Manual'?'':getCourierTrackingUrl(courier,cn),trackingVerified:true,bookingStatus:'booked'},$push:{statusHistory:{status:order.status,changedAt:new Date(),note:'Courier consignment confirmed manually',actor:'admin'}}},{new:true,runValidators:true});
    if (!updated) return NextResponse.json({success:false,error:'Order changed. Refresh and retry.'},{status:409});
    return NextResponse.json({success:true,data:updated});
  } catch (error) {
    console.error('Courier confirmation failed:',error);
    return NextResponse.json({success:false,error:'Could not record courier tracking.'},{status:500});
  }
}
