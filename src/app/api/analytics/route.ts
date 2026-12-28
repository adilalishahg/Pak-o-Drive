import { NextResponse } from 'next/server';
import { fetchDashboardAnalytics, trackAnalyticsInteractionsBatch } from '@/lib/analytics/analyticsService';
import { normalizeRange } from '@/lib/analytics/metrics';
import { isAdminAuthenticated } from '@/lib/adminAuth';
import { checkRateLimit } from '@/lib/rateLimiter';

export async function GET(request: Request) {
  if (!(await isAdminAuthenticated())) return NextResponse.json({success:false,error:'Unauthorized'},{status:401});
  const {searchParams}=new URL(request.url);
  const range=normalizeRange(searchParams.get('range')||searchParams.get('timeframe')||'7days');
  if(!range) return NextResponse.json({success:false,error:'Invalid time range'},{status:400});
  try {
    return NextResponse.json({success:true,data:await fetchDashboardAnalytics(range)});
  } catch {
    return NextResponse.json({success:false,error:'Analytics unavailable'},{status:500});
  }
}

export async function POST(request: Request) {
  if(request.headers.get('dnt')==='1'||request.headers.get('sec-gpc')==='1') return NextResponse.json({success:true,recorded:0});
  if(request.headers.get('sec-fetch-site')==='cross-site') return NextResponse.json({success:false,error:'Forbidden'},{status:403});
  const limit=checkRateLimit(request,{keyPrefix:'first-party-analytics',limit:60,windowMs:60000});
  if(!limit.success) return NextResponse.json({success:false,error:'Rate limit'},{status:429,headers:{'Retry-After':String(limit.reset)}});
  try {
    if(Number(request.headers.get('content-length')||0)>20000) return NextResponse.json({success:false,error:'Payload too large'},{status:413});
    // Bound even chunked bodies (Content-Length may be absent).
    const reader=request.body?.getReader();
    if(!reader) return NextResponse.json({success:false,error:'Invalid payload'},{status:400});
    const decoder=new TextDecoder(); let bytes=0,text='';
    while(true){
      const {value,done}=await reader.read(); if(done) break;
      bytes+=value.byteLength;
      if(bytes>20000){await reader.cancel();return NextResponse.json({success:false,error:'Payload too large'},{status:413});}
      text+=decoder.decode(value,{stream:true});
    }
    text+=decoder.decode();
    let body:unknown;
    try{body=JSON.parse(text);}catch{return NextResponse.json({success:false,error:'Invalid payload'},{status:400});}
    const batch=(body&&typeof body==='object'&&'batch' in body)?body.batch:[body];
    if(!Array.isArray(batch)||batch.length>25) return NextResponse.json({success:false,error:'Invalid batch'},{status:400});
    const {recorded}=await trackAnalyticsInteractionsBatch(batch);
    return NextResponse.json({success:true,recorded,total:batch.length});
  } catch {
    return NextResponse.json({success:false,error:'Analytics unavailable'},{status:500});
  }
}
