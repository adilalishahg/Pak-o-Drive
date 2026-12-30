/** Verify intentional navigation vs speculative catalog RSC traffic on isolated offline production build. */
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {mkdir,writeFile} from 'node:fs/promises';
import mongoose from 'mongoose';
const base='http://127.0.0.1:3578',uri='mongodb://127.0.0.1:27017/readiness_qa_catalog?replicaSet=readiness-qa';
assert.equal(process.env.READINESS_SEED_CONFIRM,'ISOLATED_SYNTHETIC_ONLY');
assert.equal(process.env.READINESS_BASE_URL,base);assert.equal(process.env.MONGODB_URI,uri);
assert.equal(process.env.DISABLE_CRON_JOBS,'true');assert.equal(process.env.PRODUCT_SOCIAL_AUTO_PUBLISH,'false');
const {chromium}=createRequire(resolve(process.env.PD_PLAYWRIGHT_TOOLS,'package.json'))('playwright');
await mongoose.connect(uri,{serverSelectionTimeoutMS:10000});
const db=mongoose.connection.db;assert.equal(db.databaseName,'readiness_qa_catalog');
assert.equal((await db.admin().command({hello:1})).setName,'readiness-qa');
const browser=await chromium.launch({headless:true});
const report={screens:[],ordersBefore:await db.collection('orders').countDocuments()};
try{
 for (const width of [390,1280]){
  const mobile=width<768;
  const context=await browser.newContext({viewport:{width,height:880},hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce',serviceWorkers:'block'});
  // No mutation, analytics beacon, order or external network permitted.
  await context.route('**/*',r=>new URL(r.request().url()).origin===base&&r.request().method()==='GET'?r.continue():r.abort());
  const page=await context.newPage();const requests=[];
  page.on('request',r=>{const u=new URL(r.url());if(u.origin===base) requests.push({path:u.pathname,category:u.searchParams.get('category'),rsc:u.searchParams.has('_rsc')||r.headers().rsc==='1'});});
  try{
   assert.ok((await page.goto(base+'/',{waitUntil:'domcontentloaded'}))?.ok());
   const viewAll=page.locator('a.pd-category-view-all[href*="qa-accessories"]').first();
   await viewAll.waitFor({timeout:20000});await viewAll.scrollIntoViewIfNeeded();
   const heroProduct=page.locator('a[href^="/product/qa-product-"]').first();
   await heroProduct.waitFor({timeout:20000});
   if(!mobile){await heroProduct.hover();await viewAll.hover();}
   else await viewAll.scrollIntoViewIfNeeded();
   // Allow actual Next production viewport/hover prefetch timers to run.
   await page.waitForTimeout(2200);
   const speculative=requests.filter(r=>r.rsc&&(r.path.startsWith('/product/qa-product-')||r.path==='/category/qa-accessories'||(r.path==='/shop'&&r.category==='qa-accessories')));
   assert.equal(speculative.length,0,'No catalog RSC data should be fetched before interaction');
   assert.ok(await viewAll.getAttribute('href')==='/shop?category=qa-accessories');
   const started=Date.now();
   if(mobile) await viewAll.click();else {await viewAll.focus();await page.keyboard.press('Enter');}
   await page.waitForURL(url=>url.pathname==='/shop'&&url.searchParams.get('category')==='qa-accessories',{timeout:25000});
   const product=page.locator('.shop-grid a[href^="/product/qa-product-"]').first();
   await product.waitFor({timeout:25000});
   const shopMs=Date.now()-started;
   const url=await product.getAttribute('href'); assert.match(url,/^\/product\/qa-product-/);
   if(mobile) await product.click();else {await product.focus();await page.keyboard.press('Enter');}
   await page.waitForURL(u=>u.pathname===url,{timeout:25000});
   const detail=page.locator('.pd-product-detail');await detail.waitFor({timeout:25000});
   assert.match(await detail.innerText(),/QA Accessory/);
   const buy=detail.getByRole('button',{name:/Buy Now/i}).first();
   await buy.waitFor({timeout:20000});await buy.click();
   await page.waitForURL(u=>u.pathname==='/checkout',{timeout:25000});
   await page.getByRole('combobox',{name:'Delivery city'}).waitFor({timeout:20000});
   const otherUnclickedProducts=requests.filter(r=>r.rsc&&r.path.startsWith('/product/qa-product-')&&r.path!==url);
   report.screens.push({width,speculativeCatalogRscBeforeClick:speculative.length,shopClickToProductMs:shopMs,explicitProduct:url,otherUnclickedProductRsc:otherUnclickedProducts.length,checkoutReached:true});
   await mkdir('ui-qa-artifacts',{recursive:true});
   await page.screenshot({path:resolve('ui-qa-artifacts',width+'-demand-checkout.png'),animations:'disabled'});
  }finally{await context.close();}
 }
 report.ordersAfter=await db.collection('orders').countDocuments();
 assert.equal(report.ordersAfter,report.ordersBefore,'No order may be submitted');
}finally{await browser.close();await mongoose.disconnect();await writeFile(resolve('ui-qa-artifacts','compute-demand-qa.json'),JSON.stringify(report,null,2));}
console.log(JSON.stringify(report));
