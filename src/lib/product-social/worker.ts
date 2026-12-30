import dbConnect from '@/lib/mongodb';
import Product from '@/models/Product';
import Job from '@/models/ProductSocialJob';
import SiteInfo from '@/models/SiteInfo';
import { isPublished, purchasable, platforms, absoluteMedia, productCaption, socialPrice, correspondingTikTokJobQuery, type Platform, type SocialProduct } from './content';
import { configured } from './config';
import { socialWhatsAppContact } from './contact';
import { publishProduct, refreshBufferStatus, UnknownSubmission, ChannelUnavailable, ProductChangedBeforePublish, safeProviderError, verifyTarget } from './providers';
import { productRotationSlot, selectRotationProduct, rotationJobId } from './rotation';

export { enqueue } from './queue';
import { discoverNewProducts } from './queue';
import { dispatchPerPlatform, summarizeBatch, type DispatchOutcome } from './batch';
import { inspectDispatchWork } from './preflight';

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
  if(discover && process.env.PRODUCT_SOCIAL_AUTO_PUBLISH!=='true') return {status:'disabled',results:[],processed:0};
  await dbConnect();
  if(discover) {await discoverNewProducts(); await enqueueDailyRotation();}
  await Job.updateMany({kind:'rotation',status:'pending',rotationExpiresAt:{$lte:new Date()}},{$set:{status:'skipped',error:'Promotion window elapsed; no late automatic repost.'}});
  // A crashed/expired worker may have already submitted a post; never silently repost.
  await Job.updateMany({status:'processing',lockedAt:{$lt:new Date(Date.now()-15*60*1000)}},{$set:{status:'needs_review',error:'Interrupted dispatch; check provider before retrying.'}});
  // Refresh a bounded batch of provider submissions; status polling is read-only and never resubmits.
  const submitted=await Job.find({status:'submitted',provider:'buffer'}).sort({updatedAt:1}).limit(4).lean();
  await Promise.allSettled(submitted.map(async job=>{
    try{
      const {status,postUrl}=await refreshBufferStatus(String(job.externalId),job.platform as Platform);
      if(status==='sent' && postUrl) await Job.updateOne({_id:job._id,status:'submitted'},{$set:{status:'published',providerState:'sent',error:'',postUrl}});
      else if(status==='sent') await Job.updateOne({_id:job._id,status:'submitted'},{$set:{providerState:'sent',error:'Buffer reports sent; public post link not available.'}});
      else if(status==='failed'||status==='error') await Job.updateOne({_id:job._id,status:'submitted'},{$set:{status:'needs_review',providerState:status,error:'Buffer reports failed; check provider history before reposting.'}});
      else await Job.updateOne({_id:job._id},{$set:{updatedAt:new Date(),...(status?{providerState:status}:{})}});
    }catch{await Job.updateOne({_id:job._id},{$set:{updatedAt:new Date()}});}
  }));
  const ready=platforms.filter(configured);
  if(!ready.length) return {status:'not_configured',results:[],processed:0};
  // One Facebook job and one TikTok job may progress together. Never process a backlog in a burst.
  const outcomes=await dispatchPerPlatform(ready,dispatchNextPlatform);
  return summarizeBatch(outcomes);
}

