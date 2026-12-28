import sharp from 'sharp';
import { v2 as cloudinary } from 'cloudinary';
import { createHash } from 'node:crypto';
import { productSocialFontFiles } from './fontFiles';
import { Resvg } from '@resvg/resvg-js';
import { absoluteMedia, socialPrice, type SocialProduct } from './content';
import { socialWhatsAppContact, type SocialWhatsAppContact } from './contact';

const W=720,H=1280, FB=1080, MAX_BYTES=15*1024*1024;
// Shared orange/navy identity from src/styles/design-tokens.css, with white product surfaces.
const colors={navy:'#0f172a',action:'#c2410c',orange:'#fb923c',white:'#ffffff',contact:'#86efac'};
const xml=(s:string)=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]!));
type CreativeProduct = Pick<SocialProduct,'name'|'price'|'stock'|'variants'>;
type Kind = 'launch'|'rotation';
type Price = NonNullable<ReturnType<typeof socialPrice>>;

function wrap(s:string, max:number, maxLines:number) {
  const words=s.trim().split(/\s+/); const lines:string[]=[]; let line='';
  for(const word of words) {
    const w=word.length>max ? word.slice(0,max-1)+'…' : word;
    if(line && (line+' '+w).length>max) {lines.push(line);line=w;} else line=(line+' '+w).trim();
  }
  if(line) lines.push(line);
  if(lines.length>maxLines) {
    const cut=lines.slice(0,maxLines);
    cut[maxLines-1]=cut[maxLines-1].replace(/…$/,'').slice(0,max-1)+'…';
    return cut;
  }
  return lines;
}

function priceOrThrow(p:CreativeProduct):Price {
  const price=socialPrice(p);
  if(!price) throw new Error('No available catalog price');
  return price;
}
function svgPng(svg:string) {
  // Static bundled font bytes survive runtimes that omit loose output-traced files.
  // Never fall back to absent system glyphs or send an unpriced creative.
  return Buffer.from(new Resvg(svg,{font:{fontFiles:productSocialFontFiles(),defaultFontFamily:'Inter',sansSerifFamily:'Inter',loadSystemFonts:false}}).render().asPng());
}
const text=(x:number,y:number,value:string,size:number,fill:string,weight=700)=>`<text x="${x}" y="${y}" text-anchor="middle" font-family="Inter" font-size="${size}" font-weight="${weight}" fill="${fill}">${xml(value)}</text>`;
function pricePanel(price:Price,x:number,y:number,width:number,height:number,maxFont:number) {
  // Allow long prices and mixed-price variants without clipping or relying on an unsafe edge.
  const size=Math.min(maxFont,Math.floor((width-42)/(price.label.length*.69)));
  return `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="20" fill="${colors.action}"/>`+
    text(x+width/2,y+32,price.isVariant?'IN-STOCK VARIANT PRICE':'CURRENT PRICE',18,colors.white)+
    text(x+width/2,y+height/2+30,price.label,size,colors.white);
}
async function originalPhoto(image:Buffer,width:number,height:number) {
  return sharp(image,{limitInputPixels:30_000_000}).rotate().resize({width,height,fit:'contain',background:colors.white}).flatten({background:colors.white}).png().toBuffer();
}

/** Square feed creative: distinct price area, intact catalog product photo, no gallery changes. */
export async function renderProductPhoto(image:Buffer,p:CreativeProduct,kind:Kind='launch',contact:SocialWhatsAppContact=socialWhatsAppContact()):Promise<Buffer> {
  const price=priceOrThrow(p);
  const name=wrap(p.name,42,2);
  const photo=await originalPhoto(image,936,612);
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="${FB}" height="${FB}"><rect width="${FB}" height="${FB}" fill="${colors.navy}"/>
    <rect width="${FB}" height="14" fill="${colors.orange}"/>
    ${text(540,60,kind==='launch'?'NEW ARRIVAL • PAKODRIVE':'FEATURED PRODUCT • PAKODRIVE',26,colors.orange)}
    ${name.map((line,i)=>text(540,108+43*i,line,Math.min(36,Math.floor(900/(line.length||1)/.95)),colors.white)).join('')}
    <rect x="60" y="176" width="960" height="636" rx="22" fill="${colors.white}"/>
    ${pricePanel(price,100,840,880,146,64)}
    ${text(540,1019,'pakodrive.pk',25,colors.white)}
    ${text(540,1055,`WhatsApp: ${contact.display}`,34,colors.contact)}
  </svg>`;
  return sharp(svgPng(svg)).composite([{input:photo,left:72,top:188}]).flatten({background:colors.navy}).jpeg({quality:92}).toBuffer();
}

// All three silent reel slides use the same real product photo and the price stays visible.
// Conservative vertical safe zone: price/top product title away from the bottom caption and right action rail.
export async function renderProductSlides(image:Buffer,p:CreativeProduct,kind:Kind='launch',contact:SocialWhatsAppContact=socialWhatsAppContact()):Promise<Buffer> {
  const price=priceOrThrow(p);
  const photo=await originalPhoto(image,524,510);
  const name=wrap(p.name,28,2);
  const captions=[kind==='launch'?'NEW ARRIVAL':'FEATURED PRODUCT','PRODUCT SPOTLIGHT','SHOP PAKODRIVE'];
  const frames=await Promise.all(captions.map(async heading=>{
    const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
      <rect width="${W}" height="${H}" fill="${colors.navy}"/><rect width="${W}" height="16" fill="${colors.orange}"/>
      ${text(310,136,heading,24,colors.orange)}
      ${name.map((line,i)=>text(310,185+39*i,line,Math.min(31,Math.floor(530/(line.length||1)/.95)),colors.white)).join('')}
      ${pricePanel(price,36,254,548,128,51)}
      ${text(310,405,`WhatsApp: ${contact.display}`,24,colors.contact)}
      <rect x="36" y="414" width="548" height="534" rx="22" fill="${colors.white}"/>
      ${text(310,1000,'pakodrive.pk',28,colors.white)}
    </svg>`;
    return sharp(svgPng(svg)).composite([{input:photo,left:48,top:426}]).removeAlpha().raw().toBuffer();
  }));
  return sharp(Buffer.concat(frames),{raw:{width:W,height:H*frames.length,channels:3,pageHeight:H}}).gif({delay:[4000,4000,4000],loop:0,keepDuplicateFrames:true}).toBuffer();
}

