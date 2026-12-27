import sharp from 'sharp';
import { v2 as cloudinary } from 'cloudinary';
import { createHash } from 'node:crypto';
import { absoluteMedia, type SocialProduct } from './content';

const W=720,H=1280;
const xml=(s:string)=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]!));
function wrap(s:string, max=23) {
  const lines:string[]=[]; let line='';
  for (const word of s.trim().split(/\s+/)) {
    const w=word.slice(0,max);
    if(line && (line+' '+w).length>max) {lines.push(line);line=w;} else line=(line+' '+w).trim();
  }
  if(line) lines.push(line);
  return lines.slice(0,3);
}
// Built exclusively from the primary catalog photograph; no synthetic performance demonstration or music.
export async function renderProductSlides(image:Buffer,p:Pick<SocialProduct,'name'|'brand'>,kind:'launch'|'rotation'='launch'):Promise<Buffer> {
  const frame=await sharp(image,{limitInputPixels:30_000_000}).rotate().resize({width:640,height:670,fit:'contain',background:'#ffffff'}).png().toBuffer();
  const name=wrap(p.name);
  const captions=[kind==='launch'?'NEW ARRIVAL':'FEATURED PRODUCT','PRODUCT SPOTLIGHT','SHOP PAKODRIVE'];
  const frames=await Promise.all(captions.map(async (heading,i)=>{
    const top= name.map((line,j)=>`<text x="360" y="${185+j*52}" text-anchor="middle" font-family="sans-serif" font-size="36" font-weight="700" fill="#ffffff">${xml(line)}</text>`).join('');
    const svg=Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><rect width="720" height="1280" fill="#101c27"/><rect x="0" y="0" width="720" height="16" fill="#f97316"/><text x="360" y="94" text-anchor="middle" font-family="sans-serif" font-size="25" font-weight="bold" fill="#fb923c">${heading}</text>${top}<rect x="30" y="342" width="660" height="690" rx="22" fill="#ffffff"/><text x="360" y="1100" text-anchor="middle" font-family="sans-serif" font-size="32" fill="#ffffff">${i===2?'pakodrive.pk':'Car accessories in Pakistan'}</text><text x="360" y="1160" text-anchor="middle" font-family="sans-serif" font-size="27" fill="#fb923c">Cash on delivery • Pakodrive</text></svg>`);
    return sharp(svg).composite([{input:frame,left:40,top:352}]).removeAlpha().raw().toBuffer();
  }));
  return sharp(Buffer.concat(frames),{raw:{width:W,height:H*frames.length,channels:3,pageHeight:H}}).gif({delay:[4000,4000,4000],loop:0,keepDuplicateFrames:true}).toBuffer();
}
export async function productVideo(p:SocialProduct,kind:'launch'|'rotation'='launch') {
  const cloud=process.env.CLOUDINARY_CLOUD_NAME, key=process.env.CLOUDINARY_API_KEY, secret=process.env.CLOUDINARY_API_SECRET;
  if(!cloud || !key || !secret) throw new Error('Cloudinary media credentials missing');
  const url=new URL(absoluteMedia(p.image)||'https://invalid.invalid');
  // Only retrieve images stored in the store's Cloudinary environment; no arbitrary host/redirect fetch.
  if (url.hostname!=='res.cloudinary.com' || !url.pathname.startsWith('/'+cloud+'/image/upload/')) throw new Error('Upload the primary photo to the store Cloudinary before generating a reel');
  const res=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(15000)});
  if(!res.ok || !(res.headers.get('content-type')||'').startsWith('image/')) throw new Error('Primary photo is unavailable');
  const bytes=await res.arrayBuffer();
  if(bytes.byteLength>15*1024*1024) throw new Error('Primary photo exceeds media limit');
  const gif=await renderProductSlides(Buffer.from(bytes),p,kind);
  const hash=createHash('sha256').update(gif).digest('hex').slice(0,20);
  cloudinary.config({cloud_name:cloud,api_key:key,api_secret:secret,secure:true});
  const uploaded=await new Promise<{secure_url:string}>((resolve,reject)=>{
    const stream=cloudinary.uploader.upload_stream({resource_type:'image',public_id:'product_social/'+String(p._id)+'_'+hash,format:'gif',overwrite:true,timeout:45000},(err,asset)=>{
      if(err||!asset?.secure_url) reject(new Error('Cloudinary slideshow upload failed')); else resolve({secure_url:asset.secure_url});
    }); stream.end(gif);
  });
  const videoUrl=uploaded.secure_url.replace(/\.gif$/,'.mp4');
  if(videoUrl===uploaded.secure_url) throw new Error('Cloudinary slideshow format was unexpected');
  const check=await fetch(videoUrl,{method:'HEAD',redirect:'error',signal:AbortSignal.timeout(30000)});
  if(!check.ok || !(check.headers.get('content-type')||'').includes('video/mp4')) throw new Error('Cloudinary MP4 conversion not ready');
  return videoUrl;
}
