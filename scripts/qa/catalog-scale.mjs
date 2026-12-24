import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createRequire} from 'node:module';
import {gzipSync} from 'node:zlib';
import {setTimeout as wait} from 'node:timers/promises';
import mongoose from 'mongoose';
import path from 'node:path';
import os from 'node:os';

const qa = createRequire(path.join(process.env.QA_DEPS || path.join(os.tmpdir(),'pakodrive-qa-deps'),'package.json'));
const {MongoMemoryServer} = qa('mongodb-memory-server');
const mongo = await MongoMemoryServer.create();
const uri = mongo.getUri('shop_scale');
const base = 'http://127.0.0.1:3578';
let app;
try {
  await mongoose.connect(uri);
  const coll = mongoose.connection.db.collection('products');
  await coll.createIndex({createdAt:-1});
  await (await import('../ensure-catalog-indexes.mjs')).ensureCatalogIndexes(coll);
  await fetch(base).then(()=>{throw Error('port busy')},()=>{});
  app = spawn(process.execPath,['node_modules/next/dist/bin/next','start','-H','127.0.0.1','-p','3578'],{
    env:{...process.env,MONGODB_URI:uri,DISABLE_CRON_JOBS:'true'},stdio:'ignore'});
  for(let i=0;i<60;i++){
    if(await fetch(base+'/robots.txt').catch(()=>null)) break;
    await wait(500);
  }
  for(const [method,suffix] of [['POST',''],['POST','/import'],['POST','/parse-document'],['PUT','/123'],['DELETE','/123']]){
    assert.equal((await fetch(base+'/api/products'+suffix,{method})).status,401);
  }
  for (const job of ['auto-blog','auto-social','auto-instagram','auto-instagram-reel','daily-master','sync-category-icons']) {
    for (const method of ['GET','POST']) {
      const response = await fetch(base+'/api/cron/'+job,{method});
      assert.equal(response.status,503,job+' '+method);
    }
  }
  console.log('12 disabled cron checks passed');
  const sid='web_'+'a'.repeat(32);
  await mongoose.connection.db.collection('webchatsessions').insertOne({
    sessionId:sid, messages:['visitor','bot','agent','agent'].map((sender,i)=>({id:String(i),sender,text:'test'+i}))
  });
  for (const [cursor,expected] of [['',['2','3']],['2',['3']],['3',[]],['unknown',['2','3']]]) {
    const res = await fetch(base+'/api/chat/sync',{headers:{'X-Chat-Session':sid,'X-Last-Reply':cursor}});
    assert.equal(res.status,200);
    assert.match(res.headers.get('cache-control'),/no-store/);
    assert.deepEqual((await res.json()).messages.map(m=>m.id),expected);
  }
  console.log('Private chat incremental sync passed');
  let count=0;
  for(const size of [1000,5000,10000]){
    await coll.insertMany(Array.from({length:size-count},(_,j)=>{
      const i=count+j;
      return {name:'Turbo '+i,price:i+1,stock:7,slug:'turbo-'+i,category:'test',description:'x'.repeat(500),createdAt:new Date(1700000000000+i)};
    }));
    count=size;
    async function page(n,filter=''){
      const start=performance.now();
      const res=await fetch(base+'/api/products?view=cards&limit=24&page='+n+'&qa='+size+filter);
      assert.equal(res.status,200);
      const raw=await res.text();
      const data=JSON.parse(raw);
      assert.equal(data.pagination.total,size);
      assert.ok(!data.products && !raw.includes('description'));
      return {rows:data.data,ms:Math.round(performance.now()-start),bytes:gzipSync(raw).length};
    }
    await page(1,'&warm=1');
    const first=await page(1), second=await page(2), last=await page(Math.ceil(size/24));
    assert.equal(new Set([...first.rows,...second.rows].map(x=>x._id)).size,48);
    assert.equal(last.rows.length,size%24 || 24);
    const search=await page(2,'&sort=price-asc&search=Turbo');
    assert.equal(search.rows[0].price,25);
    console.log({size,firstMs:first.ms,lastMs:last.ms,searchMs:search.ms,gzipBytes:first.bytes});
  }
  for (const filter of [{},{category:'test'}]) {
    const plan=await coll.find(filter).sort({createdAt:-1,_id:-1}).limit(24).explain('executionStats');
    assert.ok(plan.executionStats.totalKeysExamined > 0 && plan.executionStats.totalKeysExamined <= 25);
    assert.equal(plan.executionStats.nReturned,24);
  }
  console.log('Indexed catalog and category sort passed');
  const { chromium } = qa('@playwright/test');
  const browser = await chromium.launch({channel:'msedge'});
  try {
    const tab = await browser.newPage({viewport:{width:360,height:800}});
    await tab.route('**/*', route => route.request().url().startsWith(base+'/') ? route.continue() : route.abort());
    const transferred = [];
    const cdp = await tab.context().newCDPSession(tab);
    await cdp.send('Network.enable');
    cdp.on('Network.loadingFinished', e => transferred.push(e.encodedDataLength));
    await tab.goto(base+'/shop',{waitUntil:'domcontentloaded'});
    const nav = tab.getByRole('navigation',{name:'Product pages'});
    await nav.waitFor({timeout:12000});
    await tab.waitForLoadState('load');
    const bytes = transferred.reduce((a,b)=>a+b,0);
    console.log('Local shop initial transfer (no third parties)',bytes,'bytes',transferred.length,'requests');
    assert.ok(bytes < 2_000_000, 'Local shop transfer exceeded 2 MB');
    await nav.getByRole('button',{name:'Next'}).click();
    await nav.getByText('2 / 417',{exact:true}).waitFor({timeout:10000});
    assert.equal(await tab.locator('.shop-grid .product-card-anim').count(),24);
    await nav.getByRole('button',{name:'Previous'}).click();
    await nav.getByText('1 / 417',{exact:true}).waitFor({timeout:10000});
    console.log('Mobile pagination passed');
  } finally { await browser.close(); }
} finally {
  app?.kill();
  await mongoose.disconnect();
  await mongo.stop();
}
