/** Exercise the exact category, product and article routes on the isolated synthetic fixture only. */
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {mkdir,writeFile} from 'node:fs/promises';
const base='http://127.0.0.1:3578', uri='mongodb://127.0.0.1:27017/readiness_qa_catalog?replicaSet=readiness-qa';
assert.equal(process.env.READINESS_SEED_CONFIRM,'ISOLATED_SYNTHETIC_ONLY');
assert.equal(process.env.READINESS_BASE_URL,base);
assert.equal(process.env.MONGODB_URI,uri);
const {chromium}=createRequire(resolve(process.env.PD_PLAYWRIGHT_TOOLS,'package.json'))('playwright');
const guideSlug='solar-powered-car-air-fresheners-vs-traditional-perfume-sprays-9677';
const output=resolve('ui-qa-artifacts');
await mkdir(output,{recursive:true});
await mongoose.connect(uri,{serverSelectionTimeoutMS:10000});
try {
 const db=mongoose.connection.db;
 assert.equal(db.databaseName,'readiness_qa_catalog');
 assert.equal((await db.admin().command({hello:1})).setName,'readiness-qa');
 assert.equal(await db.collection('products').countDocuments(),120,'Expected baseline fixture only');
 const now=new Date();
 const product=(name,slug,category,extra={})=>({name,slug,category,subcategory:'',description:'Synthetic QA item only.',price:500,originalPrice:600,stock:5,image:'/img/product-placeholder.png',images:['/img/product-placeholder.png'],imageAlts:['Synthetic item'],variants:[],status:'published',seoNoIndex:false,createdAt:now,updatedAt:now,...extra});
 await db.collection('products').insertMany([
  product('QA 3-Port Car Charger','qa-charger-anchor','car-accessories'),
  product('QA USB Charger Alternative','qa-charger-match','mobile-accessories'),
  product('QA Tyre Wax Polish Spray','qa-wax-not-charger','car-accessories',{isFeatured:true}),
  product('QA Charger Draft','qa-charger-draft','car-accessories',{status:'draft',isFeatured:true}),
  product('QA Charger Unavailable','qa-charger-empty','car-accessories',{stock:0,isFeatured:true}),
  product('QA Charger Hidden','qa-charger-hidden','car-accessories',{seoNoIndex:true,isFeatured:true}),
  product('QA Solar Car Perfume','qa-perfume','perfumes')
 ]);
 await db.collection('categories').insertOne({name:'Car Perfumes & Fresheners',slug:'perfumes',isActive:true,parentCategory:'',description:'Synthetic QA category',productCount:1});
 const article=(slug,title,extra={})=>({slug,title,author:'QA Editorial',category:'Smart Car Gadgets',hub:'auto',isPublished:true,excerpt:'Synthetic QA article.',content:'## Choose a product\nSynthetic editorial example.',tags:['car'],publishedAt:now,createdAt:now,updatedAt:now,coverImage:'',faqs:[],featuredProducts:[],...extra});
 await db.collection('blogposts').insertMany([
  article(guideSlug,'QA Solar Car Air Fresheners vs Perfume Sprays'),
  article('qa-irrelevant-car-paint-guide','QA Car Paint Restoration',{publishedAt:new Date(now.getTime()+1000)})
 ]);
}finally{await mongoose.disconnect()}
const browser=await chromium.launch({headless:true});
const results=[];
try {
 for (const width of [320,360,390,430,768,1280]) {
  const context=await browser.newContext({viewport:{width,height:900},reducedMotion:'reduce',serviceWorkers:'block'});
  await context.route('**/*',route=>new URL(route.request().url()).origin===base?route.continue():route.abort());
  const page=await context.newPage();
  try {
   let response=await page.goto(base+'/category/perfumes',{waitUntil:'domcontentloaded'});
   assert.ok(response?.ok(),'Category route failed');
   const guideSection=page.getByRole('heading',{name:'Helpful Guides Related to Car Perfumes & Fresheners'}).locator('..');
   await guideSection.waitFor();
   assert.equal(await guideSection.locator('a[href="/auto/'+guideSlug+'"]').count(),1);
   assert.equal(await guideSection.locator('a[href*="qa-irrelevant-car-paint-guide"]').count(),0);
   await guideSection.scrollIntoViewIfNeeded();
   await page.screenshot({path:resolve(output,width+'-relevant-guides.png'),animations:'disabled'});
   response=await page.goto(base+'/product/qa-charger-anchor',{waitUntil:'domcontentloaded'});
   assert.ok(response?.ok(),'Product route failed');
   const rail=page.locator('.pd-related-grid'); await rail.waitFor();
   assert.equal(await rail.locator('.pd-related-item').count(),1);
   assert.match(await rail.innerText(),/QA USB Charger Alternative/);
   assert.doesNotMatch(await rail.innerText(),/Wax Polish|Draft|Unavailable|Hidden|QA 3-Port Car Charger/);
   const card=rail.locator('.pd-related-item').first();
   const title=card.getByText('QA USB Charger Alternative',{exact:true});
   await title.waitFor({state:'visible'});
   await title.scrollIntoViewIfNeeded();
   await page.evaluate(()=>document.fonts.ready);
   // Wait for browser paint after hydration/scroll positioning. The exact card must be visible and appropriately sized.
   await page.waitForFunction(()=>{const node=document.querySelector('.pd-related-item'); const box=node?.getBoundingClientRect();return box&&box.width>0&&box.width<=360&&box.bottom>0&&box.top<window.innerHeight&&getComputedStyle(node).opacity==='1';});
   await card.screenshot({path:resolve(output,width+'-relevant-products.png'),animations:'disabled'});
   response=await page.goto(base+'/auto/'+guideSlug,{waitUntil:'domcontentloaded'});
   assert.ok(response?.ok(),'Article route failed');
   const article=page.locator('article').first();
   await article.getByText('Editorial byline',{exact:true}).waitFor();
   assert.match(await article.innerText(),/QA Editorial/);
   assert.doesNotMatch(await article.innerText(),/Verified Automotive Specialist|Verified Editorial Lead|automotive technician|Roads & Heat Certified|Tested and verified/i);
   const byline=article.getByText('Editorial byline',{exact:true});
   await byline.scrollIntoViewIfNeeded(); await page.screenshot({path:resolve(output,width+'-editorial-byline.png'),animations:'disabled'});
   results.push({width,category:'audited guide only',product:'one available matching charger only',editorial:'neutral byline'});
  }finally{await context.close()}
 }
}finally{await browser.close(); await writeFile(resolve(output,'shopping-relevance-report.json'),JSON.stringify(results,null,2))}
console.log(JSON.stringify({shoppingRelevanceChecks:results.length*3,results}));
assert.equal(results.length,6);
