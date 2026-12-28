import {test} from 'node:test';
import assert from 'node:assert/strict';
import {productRotationSlot,rotationJobId,selectRotationProduct} from '../src/lib/product-social/rotation';
import {productCaption,type SocialProduct} from '../src/lib/product-social/content';
import {publishProduct} from '../src/lib/product-social/providers';

const fakeMedia={photo:async()=> 'https://res.cloudinary.com/test/image/upload/product_social/priced.jpg',video:async()=> 'https://res.cloudinary.com/test/image/upload/product_social/priced.mp4'};
const sample:SocialProduct={_id:'a',name:'Car LED kit',price:13999,stock:5,status:'published',image:'https://res.cloudinary.com/test/image/upload/led.jpg',slug:'led-kit'};
test('two Pakistan-local slots, stable IDs, no backlog catch-up',()=>{
 const first=productRotationSlot(new Date('2026-12-27T07:00:00Z'))!;
 const repeated=productRotationSlot(new Date('2026-12-27T09:10:00Z'))!;
 const second=productRotationSlot(new Date('2026-12-27T14:00:00Z'))!;
 assert.equal(first.id,'20261227-12');
 assert.equal(first.expiresAt.toISOString(),'2026-12-27T10:00:00.000Z');
 assert.equal(first.id,repeated.id);
 assert.equal(second.id,'20261227-19');
 assert.equal(productRotationSlot(new Date('2026-12-27T10:00:00Z')),null);
 assert.equal(productRotationSlot(new Date('2026-12-27T17:00:00Z')),null);
 assert.notEqual(rotationJobId(first.id,'facebook'),rotationJobId(first.id,'tiktok'));
 assert.notEqual(rotationJobId(first.id,'facebook'),rotationJobId(second.id,'facebook'));
});
test('rotation excludes recently posted, unavailable, draft, and image-less products',()=>{
 const now=new Date('2026-12-27T07:00:00Z');
 const history=new Map([['a',now.getTime()-1000],['old',now.getTime()-48*60*60*1000]]);
 const products=[sample,{...sample,_id:'draft',status:'draft'},{...sample,_id:'out',stock:0},{...sample,_id:'empty',image:''},{...sample,_id:'old'},{...sample,_id:'never'}];
 assert.equal(String(selectRotationProduct(products,history,now)?._id),'never');
 assert.equal(selectRotationProduct(products.slice(0,4),history,now),undefined);
 assert.equal(String(selectRotationProduct(products.slice(0,5),history,now)?._id),'old');
 const caption=productCaption(sample,'facebook','rotation');
 assert.match(caption,/Rawalpindi.*Islamabad/);
 assert.match(caption,/utm_campaign=product_rotation/);
});
test('Buffer sends now to the verified Facebook page without modifying previous queue',async()=>{
 const originalFetch=globalThis.fetch;
 const previous={...process.env};
 const calls:any[]=[];
 try{
  for(const k of ['FACEBOOK_PAGE_ID','FB_PAGE_ID','FACEBOOK_PAGE_ACCESS_TOKEN','FB_PAGE_ACCESS_TOKEN','FACEBOOK_ACCESS_TOKEN']) delete process.env[k];
  process.env.BUFFER_ACCESS_TOKEN='test-key';
  process.env.BUFFER_ORGANIZATION_ID='org';
  process.env.BUFFER_FACEBOOK_CHANNEL_ID='fb';
  process.env.PRODUCT_SOCIAL_FACEBOOK_ACCOUNT_NAME='Rasheed Car Sound System';
  globalThis.fetch=async (url:any,init?:RequestInit)=>{
   const body=JSON.parse(String(init?.body||'{}'));calls.push({url:String(url),body});
   if(String(url).includes('uploads.buffer.com')) {assert.equal(body.url,await fakeMedia.photo());return Response.json({id:'asset-1',status:'ready'});}
   if(body.query.includes('channels')) return Response.json({data:{channels:[{id:'fb',service:'facebook',type:'page',name:'Rasheed Car Sound System',isDisconnected:false,isLocked:false,isQueuePaused:false}]}});
   if(body.query.includes('createPost')) return Response.json({data:{createPost:{__typename:'PostActionSuccess',post:{id:'post1',status:'scheduled'}}}});
   throw new Error('unexpected call');
  };
  process.env.PRODUCT_SOCIAL_TIKTOK_ACCOUNT_NAME='Pakodrive';
  const videoLink='https://www.tiktok.com/@pakodrive/video/7724008260340157748';
  const result=await publishProduct(sample,'facebook','rotation',fakeMedia,undefined,async()=>videoLink);
  const submission=calls.find(c=>c.body.query?.includes('createPost'));
  assert.equal(submission.body.variables.input.channelId,'fb');
  assert(submission.body.variables.input.text.includes(videoLink));
  assert(submission.body.variables.input.text.includes('utm_campaign=product_rotation'));
  assert.equal(submission.body.variables.input.mode,'shareNow');
  assert.equal(submission.body.variables.input.schedulingType,'automatic');
  assert.deepEqual(submission.body.variables.input.metadata,{facebook:{type:'post'}});
  assert.equal(result.status,'submitted');
  assert.equal(calls.filter(c=>c.body.query?.includes('createPost')).length,1);
 }finally{
  globalThis.fetch=originalFetch;
  for(const k of Object.keys(process.env)) if(!(k in previous)) delete process.env[k];
  Object.assign(process.env,previous);
 }
});

import { buildOrganizationJsonLd } from '../src/lib/seo/structuredData';
import { buildPagesSitemapXml } from '../src/lib/seo/sitemapBuilder';
import { generateMetadata } from '../src/app/car-accessories-rawalpindi-islamabad/page';
test('Twin Cities landing page has canonical metadata, sitemap entry, and truthful service regions',async()=>{
 const metadata=generateMetadata();
 assert.match(String(metadata.title),/Rawalpindi.*Islamabad/);
 assert.match(String(metadata.alternates?.canonical),/\/car-accessories-rawalpindi-islamabad$/);
 assert.match(await buildPagesSitemapXml(),/\/car-accessories-rawalpindi-islamabad<\/loc>/);
 const regions=buildOrganizationJsonLd().areaServed.map(x=>x.name);
 assert.deepEqual(regions,['Rawalpindi','Islamabad','Pakistan']);
});
