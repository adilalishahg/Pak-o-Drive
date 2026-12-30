/** Browser checkout quotes and stored legacy policy presentation. Offline synthetic fixture only. */
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {mkdir,writeFile} from 'node:fs/promises';
import mongoose from 'mongoose';
const base='http://127.0.0.1:3578';
const uri='mongodb://127.0.0.1:27017/readiness_qa_catalog?replicaSet=readiness-qa';
assert.equal(process.env.READINESS_SEED_CONFIRM,'ISOLATED_SYNTHETIC_ONLY');
assert.equal(process.env.READINESS_BASE_URL,base); assert.equal(process.env.MONGODB_URI,uri);
assert.equal(process.env.DISABLE_CRON_JOBS,'true'); assert.equal(process.env.PRODUCT_SOCIAL_AUTO_PUBLISH,'false');
const {chromium}=createRequire(resolve(process.env.PD_PLAYWRIGHT_TOOLS,'package.json'))('playwright');
const output=resolve('ui-qa-artifacts');await mkdir(output,{recursive:true});
await mongoose.connect(uri,{serverSelectionTimeoutMS:10000});
const db=mongoose.connection.db;assert.equal(db.databaseName,'readiness_qa_catalog');assert.equal((await db.admin().command({hello:1})).setName,'readiness-qa');
const original = await db.collection('siteinfos').findOne({}); assert.ok(original);
const seeded = await db.collection('products').findOne({slug:'qa-product-1'}); assert.ok(seeded);
const browser=await chromium.launch({headless:true});
const report={quotes:[],policyPages:[]};
try {
  // Exact legacy policy phrases are in the disposable seed, before the build to avoid stale fixture caches.
  assert.match(original.shippingPolicy,/Standard shipping: PKR 200/);
  assert.match(original.returnPolicy,/30-day return policy/);
  const policy=(await(await fetch(base+'/api/commerce-policy/active')).json()).data;
  assert.equal(policy.defaultFreeThreshold,5000); assert.equal(policy.returnPolicy.windowDays,7);
  for (const subtotal of [4999,5000]) {
    const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,deviceScaleFactor:1,reducedMotion:'reduce',serviceWorkers:'block'});
    // Block all external hosts and any mutation/analytics requests; only local UI quote is exercised.
    await context.route('**/*',route=>new URL(route.request().url()).origin===base && route.request().method()==='GET'?route.continue():route.abort());
    await context.addInitScript(({subtotal,product})=>localStorage.setItem('pakodrive_cart',JSON.stringify([{product:{...product,price:subtotal},quantity:1}])),{subtotal,product:{...seeded,_id:String(seeded._id)}});
    const page=await context.newPage();
    assert.ok((await page.goto(base+'/checkout',{waitUntil:'domcontentloaded'}))?.ok());
    const citySelect=page.getByRole('combobox',{name:'Delivery city'});
    await citySelect.waitFor({timeout:30000});
    for(const [city,fee] of [['Rawalpindi',0],['Islamabad',0],['Wah Cantt',0],['Taxila',0],['Lahore',200],['Karachi',300],['Quetta',350],['Other City',250]]) {
      await citySelect.click();
      const option = page.getByRole('option',{name:city,exact:true});
      await option.waitFor({timeout:15000});await option.click();
      const expected=subtotal+(subtotal===5000?0:fee);
      const total=page.getByText('Estimated total',{exact:true}).last().locator('..');
      const wanted=`Rs. ${expected.toLocaleString('en-US')}`; const text=await total.innerText();
      assert.ok(text.includes(wanted),`${city} ${subtotal}: expected ${wanted}, got ${text}`);
      report.quotes.push({city,subtotal,total:expected});
    }
    await page.screenshot({path:resolve(output,`policy-checkout-${subtotal}.png`),animations:'disabled'});
    await context.close();
  }
  // Policy page checks rely on the existing isolated seeded site info. Policy copy is server-provided or fallback, not production data.
  const context=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce',serviceWorkers:'block'});
  await context.route('**/*',route=>new URL(route.request().url()).origin===base&&route.request().method()==='GET'?route.continue():route.abort());
  const page=await context.newPage();
  for(const [path,required] of [['/shipping-policy',/5,000\+|5,000 or more/],['/return-policy',/7 days of delivery/],['/terms',/7 days of delivery/]]) {
    assert.ok((await page.goto(base+path,{waitUntil:'domcontentloaded'}))?.ok());
    const content=page.locator('.policy-content'); await content.waitFor({timeout:20000});const text=await content.innerText();
    assert.match(text,required);assert.doesNotMatch(text,/30-day return|within 30 days|Standard shipping: PKR 200 for orders below/);
    report.policyPages.push(path);await page.screenshot({path:resolve(output,`policy-${path.slice(1)}.png`),animations:'disabled'});
  }
  await context.close();
  assert.equal(await db.collection('orders').countDocuments(),0,'No checkout order may be submitted');
  console.log(JSON.stringify(report));await writeFile(resolve(output,'confirmed-policy-qa.json'),JSON.stringify(report,null,2));
}finally{
  await browser.close();await mongoose.disconnect();
}
