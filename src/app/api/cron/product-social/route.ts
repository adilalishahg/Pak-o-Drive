import { timingSafeEqual } from 'node:crypto';
import { runProductSocial } from '@/lib/product-social/worker';
export const dynamic='force-dynamic';
export const maxDuration=300;
// Separate switch/secret so enabling product publishing never resumes unrelated legacy cron jobs.
export async function POST(request:Request) {
  const expected=process.env.PRODUCT_SOCIAL_CRON_SECRET?.trim();
  const header=request.headers.get('authorization')||'';
  const provided=header.startsWith('Bearer ')?header.slice(7).trim():'';
  if(!expected) return Response.json({status:'not_configured'},{status:503});
  const a=Buffer.from(expected), b=Buffer.from(provided);
  if(a.length!==b.length || !timingSafeEqual(a,b)) return Response.json({status:'unauthorized'},{status:401});
  try{return Response.json(await runProductSocial({discover:true}),{headers:{'Cache-Control':'no-store'}});}
  catch{return Response.json({status:'failed'},{status:500});}
}
