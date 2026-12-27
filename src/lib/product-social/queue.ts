import dbConnect from '@/lib/mongodb';
import Product from '@/models/Product';
import Job from '@/models/ProductSocialJob';
import { isPublished, platforms, type Platform, type SocialProduct } from './content';
import { configured, platformEnabled } from './config';

export async function enqueue(productId:string, selected:readonly Platform[]=platforms) {
  await dbConnect();
  const p=await Product.findById(productId).select('name status seoNoIndex stock price image variants').lean() as unknown as SocialProduct|null;
  if(!p || !isPublished(p)) throw new Error('Only published, indexable products can be queued');
  const enabled=selected.filter(platformEnabled);
  if(!enabled.length) throw new Error('Select at least one approved social platform');
  for (const platform of enabled) {
    // One durable launch job per product and channel, including concurrent admin/cron requests.
    try{await Job.updateOne({_id:productId+':'+platform},{$setOnInsert:{productId,platform,kind:'launch',status:'pending',attempts:0}},{upsert:true});}
    catch(e:any){if(e?.code!==11000) throw e;}
  }
}

/** Best-effort immediate enqueuing after a product is saved; cron repairs any interrupted write. */
export async function queueNewlyPublishedProduct(productId:string) {
  if(process.env.PRODUCT_SOCIAL_AUTO_PUBLISH!=='true') return false;
  const enabled=platforms.filter(platformEnabled);
  const ready=enabled.filter(configured);
  if(!ready.length) return false;
  try {
    await dbConnect();
    const pending=await Product.exists({_id:productId,socialPublishAt:{$exists:true},socialEnqueuedAt:{$exists:false},status:'published',seoNoIndex:{$ne:true}});
    if(!pending) return false;
    await enqueue(productId,ready);
    // Keep the discovery marker available if an approved channel isn't configured yet.
    if(ready.length===enabled.length) await Product.updateOne({_id:productId,socialEnqueuedAt:{$exists:false}},{$set:{socialEnqueuedAt:new Date()}});
    return true;
  } catch {
    // Product publication must never be rolled back or fail due to the social queue.
    return false;
  }
}

export async function discoverNewProducts() {
  if(!platforms.some(configured)) return 0;
  const items=await Product.find({socialPublishAt:{$exists:true},socialEnqueuedAt:{$exists:false},status:'published',seoNoIndex:{$ne:true}}).select('_id').sort({socialPublishAt:1}).limit(30).lean();
  let queued=0;
  for (const p of items) if(await queueNewlyPublishedProduct(String(p._id))) queued++;
  return queued;
}
