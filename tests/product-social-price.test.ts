import {test} from 'node:test';
import assert from 'node:assert/strict';
import { Writable } from 'node:stream';
import sharp from 'sharp';
import { v2 as cloudinary } from 'cloudinary';
import { productCaption, socialPrice, purchasable, correspondingTikTokJobQuery, verifiedTikTokVideoLink, type SocialProduct } from '../src/lib/product-social/content';
import { renderProductPhoto, renderProductSlides } from '../src/lib/product-social/media';
import { publishProduct, ProductChangedBeforePublish } from '../src/lib/product-social/providers';
import { socialWhatsAppContact } from '../src/lib/product-social/contact';

const sample:SocialProduct={_id:'507f1f77bcf86cd799439011',name:'Synthetic dashboard perfume',price:1599,stock:3,status:'published',image:'https://res.cloudinary.com/test/image/upload/original.jpg'};
const rawPhoto=()=>sharp({create:{width:120,height:160,channels:3,background:'#00bcba'}}).png().toBuffer();

test('caption and media derive exact PKR prices only from available catalog options',()=>{
 assert.equal(socialPrice(sample)?.label,'PKR 1,599');
 assert.equal(socialPrice({...sample,price:1599.5})?.label,'PKR 1,599.5');
 const mixed={...sample,price:777,variants:[{name:'Blue',stock:2,price:1399},{name:'Red',stock:5,price:2499},{name:'Gold',stock:0,price:999}]};
 assert.equal(socialPrice(mixed)?.label,'PKR 1,399–2,499');
 assert.match(productCaption(mixed,'facebook'),/PKR 1,399–2,499/);
 assert(!productCaption(mixed,'tiktok').includes('Gold'));
 for(const p of [{...sample,price:NaN},{...sample,price:Infinity},{...sample,price:-1},{...sample,stock:0},{...sample,variants:[{name:'Hidden',price:1599,stock:0}]}]) {
   assert.equal(socialPrice(p),null); assert(!purchasable(p));
   assert.throws(()=>productCaption(p,'facebook'),/No available catalog price/);
 }
});