async function dispatchNextPlatform(platform:Platform):Promise<DispatchOutcome> {
  const now=new Date();
  const acceptedStatus=['submitted','published','needs_review'];
  const lastTenMinutes=new Date(now.getTime()-10*60*1000);
  const lastDay=new Date(now.getTime()-24*60*60*1000);
  const query={status:'pending',platform,$or:[{kind:{$ne:'rotation'}},{rotationExpiresAt:{$gt:now}}]};
  // A channel without due work never needs the cooldown or rolling-day history scans.
  // Processing lock, cooldown and cap are all still checked before provider preflight/atomic claim.
  const preflight=await inspectDispatchWork({
    hasProcessing:async()=>Boolean(await Job.exists({platform,status:'processing'})),
    findPending:async()=>await Job.findOne(query).sort({createdAt:1}).select('_id').lean(),
    hasCooldown:async()=>Boolean(await Job.exists({platform,status:{$in:acceptedStatus},lockedAt:{$gte:lastTenMinutes}})),
    atDailyCap:async()=>await Job.countDocuments({platform,status:{$in:acceptedStatus},lockedAt:{$gte:lastDay}})>=8,
  });
  if(preflight.status!=='ready') return {platform,status:preflight.status};
  const next=preflight.next;
  // Preflight before spending media resources or consuming a job attempt. A disconnected
  // channel stays queued for the owner to reconnect while healthy channels keep working.
  try { await verifyTarget(platform); }
  catch(e){
    const error=safeProviderError(e);
    await Job.updateOne({_id:next._id,status:'pending'},{$set:{error}});
    return {platform,status:'blocked',error};
  }
  const job=await Job.findOneAndUpdate({ ...query, _id:next._id, $or:[{kind:{$ne:'rotation'}},{rotationExpiresAt:{$gt:new Date()}}] },{$set:{status:'processing',lockedAt:new Date(),error:''},$inc:{attempts:1}},{new:true}).lean();
  if(!job) return {platform,status:'idle'};
  const id=String(job._id), lock=job.lockedAt;
  const finish=async (data:Record<string,unknown>)=>Job.updateOne({_id:id,status:'processing',lockedAt:lock},{$set:data});
  try {
    const p=await Product.findById(job.productId).lean() as unknown as SocialProduct|null;
    if(!p || !isPublished(p) || !purchasable(p) || !absoluteMedia(p.image)) {
      await finish({status:'skipped',error:'Product is hidden, unavailable or lacks a valid photo.'});
      return {platform,status:'skipped',id};
    }
    if(job.kind==='rotation' && job.rotationExpiresAt && new Date(job.rotationExpiresAt)<=new Date()) {
      await finish({status:'skipped',error:'Promotion window elapsed; no late automatic repost.'});
      return {platform,status:'skipped',id};
    }
    const kind=job.kind==='rotation'?'rotation':'launch';
    // Read only the public store's WhatsApp field, not private admin/payment or customer numbers.
    const readContact=async()=>socialWhatsAppContact((await SiteInfo.findOne({}).select('whatsapp -_id').lean())?.whatsapp);
    const contact=await readContact();
    const assertCurrent=async()=>{
      const latest=await Product.findById(job.productId).lean() as unknown as SocialProduct|null;
      const latestContact=await readContact();
      if(!latest||!isPublished(latest)||!purchasable(latest)||latest.image!==p.image||latest.name!==p.name||socialPrice(latest)?.label!==socialPrice(p)?.label||
        latestContact.digits!==contact.digits||productCaption(latest,platform,kind,undefined,latestContact)!==productCaption(p,platform,kind,undefined,contact)||
        (job.kind==='rotation' && job.rotationExpiresAt && new Date(job.rotationExpiresAt)<=new Date())) {
        throw new ProductChangedBeforePublish();
      }
    };
    // Recheck after rendering/uploading and just before the actual provider publication.
    const findMatchingTikTok=async()=>{
      if(platform!=='facebook') return undefined;
      const query=correspondingTikTokJobQuery({productId:String(job.productId),kind:job.kind,rotationSlot:job.rotationSlot});
      if(!query) return undefined;
      const match=await Job.findOne(query).select('postUrl').lean();
      return match?.postUrl||undefined;
    };
    const result=await publishProduct(p,platform,kind,undefined,assertCurrent,findMatchingTikTok,contact);
    await finish({...result,error:''});
    return {platform,status:result.status,id};
  } catch(e) {
    const error=safeProviderError(e);
    const status=e instanceof UnknownSubmission?'needs_review':e instanceof ChannelUnavailable||e instanceof ProductChangedBeforePublish?'pending':'failed';
    await finish({status,error});
    return {platform,status:status==='pending'?'blocked':status,id,error};
  }
}

export async function retryJob(id:string) {
  await dbConnect();
  const result=await Job.updateOne({_id:id,status:{$in:['failed','skipped']},externalId:{$in:['',null]},$or:[{kind:{$ne:'rotation'}},{rotationExpiresAt:{$gt:new Date()}}]},{$set:{status:'pending',error:''}});
  return result.modifiedCount===1;
}
