import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, unlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { productSocialFontFiles } from '../src/lib/product-social/fontFiles';
import { renderProductPhoto, renderProductSlides } from '../src/lib/product-social/media';

const sha = (file:string) => createHash('sha256').update(readFileSync(file)).digest('hex');
const expected = ['e0b3cad6de618fb83ef2dec26499beb6011a90971090a63dcf904670e13c53ec','7c7c718a62e315a83fb5b5b0b086028bae10fc153701cf0f0b168e5f5a0c28f9'];

test('bundled original fonts and license render priced media without loose files or system fonts',async()=>{
 const oldDir=process.cwd(),oldTmp=process.env.TMPDIR,oldFont=process.env.FONTCONFIG_PATH;
 const isolated=mkdtempSync(path.join(tmpdir(),'pakodrive-social-font-regression-'));
 try {
   const cwd=path.join(isolated,'empty-runtime'); mkdirSync(cwd);
   const scratch=path.join(isolated,'runtime-tmp'); mkdirSync(scratch);
   process.chdir(cwd);process.env.TMPDIR=scratch;process.env.FONTCONFIG_PATH=cwd;
   assert(!existsSync('fonts')&&!existsSync('src/lib/fonts'));
   const files=productSocialFontFiles();
   assert(files.every(f=>f.startsWith(scratch+path.sep)));
   assert.deepEqual(files.map(sha),expected);
   assert.equal(readFileSync(path.join(path.dirname(files[0]),'INTER-OFL.txt'),'utf8').includes('SIL Open Font License, Version 1.1'),true);
   assert.deepEqual(productSocialFontFiles(),files,'warm cache reuses intact files');

   const p={name:'Synthetic priced product',price:449,stock:1};
   const original=await sharp({create:{width:120,height:160,channels:3,background:'#00bcba'}}).png().toBuffer();
   const jpg=await renderProductPhoto(original,p);
   const gif=await renderProductSlides(original,p);
   const region=await sharp(jpg).extract({left:108,top:852,width:864,height:120}).raw().toBuffer();
   let white=0;
   for(let i=0;i<region.length;i+=3) if(region[i]>220&&region[i+1]>220&&region[i+2]>220) white++;
   assert(white>500,'price glyphs must be rendered, not merely the orange rectangle');
   const meta=await sharp(gif,{animated:true}).metadata();
   assert.equal(meta.width,720);assert.equal(meta.pageHeight,1280);assert.equal(meta.pages,3);
   for(let page=0;page<3;page++){
     const price=await sharp(gif,{page,pages:1}).extract({left:42,top:260,width:536,height:115}).raw().toBuffer();
     let glyphs=0;
     for(let i=0;i<price.length;i+=3)if(price[i]>220&&price[i+1]>220&&price[i+2]>220)glyphs++;
     assert(glyphs>300,'price glyphs visible on every frame');
   }
   // A warm serverless container may lose temporary files between invocations.
   unlinkSync(files[0]);
   const recreated=productSocialFontFiles();
   assert.notDeepEqual(recreated,files);
   assert.deepEqual(recreated.map(sha),expected);
   assert.deepEqual(await renderProductPhoto(original,p),jpg);

   // If there is truly no writable temp directory, fail rather than publish a raw image.
   rmSync(path.dirname(recreated[0]),{recursive:true});
   process.env.TMPDIR=path.join(isolated,'missing');
   await assert.rejects(renderProductPhoto(original,p),/Product price artwork font unavailable/);
 }finally{
   process.chdir(oldDir);
   if(oldTmp===undefined)delete process.env.TMPDIR;else process.env.TMPDIR=oldTmp;
   if(oldFont===undefined)delete process.env.FONTCONFIG_PATH;else process.env.FONTCONFIG_PATH=oldFont;
   rmSync(isolated,{recursive:true,force:true});
 }
});
