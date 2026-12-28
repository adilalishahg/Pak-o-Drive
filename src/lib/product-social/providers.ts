import { isPublished, productCaption, purchasable, type Platform, type SocialProduct } from './content';
import { buffer, facebook, instagram, graphVersion, expectedAccount } from './config';
import { productPhoto, productVideo } from './media';
import { socialWhatsAppContact, type SocialWhatsAppContact } from './contact';

type Published = {status:'submitted'|'published',provider:string,externalId:string,postUrl?:string,providerState?:string};
export class UnknownSubmission extends Error {}
export class ChannelUnavailable extends Error {}
export class ProductChangedBeforePublish extends Error {}

// Fixed diagnostic categories only: do not expose provider bodies, credentials, URLs or raw tokens.
export function classifyBufferMutationError(type:unknown,message:unknown):Error {
  const t=typeof type==='string'&&['InvalidInputError','NotFoundError','UnauthorizedError','ForbiddenError','ReconnectRequiredError','RateLimitError','LimitError'].includes(type)?type:'';
  const m=typeof message==='string'?message.toLowerCase():'';
  if(/disconnect|reconnect|lost access|refresh.*connection|expired.*connection/.test(m)||/ReconnectRequired/.test(t)) return new ChannelUnavailable('Buffer channel disconnected; refresh its existing connection.');
  if(/permission|unauthori[sz]ed|forbidden|access token/.test(m)||/Unauthorized|Forbidden/.test(t)) return new ChannelUnavailable('Buffer rejected channel permissions; verify authorization.');
  if(/locked|queue.*paused|channel.*paused/.test(m)) return new ChannelUnavailable('Buffer channel is locked or paused; check channel settings.');
  if(/limit|quota|rate|too many/.test(m)||/Limit/.test(t)) return new Error('Buffer post limit reached; review rate or plan limits before retrying.');
  if(/media|asset|image|video|duration|dimension|mime|file/.test(m)) return new Error('Buffer rejected media; check file format, size, duration or dimensions.');
  if(/notification|scheduling|schedule|mode|share now/.test(m)) return new Error('Buffer rejected automatic scheduling mode; verify channel publishing support.');
  if(/caption|text.*length|character/.test(m)) return new Error('Buffer rejected caption or character limits.');
  if(/duplicate|already exists/.test(m)) return new UnknownSubmission('Buffer indicated a duplicate; verify provider history before any retry.');
  return new Error('Buffer refused post'+(t?' ('+t+')':'')+'; inspect channel and provider validation.');
}
export function safeProviderError(e:unknown):string {
  if(e instanceof ProductChangedBeforePublish) return 'Product details changed during preparation; regenerate from the current catalog.';
  if(e instanceof UnknownSubmission || e instanceof ChannelUnavailable) return e.message.slice(0,240);
  if(e instanceof Error && /^(Cloudinary (?:media credentials missing|slideshow upload failed|priced creative upload failed|slideshow format was unexpected|MP4 conversion not ready)|Primary photo (?:is unavailable|exceeds media limit)|Upload the primary photo to the store Cloudinary before generating a priced creative|Product price artwork font unavailable|Public shop WhatsApp contact is invalid|No available catalog price|Configured account does not match the approved |Invalid configured account ID|Buffer (?:token missing|connection failed|rejected request \(HTTP [0-9]+\)|has multiple matching approved channels|asset upload rejected \(HTTP [0-9]+\)|asset not ready|asset processing incomplete|post limit reached|rejected media|rejected automatic scheduling|rejected caption|refused post)|Configured Buffer channel was not found|Meta (?:connection failed|rejected request \(HTTP [0-9]+)|Instagram (?:did not return a media container|media processing failed|media container still processing))/.test(e.message)) return e.message.slice(0,240);
  return 'Dispatch failed; review channel configuration and provider logs.';
}
function safeProviderState(value:unknown):string|undefined {
  return typeof value==='string'&&['sent','scheduled','buffer','draft','failed','error','pending','sending','submitted','queued','processing'].includes(value)?value:undefined;
}
function verifiedPostLink(value:unknown,platform:Platform):string|undefined {
  if(typeof value!=='string') return;
  try { const u=new URL(value); const hosts=platform==='facebook'?['facebook.com','fb.com','fb.me']:platform==='tiktok'?['tiktok.com']:['instagram.com'];
    if(u.protocol==='https:'&&!u.username&&!u.password&&hosts.some(h=>u.hostname===h||u.hostname.endsWith('.'+h))) return u.href;
  } catch {}
}
const norm=(s:string)=>s.toLowerCase().replace(/[^a-z0-9]/g,'');
const brandMatches=(platform:Platform,s:string)=>norm(expectedAccount(platform)).length>0 && norm(s)===norm(expectedAccount(platform));
function assertAccount(platform:Platform,s:string) { if(!brandMatches(platform,s)) throw new Error('Configured account does not match the approved '+platform+' account: '+expectedAccount(platform)); }
function checkId(v:string) { if(!/^[A-Za-z0-9_-]+$/.test(v)) throw new Error('Invalid configured account ID'); return v; }

// Error messages intentionally omit raw provider bodies, secrets and URLs.
async function graph(path:string, token:string, args?:Record<string,string>, submission=false):Promise<any> {
  let r:Response, data:any;
  try {
    r=await fetch('https://graph.facebook.com/'+graphVersion()+'/'+path,{
      method:args?'POST':'GET',headers:{Authorization:'Bearer '+token,...(args?{'Content-Type':'application/x-www-form-urlencoded'}:{})},
      body:args?new URLSearchParams(args):undefined,signal:AbortSignal.timeout(30000),cache:'no-store'
    });
    data=await r.json();
  } catch {
    if(submission) throw new UnknownSubmission('Provider response lost; verify the page before retrying');
    throw new Error('Meta connection failed');
  }
  if(!r.ok || data.error) {
    if(submission && r.status>=500) throw new UnknownSubmission('Meta returned an ambiguous server error; verify the page before retrying');
    throw new Error('Meta rejected request (HTTP '+r.status+', code '+(Number(data.error?.code)||'unknown')+')');
  }
  return data;
}
async function bufferQuery(token:string,query:string,variables:Record<string,unknown>={},submission=false):Promise<any> {
  let r:Response, data:any;
  try {
    r=await fetch('https://api.buffer.com',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({query,variables}),signal:AbortSignal.timeout(15000),cache:'no-store'});
    data=await r.json();
  } catch {
    if(submission) throw new UnknownSubmission('Buffer response lost; verify the queue before retrying');
    throw new Error('Buffer connection failed');
  }
  if (!r.ok || data.errors?.length) {
    if(submission && (r.status>=500 || r.ok)) throw new UnknownSubmission('Buffer response ambiguous; verify queue before retrying');
    throw new Error('Buffer rejected request (HTTP '+r.status+')');
  }
  return data.data;
}
async function bufferTarget(platform:Platform,forPublication=true) {
  const b=buffer();
  if(!b.token) throw new Error('Buffer token missing');
  const channelId=b.channels[platform];
  const ids=b.organization?[b.organization]:(await bufferQuery(b.token,'query { account { organizations { id } } }')).account?.organizations?.map((o:any)=>o.id)||[];
  const candidates:{token:string;org:string;channelId:string;account:string;isDisconnected:boolean;isLocked:boolean;isQueuePaused:boolean}[]=[];
  for (const org of ids.slice(0,10)) {
    const channels=(await bufferQuery(b.token,`query { channels(input:{organizationId:${JSON.stringify(org)}}) { id name displayName service type isDisconnected isLocked isQueuePaused } }`)).channels||[];
    for (const c of channels) {
      if(c.service===platform && (platform!=='facebook'||c.type==='page') && (!channelId || c.id===channelId) && (brandMatches(platform,c.name||'')||brandMatches(platform,c.displayName||''))) {
        candidates.push({token:b.token,org,channelId:c.id,account:c.displayName||c.name,isDisconnected:c.isDisconnected===true,isLocked:c.isLocked===true,isQueuePaused:c.isQueuePaused===true});
      }
    }
  }
  if(candidates.length===1) {
    const target=candidates[0];
    if(forPublication && target.isDisconnected) throw new ChannelUnavailable('Buffer channel disconnected; refresh its existing connection.');
    if(forPublication && (target.isLocked||target.isQueuePaused)) throw new ChannelUnavailable('Buffer channel is locked or paused; check channel settings.');
    return target;
  }
  throw new Error(candidates.length?'Buffer has multiple matching approved channels; configure the channel ID':'Configured Buffer channel was not found or does not match the approved account');

}
async function bufferAsset(token:string,org:string,url:string,filename:string) {
  const res=await fetch('https://uploads.buffer.com/uploads/url',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json',Prefer:'wait=30'},body:JSON.stringify({url,metadata:{filename,organizationId:org}}),signal:AbortSignal.timeout(35000)});
  if(!res.ok) throw new Error('Buffer asset upload rejected (HTTP '+res.status+')');
  const data=await res.json();
  if(data.status==='ready' && data.id) return String(data.id);
  if(data.status!=='processing'||!data.id) throw new Error('Buffer asset not ready');
  for (const delay of [3000,6000,10000]) {
    await new Promise(resolve=>setTimeout(resolve,delay));
    const asset=(await bufferQuery(token,`query { assets(input:{organizationId:${JSON.stringify(org)},ids:[${JSON.stringify(data.id)}]}) { edges { node { id status } } } }`)).assets?.edges?.[0]?.node;
    if(asset?.status==='ready') return String(asset.id);
    if(asset?.status==='failed') break;
  }
  throw new Error('Buffer asset processing incomplete; retry later');
}
export async function verifyTarget(platform:Platform) {
  const f=facebook(), i=instagram();
  if(platform==='facebook'&&f.id&&f.token) {
    const page=await graph(checkId(f.id)+'?fields=id,name',f.token);
    assertAccount(platform,page.name||''); return {provider:'facebook',account:page.name};
  }
  if(platform==='instagram'&&i.id&&i.token) {
    const profile=await graph(checkId(i.id)+'?fields=id,username',i.token);
    assertAccount(platform,profile.username||''); return {provider:'instagram',account:profile.username};
  }
  const t=await bufferTarget(platform); return {provider:'buffer',account:t.account,channel:t.channelId};
}
export async function publishProduct(
  p:SocialProduct,platform:Platform,kind:'launch'|'rotation'='launch',
  media={photo:productPhoto,video:productVideo},
  assertCurrent:()=>Promise<void>=async()=>{},
  findMatchingTikTok:()=>Promise<string|undefined>=async()=>undefined,
  contact:SocialWhatsAppContact=socialWhatsAppContact(),
):Promise<Published> {
  // No unpriced or unavailable post, even when called outside the worker.
  if(!isPublished(p)||!purchasable(p)) throw new Error('No available catalog price');
  const f=facebook(), i=instagram(), caption=productCaption(p,platform,kind,undefined,contact);
  const captionForPublication=async()=>{
    if(platform!=='facebook') return caption;
    // An already verified public permalink is an enhancement, never a dependency for FB.
    try {
      const url=await findMatchingTikTok();
      return url?productCaption(p,platform,kind,{url,account:expectedAccount('tiktok')},contact):caption;
    }catch{return caption;}
  };
  if(platform==='facebook'&&f.id&&f.token) {
    await verifyTarget(platform);
    const pricedPhoto=await media.photo(p,kind,contact);
    const finalCaption=await captionForPublication();
    await assertCurrent();
    const result=await graph(checkId(f.id)+'/photos',f.token,{url:pricedPhoto,caption:finalCaption,published:'true'},true);
    if(!result.post_id&&!result.id) throw new UnknownSubmission('Facebook did not provide a publication ID');
    const id=String(result.post_id||result.id);
    return {status:'published',provider:'facebook',externalId:id,postUrl:'https://www.facebook.com/'+id};
  }
  // Preflight the existing approved Buffer target before expensive media generation.
  const directInstagram=platform==='instagram'&&i.id&&i.token;
  const t=directInstagram?undefined:await bufferTarget(platform);
  if(directInstagram) await verifyTarget(platform);
  const video=platform!=='facebook'?await media.video(p,kind,contact):'';
  if(platform==='instagram'&&i.id&&i.token) {
    const container=await graph(checkId(i.id)+'/media',i.token,{media_type:'REELS',video_url:video,caption,share_to_feed:'true'});
    if(!container.id) throw new Error('Instagram did not return a media container');
    let finished=false;
    for(let n=0;n<12;n++){
      const state=await graph(checkId(container.id)+'?fields=status_code',i.token);
      if(state.status_code==='FINISHED'){finished=true;break;}
      if(['ERROR','EXPIRED'].includes(state.status_code)) throw new Error('Instagram media processing failed');
      await new Promise(resolve=>setTimeout(resolve,5000));
    }
    if(!finished) throw new Error('Instagram media container still processing; no post sent');
    await assertCurrent();
    const post=await graph(checkId(i.id)+'/media_publish',i.token,{creation_id:String(container.id)},true);
    if(!post.id) throw new UnknownSubmission('Instagram did not provide a publication ID');
    let postUrl:string|undefined;
    try{postUrl=(await graph(checkId(post.id)+'?fields=permalink',i.token)).permalink;}catch{}
    return {status:'published',provider:'instagram',externalId:String(post.id),postUrl};
  }
  if(!t) throw new ChannelUnavailable('Buffer channel unavailable; verify account.');
  const mediaUrl=video||await media.photo(p,kind,contact);
  const extension=video?'mp4':(new URL(mediaUrl).pathname.match(/\.(jpe?g|png|webp|avif)$/i)?.[1].toLowerCase()||'jpg');
  const asset=await bufferAsset(t.token,t.org,mediaUrl,'product.'+extension);
  const finalCaption=await captionForPublication();
  await assertCurrent();
  // Buffer requires an explicit Facebook post type even for a normal photo post.
  const metadata=platform==='facebook'?{facebook:{type:'post'}}:platform==='tiktok'?{tiktok:{isBrandOrganic:true,isAiGenerated:true}}:{instagram:{type:'reel',shouldShareToFeed:true}};
  const result=await bufferQuery(t.token,'mutation($input:CreatePostInput!) { createPost(input:$input) { __typename ... on PostActionSuccess { post { id status externalLink } } ... on MutationError { message } } }',{input:{channelId:t.channelId,text:finalCaption,schedulingType:'automatic',mode:platform==='instagram'?'addToQueue':'shareNow',metadata,assets:[video?{video:{id:asset}}:{image:{id:asset}}]}},true);
  const post=result.createPost?.post;
  if(!post?.id) {
    if(result.createPost?.__typename && result.createPost.__typename!=='PostActionSuccess') throw classifyBufferMutationError(result.createPost.__typename,result.createPost.message);
    throw new UnknownSubmission('Buffer did not provide a post ID; verify queue');
  }
  const postUrl=verifiedPostLink(post.externalLink,platform);
  return {status:post.status==='sent'&&postUrl?'published':'submitted',provider:'buffer',providerState:safeProviderState(post.status)||'submitted',externalId:String(post.id),postUrl};
}
export async function refreshBufferStatus(id:string,platform:Platform) {
  const t=await bufferTarget(platform,false);
  const result=await bufferQuery(t.token,`query { post(input:{id:${JSON.stringify(id)}}) { id status externalLink } }`);
  return {status:safeProviderState(result.post?.status),postUrl:verifiedPostLink(result.post?.externalLink,platform)};
}