function cloudinaryStore() {
  const cloud=process.env.CLOUDINARY_CLOUD_NAME, key=process.env.CLOUDINARY_API_KEY, secret=process.env.CLOUDINARY_API_SECRET;
  if(!cloud||!key||!secret) throw new Error('Cloudinary media credentials missing');
  return {cloud,key,secret};
}
async function loadPrimaryPhoto(p:SocialProduct,cloud:string) {
  const url=new URL(absoluteMedia(p.image)||'https://invalid.invalid');
  // Only retrieve photos stored in the store's existing Cloudinary environment. No arbitrary fetch.
  if(url.hostname!=='res.cloudinary.com'||!url.pathname.startsWith('/'+cloud+'/image/upload/')) throw new Error('Upload the primary photo to the store Cloudinary before generating a priced creative');
  const res=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(15000)});
  if(!res.ok||!(res.headers.get('content-type')||'').startsWith('image/')) throw new Error('Primary photo is unavailable');
  const declared=Number(res.headers.get('content-length')||0);
  if(declared>MAX_BYTES) throw new Error('Primary photo exceeds media limit');
  // Bound the actual stream even if Content-Length was not supplied.
  const reader=res.body?.getReader();
  if(!reader) throw new Error('Primary photo is unavailable');
  const chunks:Buffer[]=[]; let total=0;
  try {
    for(;;) {
      const {value,done}=await reader.read();
      if(done) break;
      total+=value.byteLength;
      if(total>MAX_BYTES) {await reader.cancel();throw new Error('Primary photo exceeds media limit');}
      chunks.push(Buffer.from(value));
    }
  } finally {reader.releaseLock();}
  return Buffer.concat(chunks,total);
}
async function uploadCreative(p:SocialProduct,bytes:Buffer,format:'jpg'|'gif',store:ReturnType<typeof cloudinaryStore>) {
  const hash=createHash('sha256').update(bytes).digest('hex').slice(0,20);
  cloudinary.config({cloud_name:store.cloud,api_key:store.key,api_secret:store.secret,secure:true});
  return new Promise<{secure_url:string}>((resolve,reject)=>{
    const stream=cloudinary.uploader.upload_stream({resource_type:'image',public_id:'product_social/'+String(p._id)+'_'+format+'_'+hash,format,overwrite:true,timeout:45000},(err,asset)=>{
      if(err||!asset?.secure_url) reject(new Error('Cloudinary priced creative upload failed')); else resolve({secure_url:asset.secure_url});
    }); stream.end(bytes);
  });
}
export async function productPhoto(p:SocialProduct,kind:Kind='launch',contact:SocialWhatsAppContact=socialWhatsAppContact()) {
  priceOrThrow(p);
  const store=cloudinaryStore();
  const photo=await renderProductPhoto(await loadPrimaryPhoto(p,store.cloud),p,kind,contact);
  return (await uploadCreative(p,photo,'jpg',store)).secure_url;
}
export async function productVideo(p:SocialProduct,kind:Kind='launch',contact:SocialWhatsAppContact=socialWhatsAppContact()) {
  priceOrThrow(p);
  const store=cloudinaryStore();
  const gif=await renderProductSlides(await loadPrimaryPhoto(p,store.cloud),p,kind,contact);
  const uploaded=await uploadCreative(p,gif,'gif',store);
  const videoUrl=uploaded.secure_url.replace(/\.gif$/,'.mp4');
  if(videoUrl===uploaded.secure_url) throw new Error('Cloudinary slideshow format was unexpected');
  const check=await fetch(videoUrl,{method:'HEAD',redirect:'error',signal:AbortSignal.timeout(30000)});
  if(!check.ok||!(check.headers.get('content-type')||'').includes('video/mp4')) throw new Error('Cloudinary MP4 conversion not ready');
  return videoUrl;
}
