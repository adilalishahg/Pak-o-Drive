import { verifyCronRequest } from '@/lib/cronAuth';
import { runProductSocial } from '@/lib/product-social/worker';
export const dynamic='force-dynamic';
export const maxDuration=300;
export async function POST(request:Request) {
  const rejection=verifyCronRequest(request);
  if(rejection) return rejection;
  try{return Response.json(await runProductSocial({discover:true}),{headers:{'Cache-Control':'no-store'}});}
  catch{return Response.json({status:'failed'},{status:500});}
}
