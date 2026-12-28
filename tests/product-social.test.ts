import {test} from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import {serializeCatalog, catalogRows,productCaption,purchasable,isPublished,type SocialProduct} from '../src/lib/product-social/content';
import { renderProductSlides } from '../src/lib/product-social/media';
import { publishProduct, UnknownSubmission, verifyTarget } from '../src/lib/product-social/providers';
const fakeMedia={photo:async()=> 'https://res.cloudinary.com/test/image/upload/product_social/priced.jpg',video:async()=> 'https://res.cloudinary.com/test/image/upload/product_social/priced.mp4'};
const product:SocialProduct={_id:'507f1f77bcf86cd799439011',name:'MOTHER 6 Copper LED',slug:'mother-led',price:13999,stock:20,status:'published',image:'https://res.cloudinary.com/test/image/upload/product.jpg',brand:'MOTHER',description:'A "quoted" item,\nwith details',variants:[{name:'H4',price:13999,stock:5},{name:'H7',price:13999,stock:0}]};
test('feed has stable variant IDs, correct stock, escaped CSV and excludes draft products',()=>{
  const rows=catalogRows(product);
  assert.equal(rows.length,2);
  assert.equal(rows[0].price,'13999.00 PKR');
  assert.equal(rows[1].availability,'out of stock');
  assert.match(rows[1].link,/\?variant=H7$/);
  assert.equal(catalogRows({...product,variants:[...product.variants!].reverse()})[1].id,rows[0].id);
  assert.equal(catalogRows({...product,status:'draft'}).length,0);
  assert.equal(catalogRows({...product,seoNoIndex:true}).length,0);
  assert.match(serializeCatalog([product]),/A ""quoted"" item,/);
  assert.match(productCaption(product,'facebook'),/utm_source=facebook/);
  assert(!productCaption(product,'tiktok').includes('H7'));
  assert(purchasable(product));
  assert(!isPublished({...product,status:'archived'}));
});
test('vertical reel uses original photo in 3 frames, 12s and correct dimensions',async()=>{
  const photo=await sharp({create:{width:100,height:130,channels:3,background:'#00bcba'}}).png().toBuffer();
  const gif=await renderProductSlides(photo,product);
  const meta=await sharp(gif,{animated:true}).metadata();
  assert.equal(meta.width,720);
  assert.equal(meta.pageHeight,1280);
  assert.equal(meta.pages,3);
  assert.deepEqual(meta.delay,[4000,4000,4000]);
});
test('Facebook route verifies brand, publishes once and distinguishes ambiguous submit',async()=>{
  const original=globalThis.fetch;
  process.env.FACEBOOK_PAGE_ID='1234';
  process.env.FACEBOOK_PAGE_ACCESS_TOKEN='test-not-a-real-token';
  const calls:string[]=[];
  try{
    globalThis.fetch=async (u:any,init?:RequestInit)=>{
      calls.push(String(u));
      if(init?.method==='POST') {assert.equal(init.headers && (init.headers as any).Authorization,'Bearer test-not-a-real-token');assert.equal((init.body as URLSearchParams).get('url'),await fakeMedia.photo());assert.match((init.body as URLSearchParams).get('caption')!,/PKR 13,999/);return Response.json({id:'501',post_id:'1234_501'});}
      return Response.json({id:'1234',name:'Rasheed Car Sound System'});
    };
    const result=await publishProduct(product,'facebook','launch',fakeMedia);
    assert.equal(result.status,'published');
    assert.equal(result.externalId,'1234_501');
    assert.equal(calls.filter(x=>x.endsWith('/photos')).length,1);
    globalThis.fetch=async()=>Response.json({id:'1234',name:'Pak-o-Drive'});
    await assert.rejects(verifyTarget('facebook'),/does not match the approved facebook account/);
    globalThis.fetch=async (_u:any,init?:RequestInit)=>{if(init?.method==='POST')throw new Error('connection reset');return Response.json({id:'1234',name:'Rasheed Car Sound System'});};
    await assert.rejects(publishProduct(product,'facebook','launch',fakeMedia),UnknownSubmission);
  } finally {globalThis.fetch=original;delete process.env.FACEBOOK_PAGE_ID;delete process.env.FACEBOOK_PAGE_ACCESS_TOKEN;}
});

import {isSameOriginAdminRequest} from '../src/lib/product-social/requestAuth';
test('same-origin authenticated preview is allowed behind proxy without allowing cross-site requests',()=>{
  const request=(origin:string,site:string)=>new Request('http://internal-runtime:3000/api/admin/products/social',{method:'POST',headers:{origin,'sec-fetch-site':site}});
  assert(isSameOriginAdminRequest(request('https://www.pakodrive.pk','same-origin'),'https://www.pakodrive.pk'));
  assert(isSameOriginAdminRequest(request('https://commit-123.appwrite.network','same-origin'),'https://www.pakodrive.pk'));
  assert(!isSameOriginAdminRequest(request('https://evil.appwrite.network','cross-site'),'https://www.pakodrive.pk'));
  assert(!isSameOriginAdminRequest(request('https://evil.example','same-origin'),'https://www.pakodrive.pk'));
});
