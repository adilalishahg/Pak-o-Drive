import { isAdminAuthenticated } from '@/lib/adminAuth';
import dbConnect from '@/lib/mongodb';
import Product from '@/models/Product';
import Job from '@/models/ProductSocialJob';
import { platforms, siteUrl } from '@/lib/product-social/content';
import { isSameOriginAdminRequest } from '@/lib/product-social/requestAuth';
import { channelStatuses, configured } from '@/lib/product-social/config';
import { verifyTarget, safeProviderError } from '@/lib/product-social/providers';
import { enqueue, retryJob,runProductSocial } from '@/lib/product-social/worker';
export const dynamic='force-dynamic';
export const maxDuration=300;

export async function GET(){
  if(!(await isAdminAuthenticated()))return Response.json({error:'Unauthorized'},{status:401});
  try{
    await dbConnect();
    const jobs=await Job.find().sort({createdAt:-1}).limit(200).lean();
    const products=await Product.find({status:'published',seoNoIndex:{$ne:true}}).select('name slug price stock image variants').sort({createdAt:-1}).limit(200).lean();
    return Response.json({config:channelStatuses(),jobs,products},{headers:{'Cache-Control':'no-store'}});
  }catch{return Response.json({error:'Unable to load social queue'},{status:500});}
}
export async function POST(request:Request){
  if(!(await isAdminAuthenticated()))return Response.json({error:'Unauthorized'},{status:401});
  // Cookie-authenticated side effects only from same-origin admin page.
  if(!isSameOriginAdminRequest(request,siteUrl())) return Response.json({error:'Invalid origin'},{status:403});
  let body:any; try{body=await request.json();}catch{return Response.json({error:'Invalid JSON'},{status:400});}
  try{
    if(body.action==='verify'){
      const results=await Promise.all(platforms.map(async platform=>{
        if(!configured(platform)) return {platform,ok:false,error:'Disabled or not configured'};
        try{return {platform,ok:true,...await verifyTarget(platform)};}catch(e){return {platform,ok:false,error:safeProviderError(e)};}
      }));
      return Response.json({results});
    }
    if(body.action==='enqueue'&&typeof body.productId==='string'&&/^[a-f0-9]{24}$/i.test(body.productId)&&Array.isArray(body.platforms)){
      const selected=platforms.filter(p=>body.platforms.includes(p));
      if(!selected.length)return Response.json({error:'Select at least one platform'},{status:400});
      await enqueue(body.productId,selected);
      return Response.json({status:'queued'});
    }
    if(body.action==='retry'&&typeof body.id==='string'&&/^(?:[a-f0-9]{24}:(?:facebook|instagram|tiktok)|rotation:[0-9]{8}-(?:12|19):(?:facebook|tiktok))$/i.test(body.id)){
      return Response.json({status:await retryJob(body.id)?'queued':'unchanged'});
    }
    if(body.action==='run') return Response.json(await runProductSocial());
    return Response.json({error:'Invalid action'},{status:400});
  }catch{return Response.json({error:'Could not complete action; check product or channel configuration'},{status:400});}
}
