import { test } from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { socialWhatsAppContact } from '../src/lib/product-social/contact';
import { productCaption, type SocialProduct } from '../src/lib/product-social/content';
import { renderProductPhoto, renderProductSlides } from '../src/lib/product-social/media';
import { safeProviderError } from '../src/lib/product-social/providers';

const product:SocialProduct={_id:'synthetic-product',name:'Synthetic product',price:449,stock:2,status:'published',image:'https://res.cloudinary.com/test/image/upload/photo.jpg',slug:'synthetic'};
const shop=socialWhatsAppContact('03218827748');

test('normalize the verified public shop phone/link without using admin or payment numbers',()=>{
 assert.deepEqual(shop,{digits:'923218827748',display:'+92 321 8827748',url:'https://wa.me/923218827748'});
 for(const raw of ['+92 321 8827748','0092-321-8827748','923218827748','3218827748']) assert.deepEqual(socialWhatsAppContact(raw),shop);
 const prevPublic=process.env.NEXT_PUBLIC_WHATSAPP_NUMBER,prevAdmin=process.env.ADMIN_WHATSAPP_NUMBER;
 try {
  delete process.env.NEXT_PUBLIC_WHATSAPP_NUMBER;
  process.env.ADMIN_WHATSAPP_NUMBER='03009999999';
  assert.deepEqual(socialWhatsAppContact(),shop);
  process.env.NEXT_PUBLIC_WHATSAPP_NUMBER='03001234567';
  assert.equal(socialWhatsAppContact().digits,'923001234567');
  assert.deepEqual(socialWhatsAppContact('03218827748'),shop,'configured public site field takes precedence');
 }finally{
  if(prevPublic===undefined)delete process.env.NEXT_PUBLIC_WHATSAPP_NUMBER;else process.env.NEXT_PUBLIC_WHATSAPP_NUMBER=prevPublic;
  if(prevAdmin===undefined)delete process.env.ADMIN_WHATSAPP_NUMBER;else process.env.ADMIN_WHATSAPP_NUMBER=prevAdmin;
 }
 for(const bad of ['#','https://wa.me/923218827748','03218827748 call me','032188277480','12345',{},'03218<script>827748']) {
   assert.throws(()=>socialWhatsAppContact(bad),/Public shop WhatsApp contact is invalid/);
 }
 assert.equal(safeProviderError(Error('Public shop WhatsApp contact is invalid')),'Public shop WhatsApp contact is invalid');
});

test('captions end with the same verified contact, keep product/verified TikTok links and fit length limit',()=>{
 const matching={url:'https://www.tiktok.com/@pakodrive/video/7724008260340157748',account:'Pakodrive'};
 const long={...product,variants:[{name:'x'.repeat(3000),price:449,stock:2}]};
 const fb=productCaption(long,'facebook','rotation',matching,shop);
 assert(fb.includes('PKR 449'));
 assert(fb.includes('utm_source=facebook'));
 assert(fb.includes(matching.url));
 assert(fb.endsWith('WhatsApp: +92 321 8827748 https://wa.me/923218827748'));
 assert(fb.length<=2000);
 const tt=productCaption(long,'tiktok','rotation',matching,shop);
 assert(tt.includes('PKR 449'));assert(tt.includes('Shop at www.pakodrive.pk'));
 assert(tt.endsWith('WhatsApp: +92 321 8827748'));
 assert(!tt.includes('https://wa.me/'),'TikTok contact is copyable text, not a claimed link button');
 assert(!tt.includes(matching.url)); assert(tt.length<=2000);
});

test('actual Facebook artwork and every vertical slide render a contact CTA without altering price or product',async()=>{
 const input=await sharp({create:{width:120,height:160,channels:3,background:'#00bcba'}}).png().toBuffer();
 const alternative=socialWhatsAppContact('03001234567'); // synthetic number only, no external request
 const fb=await renderProductPhoto(input,product,'rotation',shop),fb2=await renderProductPhoto(input,product,'rotation',alternative);
 const crop=(bytes:Buffer,left:number,top:number,width:number,height:number,page?:number)=>sharp(bytes,page===undefined?{}:{page,pages:1}).extract({left,top,width,height}).raw().toBuffer();
 const green=(pixels:Buffer)=>{let n=0;for(let i=0;i<pixels.length;i+=3) if(pixels[i+1]>150&&pixels[i+1]>pixels[i]+20&&pixels[i+1]>pixels[i+2]+12)n++;return n;};
 const footer=await crop(fb,60,1028,960,42);
 assert(green(footer)>200,'WhatsApp contact glyphs rendered');
 assert.notDeepEqual(footer,await crop(fb2,60,1028,960,42),'changing the contact changes the actual visible footer');
 assert.deepEqual(await crop(fb,120,852,820,120),await crop(fb2,120,852,820,120),'contact cannot change price');
 assert.deepEqual(await crop(fb,530,420,20,20),await crop(fb2,530,420,20,20),'contact cannot change product photo');

 const gif=await renderProductSlides(input,product,'rotation',shop),gif2=await renderProductSlides(input,product,'rotation',alternative);
 const meta=await sharp(gif,{animated:true}).metadata();
 assert.equal(meta.width,720);assert.equal(meta.pageHeight,1280);assert.equal(meta.pages,3);assert.deepEqual(meta.delay,[4000,4000,4000]);
 const strip=await crop(gif,40,383,540,30,0);
 assert(green(strip)>100,'WhatsApp contact is visible in upper safe area');
 for(let i=0;i<3;i++) {
  assert.deepEqual(await crop(gif,40,383,540,30,i),strip,'the same contact remains visible throughout');
  assert.notDeepEqual(await crop(gif2,40,383,540,30,i),strip,'the visible contact is tied to the configured shop number');
  assert.deepEqual(await crop(gif,48,260,520,115,i),await crop(gif2,48,260,520,115,i),'contact cannot change vertical price');
  assert.deepEqual(await crop(gif,300,650,20,20,i),await crop(gif2,300,650,20,20,i),'contact cannot change product photo');
 }
});