test('real square creative has legible price area separate from unchanged product-photo pixels',async()=>{
 const image=await rawPhoto();
 const first=await renderProductPhoto(image,sample);
 const second=await renderProductPhoto(image,{...sample,price:2899});
 const meta=await sharp(first).metadata();
 assert.equal(meta.width,1080);assert.equal(meta.height,1080);assert.equal(meta.format,'jpeg');
 const crop=(b:Buffer,x:number,y:number,width:number,height:number)=>sharp(b).extract({left:x,top:y,width,height}).raw().toBuffer();
 const panel=await crop(first,108,852,864,120);
 assert.notDeepEqual(panel,await crop(second,108,852,864,120));
 // Check that font glyphs (white on orange) were actually rasterized.
 let white=0, orange=0;
 for(let i=0;i<panel.length;i+=3){if(panel[i]>220&&panel[i+1]>220&&panel[i+2]>220)white++;if(panel[i]>160&&panel[i+1]<115&&panel[i+2]<70)orange++;}
 assert(white>500&&orange>15000,'price label or orange panel missing');
 assert.deepEqual(await crop(first,530,420,20,20),await crop(second,530,420,20,20),'price cannot alter photo interior');
 await assert.rejects(renderProductPhoto(image,{...sample,stock:0}),/No available catalog price/);
});
test('price is present and constant in the upper safe area of all three vertical frames',async()=>{
 const image=await rawPhoto();
 const gif=await renderProductSlides(image,sample);
 const meta=await sharp(gif,{animated:true}).metadata();
 assert.equal(meta.width,720);assert.equal(meta.pageHeight,1280);assert.equal(meta.pages,3);
 assert.deepEqual(meta.delay,[4000,4000,4000]);
 const crop=(page:number,src:Buffer)=>sharp(src,{page,pages:1}).extract({left:42,top:260,width:536,height:115}).raw().toBuffer();
 const first=await crop(0,gif);
 let white=0;
 for(let i=0;i<first.length;i+=3){if(first[i]>220&&first[i+1]>220&&first[i+2]>220)white++;}
 assert(white>300);
 assert.deepEqual(first,await crop(1,gif));
 assert.deepEqual(first,await crop(2,gif));
 const different=await renderProductSlides(image,{...sample,price:7899});
 assert.notDeepEqual(first,await crop(0,different));
 await assert.rejects(renderProductSlides(image,{...sample,variants:[{name:'Only',stock:0,price:1599}]}),/No available catalog price/);
});
test('actual publishing function calls priced artwork and only publishes after the freshness check',async()=>{
 const previous={...process.env},originalFetch=globalThis.fetch,oldUpload=cloudinary.uploader.upload_stream;
 const image=await rawPhoto(),assets:{url:string;format:string;bytes:Buffer}[]=[],submits:{platform:string;url:string;caption:string}[]=[];
 let fresh=true;
 try {
   Object.assign(process.env,{CLOUDINARY_CLOUD_NAME:'test',CLOUDINARY_API_KEY:'fake',CLOUDINARY_API_SECRET:'fake',FACEBOOK_PAGE_ID:'1234',FACEBOOK_PAGE_ACCESS_TOKEN:'fake',BUFFER_ACCESS_TOKEN:'fake',BUFFER_ORGANIZATION_ID:'org',BUFFER_TIKTOK_CHANNEL_ID:'tt',PRODUCT_SOCIAL_FACEBOOK_ACCOUNT_NAME:'Rasheed Car Sound System',PRODUCT_SOCIAL_TIKTOK_ACCOUNT_NAME:'Pakodrive'});
   cloudinary.uploader.upload_stream=((options:any,callback:any)=>{
     const chunks:Buffer[]=[];
     const url='https://res.cloudinary.com/test/image/upload/'+options.public_id+'.'+options.format;
     return new Writable({write(chunk,_encoding,done){chunks.push(Buffer.from(chunk));done();},final(done){assets.push({url,format:options.format,bytes:Buffer.concat(chunks)});callback(null,{secure_url:url});done();}});
   }) as typeof cloudinary.uploader.upload_stream;
   let lastBufferUpload='';
   globalThis.fetch=async(input:any,init?:RequestInit)=>{
     const url=String(input);
     if(url===sample.image) return new Response(new Uint8Array(image),{headers:{'Content-Type':'image/png'}});
     if(url.endsWith('.mp4')&&init?.method==='HEAD') return new Response(null,{headers:{'Content-Type':'video/mp4'}});
     if(url.includes('graph.facebook.com')&&url.endsWith('/photos')){
       const body=init!.body as URLSearchParams;
       submits.push({platform:'facebook',url:body.get('url')!,caption:body.get('caption')!});
       return Response.json({post_id:'1234_501'});
     }
     if(url.includes('graph.facebook.com')) return Response.json({id:'1234',name:'Rasheed Car Sound System'});
     if(url.includes('uploads.buffer.com')){
       lastBufferUpload=JSON.parse(String(init?.body)).url;
       return Response.json({id:'asset',status:'ready'});
     }
     if(url==='https://api.buffer.com'){
       const body=JSON.parse(String(init?.body));
       if(body.query.includes('channels')) return Response.json({data:{channels:[{id:'tt',service:'tiktok',name:'Pakodrive',isDisconnected:false,isLocked:false,isQueuePaused:false}]}});
       if(body.query.includes('createPost')) {
         assert.deepEqual(body.variables.input.assets,[{video:{id:'asset'}}]);
         submits.push({platform:'tiktok',url:lastBufferUpload,caption:body.variables.input.text});
         return Response.json({data:{createPost:{__typename:'PostActionSuccess',post:{id:'synthetic-post',status:'scheduled'}}}});
       }
     }
     throw Error('Unexpected mocked provider request');
   };
   const guard=async()=>{if(!fresh)throw new ProductChangedBeforePublish()};
   const verifiedUrl='https://www.tiktok.com/@pakodrive/video/7724008260340157748';
   const contact=socialWhatsAppContact('03218827748');
   await publishProduct(sample,'facebook','launch',undefined,guard,async()=>verifiedUrl,contact);
   await publishProduct(sample,'tiktok','rotation',undefined,guard,undefined,contact);
   assert.deepEqual(assets.map(a=>a.format),['jpg','gif']);
   assert.equal((await sharp(assets[0].bytes).metadata()).width,1080);
   assert.equal((await sharp(assets[1].bytes,{animated:true}).metadata()).pages,3);
   assert.equal(submits[0].url,assets[0].url);
   assert(submits[0].caption.includes(verifiedUrl));
   assert(submits[0].caption.includes('utm_source=facebook'));
   assert(submits[0].caption.endsWith('WhatsApp: +92 321 8827748 https://wa.me/923218827748'));
   assert(submits[1].caption.endsWith('WhatsApp: +92 321 8827748'));
   assert.equal(submits[1].url,assets[1].url.replace(/\.gif$/,'.mp4'));
   assert(submits.every(s=>s.caption.includes('PKR 1,599')&&s.url!==sample.image));
   fresh=false;
   await assert.rejects(publishProduct(sample,'facebook','launch',undefined,guard),ProductChangedBeforePublish);
   await assert.rejects(publishProduct({...sample,stock:0},'facebook'),/No available catalog price/);
   assert.equal(submits.length,2,'unavailable or changed products must never be published');
 }finally{
   globalThis.fetch=originalFetch; cloudinary.uploader.upload_stream=oldUpload;
   for(const key of Object.keys(process.env))if(!(key in previous))delete process.env[key];
   Object.assign(process.env,previous);
 }
});

test('only corresponding published TikTok job and approved video permalink can augment Facebook website link',()=>{
 const query=correspondingTikTokJobQuery({productId:'a',kind:'rotation',rotationSlot:'20261228-19'});
 assert.deepEqual(query,{productId:'a',platform:'tiktok',status:'published',postUrl:{$type:'string',$ne:''},kind:'rotation',rotationSlot:'20261228-19'});
 assert.equal(correspondingTikTokJobQuery({productId:'a',kind:'rotation'}),null);
 assert.deepEqual(correspondingTikTokJobQuery({productId:'a',kind:'launch'})?.kind,{$in:['launch',null]});
 const url='https://www.tiktok.com/@pakodrive/video/7724008260340157748';
 assert.equal(verifiedTikTokVideoLink(url+'?utm_source=copy','Pakodrive'),url);
 for(const invalid of ['https://tiktok.com/@someoneelse/video/7724008260340157748','https://tiktok.com/@pakodrive','https://vm.tiktok.com/someid','https://tiktok.com.evil.test/@pakodrive/video/7724008260340157748','https://www.tiktok.com/@pakodrive/video/draft','7724008260340157748']) assert.equal(verifiedTikTokVideoLink(invalid,'Pakodrive'),undefined);
 const matching={url,account:'Pakodrive'};
 const facebook=productCaption(sample,'facebook','launch',matching);
 assert.match(facebook,/pakodrive\.pk\/product\/.*utm_source=facebook/);
 assert(facebook.includes(url));
 assert(!productCaption(sample,'tiktok','launch',matching).includes(url));
 assert(!productCaption(sample,'facebook','launch',{url,account:'other'}).includes(url));
 assert(productCaption({...sample,variants:[{name:'x'.repeat(3000),price:1599,stock:1}]},'facebook','launch',matching).includes(url));
});
