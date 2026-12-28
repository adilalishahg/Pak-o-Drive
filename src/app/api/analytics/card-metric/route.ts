import { NextRequest, NextResponse } from 'next/server';
import { isAdminAuthenticated } from '@/lib/adminAuth';
import { fetchCardMetric } from '@/lib/analytics/analyticsService';
import { normalizeRange } from '@/lib/analytics/metrics';

export async function GET(request: NextRequest) {
  if (!(await isAdminAuthenticated())) return NextResponse.json({success:false,error:'Unauthorized'},{status:401});
  const type=request.nextUrl.searchParams.get('type') || 'revenue';
  const range=normalizeRange(request.nextUrl.searchParams.get('range') || 'today');
  if(!range) return NextResponse.json({success:false,error:'Invalid time range'},{status:400});
  try {
    const value=await fetchCardMetric(type,range);
    if(value===undefined) return NextResponse.json({success:false,error:'Invalid metric type'},{status:400});
    return NextResponse.json({success:true,type,range,value});
  } catch {
    return NextResponse.json({success:false,error:'Analytics unavailable',value:null},{status:500});
  }
}
