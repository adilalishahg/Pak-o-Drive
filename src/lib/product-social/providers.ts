import { absoluteMedia, productCaption, type Platform, type SocialProduct } from './content';
import { buffer, facebook, instagram, graphVersion, expectedAccount } from './config';
import { productVideo } from './media';

type Published = {status:'submitted'|'published',provider:string,externalId:string,postUrl?:string};
export class UnknownSubmission extends Error {}
const norm=(s:string)=>s.toLowerCase().replace(/[^a-z0-9]/g,'');
const brandMatches=(platform:Platform,s:string)=>norm(expectedAccount(platform)).length>0 && (platform==='facebook'?norm(s)===norm(expectedAccount(platform)):norm(s).includes(norm(expectedAccount(platform))));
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
    r=await fetch('https://api.buffer.com',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({query,variables}),signal:AbortSignal.timeout(30000),cache:'no-store'});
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
async function bufferTarget(platform:Platform) {
  const b=buffer();
  if(!b.token) throw new Error('Buffer token missing');
  const channelId=b.channels[platform];
  const ids=b.organization?[b.organization]:(await bufferQuery(b.token,'query { account { organizations { id } } }')).account?.organizations?.map((o:any)=>o.id)||[];
  const candidates:{token:string;org:string;channelId:string;account:string}[]=[];
  for (const org of ids.slice(0,10)) {
    const channels=(await bufferQuery(b.token,`query { channels(input:{organizationId:${JSON.stringify(org)}}) { id name displayName service } }`)).channels||[];
    for (const c of channels) {
      if(c.service===platform && (!channelId || c.id===channelId) && (brandMatches(platform,c.name||'')||brandMatches(platform,c.displayName||''))) {
        candidates.push({token:b.token,org,channelId:c.id,account:c.displayName||c.name});
      }
    }
  }
  if(candidates.length===1) return candidates[0];
  throw new Error(candidates.length?'Buffer has multiple matching approved channels; configure the channel ID':'Configured Buffer channel was not found or does not match the approved account');

}
async function bufferAsset(token:string,org:string,url:string,filename:string) {
  const res=await fetch('https://uploads.buffer.com/uploads/url',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json',Prefer:'wait=30'},body:JSON.stringify({url,metadata:{filename,organizationId:org}}),signal:AbortSignal.timeout(45000)});
  if(!res.ok) throw new Error('Buffer asset upload rejected (HTTP '+res.status+')');
  const data=await res.json();
  if(data.status==='ready' && data.id) return String(data.id);
  if(data.status!=='processing'||!data.id) throw new Error('Buffer asset not ready');
  for (const delay of [5000,10000,15000]) {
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
export async function publishProduct(p:SocialProduct,platform:Platform,kind:'launch'|'rotation'='launch'):Promise<Published> {
  const f=facebook(), i=instagram(), caption=productCaption(p,platform,kind);
  await verifyTarget(platform);
  if(platform==='facebook'&&f.id&&f.token) {
    const result=await graph(checkId(f.id)+'/photos',f.token,{url:absoluteMedia(p.image),caption,published:'true'},true);
    if(!result.post_id&&!result.id) throw new UnknownSubmission('Facebook did not provide a publication ID');
    const id=String(result.post_id||result.id);
    return {status:'published',provider:'facebook',externalId:id,postUrl:'https://www.facebook.com/'+id};
  }
  const video=platform!=='facebook'?await productVideo(p):'';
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
    const post=await graph(checkId(i.id)+'/media_publish',i.token,{creation_id:String(container.id)},true);
    if(!post.id) throw new UnknownSubmission('Instagram did not provide a publication ID');
    let postUrl:string|undefined;
    try{postUrl=(await graph(checkId(post.id)+'?fields=permalink',i.token)).permalink;}catch{}
    return {status:'published',provider:'instagram',externalId:String(post.id),postUrl};
  }
  const t=await bufferTarget(platform);
  const asset=await bufferAsset(t.token,t.org,video||absoluteMedia(p.image),video?'product.mp4':'product.jpg');
  const metadata=platform==='tiktok'?{tiktok:{isBrandOrganic:true,isAiGenerated:false}}:platform==='instagram'?{instagram:{type:'reel',shouldShareToFeed:true}}:undefined;
  const result=await bufferQuery(t.token,'mutation($input:CreatePostInput!) { createPost(input:$input) { __typename ... on PostActionSuccess { post { id status externalLink } } ... on MutationError { message } } }',{input:{channelId:t.channelId,text:caption,schedulingType:'automatic',mode:platform==='instagram'?'addToQueue':'shareNow',metadata,assets:[video?{video:{id:asset}}:{image:{id:asset}}]}},true);
  const post=result.createPost?.post;
  if(!post?.id) {
    if(result.createPost?.__typename && result.createPost.__typename!=='PostActionSuccess') throw new Error('Buffer refused post: '+String(result.createPost.__typename).replace(/[^A-Za-z]/g,''));
    throw new UnknownSubmission('Buffer did not provide a post ID; verify queue');
  }
  return {status:post.status==='sent'?'published':'submitted',provider:'buffer',externalId:String(post.id),postUrl:typeof post.externalLink==='string'?post.externalLink:undefined};
}
export async function refreshBufferStatus(id:string,platform:Platform) {
  const t=await bufferTarget(platform);
  const result=await bufferQuery(t.token,`query { post(input:{id:${JSON.stringify(id)}}) { id status externalLink } }`);
  return {status:result.post?.status as string|undefined,postUrl:typeof result.post?.externalLink==='string'?result.post.externalLink:undefined};
}
