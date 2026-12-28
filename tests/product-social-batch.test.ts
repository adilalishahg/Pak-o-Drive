import {test} from 'node:test';
import assert from 'node:assert/strict';
import { dispatchPerPlatform, summarizeBatch } from '../src/lib/product-social/batch';
import { classifyBufferMutationError, safeProviderError, UnknownSubmission, ChannelUnavailable, publishProduct, verifyTarget } from '../src/lib/product-social/providers';
import type { SocialProduct } from '../src/lib/product-social/content';
const fakeMedia={photo:async()=> 'https://res.cloudinary.com/test/image/upload/product_social/priced.jpg',video:async()=> 'https://res.cloudinary.com/test/image/upload/product_social/priced.mp4'};
const product:SocialProduct={_id:'a',name:'Test product',price:999,stock:1,status:'published',image:'https://res.cloudinary.com/test/image/upload/photo.webp',slug:'test'};
test('one failed platform cannot starve other platform; duplicates dispatch once',async()=>{
 const calls:string[]=[];
 const outcomes=await dispatchPerPlatform(['facebook','tiktok','facebook'],async platform=>{
  calls.push(platform);
  if(platform==='facebook') throw Error('private provider data');
  return {platform,status:'submitted', id:'job2'};
 });
 assert.deepEqual(calls,['facebook','tiktok']);
 assert.equal(summarizeBatch(outcomes).status,'partial');
 assert.equal(summarizeBatch(outcomes).processed,1);
 assert(!JSON.stringify(outcomes).includes('private provider data'));
});
test('provider errors classify reconnect and ambiguous duplicate without exposing details',()=>{
 assert(classifyBufferMutationError('InvalidInputError','Lost access: token=secret') instanceof ChannelUnavailable);
 assert(classifyBufferMutationError('InvalidInputError','duplicate already exists token=secret') instanceof UnknownSubmission);
 assert(!safeProviderError(classifyBufferMutationError('SecretTokenXYZ','secret')).includes('SecretTokenXYZ'));
 assert(!safeProviderError(Error('secret')).includes('secret'));
});
test('Buffer group or disconnected page fails before upload; sent without public link remains submitted',async()=>{
 const restore={...process.env}, old=globalThis.fetch;
 const calls:string[]=[];
 try {
  for(const k of ['FACEBOOK_PAGE_ID','FB_PAGE_ID','FACEBOOK_PAGE_ACCESS_TOKEN','FB_PAGE_ACCESS_TOKEN','FACEBOOK_ACCESS_TOKEN']) delete process.env[k];
  Object.assign(process.env,{BUFFER_ACCESS_TOKEN:'test-key',BUFFER_ORGANIZATION_ID:'org',BUFFER_FACEBOOK_CHANNEL_ID:'fb',PRODUCT_SOCIAL_FACEBOOK_ACCOUNT_NAME:'Rasheed Car Sound System'});
  let channel:any={id:'fb',service:'facebook',type:'group',name:'Rasheed Car Sound System',isDisconnected:false,isLocked:false,isQueuePaused:false};
  let link:any=undefined;
  globalThis.fetch=async(url:any,init?:RequestInit)=>{
    calls.push(String(url));
    if(String(url).includes('uploads.buffer.com')) return Response.json({id:'asset',status:'ready'});
    const q=JSON.parse(String(init?.body||'{}'));
    if(q.query.includes('channels')) return Response.json({data:{channels:[channel]}});
    if(q.query.includes('createPost')) {
      // Match Buffer's required platform-specific metadata contract.
      if(q.variables.input.metadata?.facebook?.type!=='post') return Response.json({data:{createPost:{__typename:'InvalidInputError',message:'Facebook post type is required'}}});
      assert.deepEqual(q.variables.input.metadata,{facebook:{type:'post'}});
      return Response.json({data:{createPost:{__typename:'PostActionSuccess',post:{id:'p1',status:'sent',externalLink:link}}}});
    }
    throw Error('unexpected call');
  };
  await assert.rejects(verifyTarget('facebook'),/not found/);
  channel={...channel,type:'page',isDisconnected:true};
  await assert.rejects(publishProduct(product,'facebook','launch',fakeMedia),ChannelUnavailable);
  assert(!calls.some(x=>x.includes('uploads.buffer.com')));
  channel={...channel,isDisconnected:false};
  const pending=await publishProduct(product,'facebook','launch',fakeMedia);
  assert.equal(pending.status,'submitted');
  assert.equal(pending.providerState,'sent');
  link='https://evil.example/post';
  assert.equal((await publishProduct(product,'facebook','launch',fakeMedia)).status,'submitted');
  link='https://www.facebook.com/page/posts/123';
  assert.equal((await publishProduct(product,'facebook','launch',fakeMedia)).status,'published');
 } finally {globalThis.fetch=old;for(const k of Object.keys(process.env))if(!(k in restore))delete process.env[k];Object.assign(process.env,restore);}
});
