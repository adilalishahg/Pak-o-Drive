import dbConnect from '@/lib/mongodb';
import Product from '@/models/Product';
import Job from '@/models/ProductSocialJob';
import { isPublished, purchasable, platforms, absoluteMedia, type Platform, type SocialProduct } from './content';
import { configured, platformEnabled } from './config';
import { publishProduct, refreshBufferStatus, UnknownSubmission } from './providers';
import { productRotationSlot, selectRotationProduct, rotationJobId } from './rotation';

export async function enqueue(productId:string, selected:readonly Platform[]=platforms) {
  await dbConnect();
  const p=await Product.findById(productId).select('name status seoNoIndex stock price image variants').lean() as unknown as SocialProduct|null;
  if(!p || !isPublished(p)) throw new Error('Only published, indexable products can be queued');
  const enabled=selected.filter(platformEnabled);
  if(!enabled.length) throw new Error('Select at least one approved social platform');
  for (const platform of enabled) {
    // Deterministic primary key and atomic upsert prevent duplicate posts under concurrent requests.
    try{await Job.updateOne({_id:productId+':'+platform},{$setOnInsert:{productId,platform,status:'pending',attempts:0}},{upsert:true});}
    catch(e:any){if(e?.code!==11000) throw e;}
  }
}
export async function discoverNewProducts() {
  const ready=platforms.filter(configured);
  if(!ready.length) return 0;
  const items=await Product.find({socialPublishAt:{$exists:true},socialEnqueuedAt:{$exists:false},status:'published',seoNoIndex:{$ne:true}}).select('_id').sort({socialPublishAt:1}).limit(30).lean();
  for (const p of items) {
    try {
      await enqueue(String(p._id),ready);
      await Product.updateOne({_id:p._id},{$set:{socialEnqueuedAt:new Date()}});
    } catch { /* Leave marker available to retry; never abort store publication. */ }
  }
  return items.length;
}
/** A single product per local slot, with one durable job per approved channel. */
export async function enqueueDailyRotation(now=new Date()) {
  if(process.env.PRODUCT_SOCIAL_ROTATION_ENABLED==='false') return;
  const slot=productRotationSlot(now);
  const ready=platforms.filter(p=>p!=='instagram'&&configured(p));
  if(!slot || !ready.length) return;
  // The same slot key survives concurrent invocations and partial failures.
  const existing=await Job.findOne({rotationSlot:slot.id}).select('productId').lean();
  let productId=existing?.productId as string|undefined;
  if(!productId){
    const items=await Product.find({status:'published',seoNoIndex:{$ne:true}}).select('_id name status seoNoIndex price stock variants image').sort({_id:1}).limit(500).lean() as unknown as SocialProduct[];
    if(!items.length) return;
    const ids=items.map(p=>String(p._id));
    const history=await Job.aggregate<{_id:string;last:Date}>([
      {$match:{productId:{$in:ids},platform:{$in:ready},status:{$in:['pending','processing','submitted','published','needs_review']}}},
      {$group:{_id:'$productId',last:{$max:'$createdAt'}}},
    ]);
    const picked=selectRotationProduct(items,new Map(history.map(h=>[h._id,new Date(h.last).getTime()])),now);
    if(!picked) return;
    productId=String(picked._id);
  }
  for(const platform of ready) {
    const id=rotationJobId(slot.id,platform);
    try{
      await Job.updateOne({_id:id},{$setOnInsert:{productId,platform,kind:'rotation',rotationSlot:slot.id,rotationExpiresAt:slot.expiresAt,status:'pending',attempts:0}},{upsert:true});
    }catch(e:any){if(e?.code!==11000) throw e;}
    // Re-read the first inserted slot's product to keep both platforms consistent under concurrency.
    const persisted=await Job.findById(id).select('productId').lean();
    if(persisted?.productId) productId=String(persisted.productId);
  }
}

export async function runProductSocial({discover=false}:{discover?:boolean}={}) {
  await dbConnect();
  if(discover && process.env.PRODUCT_SOCIAL_AUTO_PUBLISH!=='true') return {status:'disabled'};
  if(discover) {await discoverNewProducts(); await enqueueDailyRotation();}
  await Job.updateMany({kind:'rotation',status:'pending',rotationExpiresAt:{$lte:new Date()}},{$set:{status:'skipped',error:'Promotion window elapsed; no late automatic repost.'}});
  // A crashed/expired worker may have already submitted a post; never silently repost.
  await Job.updateMany({status:'processing',lockedAt:{$lt:new Date(Date.now()-15*60*1000)}},{$set:{status:'needs_review',error:'Interrupted dispatch; check provider before retrying.'}});
  const submitted=await Job.find({status:'submitted',provider:'buffer'}).sort({updatedAt:1}).limit(10).lean();
  for(const job of submitted){
    try{
      const {status,postUrl}=await refreshBufferStatus(String(job.externalId),job.platform as Platform);
      if(status==='sent') await Job.updateOne({_id:job._id,status:'submitted'},{$set:{status:'published',error:'',...(postUrl?{postUrl}:{})}});
      else if(status==='failed'||status==='error') await Job.updateOne({_id:job._id,status:'submitted'},{$set:{status:'needs_review',error:'Buffer reports failed; check provider history before reposting.'}});
      else await Job.updateOne({_id:job._id},{$set:{updatedAt:new Date()}});
    }catch{await Job.updateOne({_id:job._id},{$set:{updatedAt:new Date()}});}
  }
  const ready=platforms.filter(configured);
  if(!ready.length) return {status:'not_configured'};
  const job=await Job.findOneAndUpdate({status:'pending',platform:{$in:ready}},{$set:{status:'processing',lockedAt:new Date(),error:''},$inc:{attempts:1}},{new:true,sort:{createdAt:1}}).lean();
  if(!job) return {status:'idle'};
  const id=String(job._id), lock=job.lockedAt;
  const finish=async (data:Record<string,unknown>)=>Job.updateOne({_id:id,status:'processing',lockedAt:lock},{$set:data});
  try {
    const p=await Product.findById(job.productId).lean() as unknown as SocialProduct|null;
    if(!p || !isPublished(p) || !purchasable(p) || !absoluteMedia(p.image)) {
      await finish({status:'skipped',error:'Product is hidden, unavailable or lacks a valid photo.'});
      return {status:'skipped',id};
    }
    const result=await publishProduct(p,job.platform as Platform,job.kind==='rotation'?'rotation':'launch');
    await finish({...result,error:''});
    return {status:result.status,id};
  } catch(e) {
    // Providers redact raw errors; unexpected exceptions can include secrets, so do not expose them.
    const message=e instanceof UnknownSubmission?e.message:
      e instanceof Error && /^(Cloudinary|Primary photo|Upload the primary|Configured|Invalid configured|Buffer|Meta|Instagram)/.test(e.message) ? e.message.slice(0,250):'Dispatch failed; review channel configuration and logs.';
    const status=e instanceof UnknownSubmission?'needs_review':'failed';
    await finish({status,error:message});
    return {status,id};
  }
}
export async function retryJob(id:string) {
  await dbConnect();
  const result=await Job.updateOne({_id:id,status:{$in:['failed','skipped']},externalId:{$in:['',null]}},{$set:{status:'pending',error:''}});
  return result.modifiedCount===1;
}
