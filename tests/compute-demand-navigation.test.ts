import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { inspectDispatchWork } from '../src/lib/product-social/preflight';

const file=(name:string)=>readFileSync(new URL('../'+name,import.meta.url),'utf8');

test('high-fanout category and product links keep actual hrefs without viewport prefetch',()=>{
  for(const [path,pattern] of [
    ['src/components/home/CategoryProductsBlock.tsx',/href=\{.*shop\?category=.*\} prefetch=\{false\}/],
    ['src/components/home/HomeCleanCategoryStrip.tsx',/href=\{.*\/category\/.*\} prefetch=\{false\}/],
    ['src/components/home/HomeTopCollections.tsx',/href=\{.*shop\?category=.*\} prefetch=\{false\}/],
    ['src/components/home/HomeCategoriesCarousel.tsx',/href=\{.*shop\?category=.*\} prefetch=\{false\}/],
    ['src/components/layout/CategoryDropdown.tsx',/href=\{.*shop\?category=.*\} prefetch=\{false\}/],
    ['src/components/layout/MobileNavDrawer.tsx',/href=\{.*shop\?category=.*\} prefetch=\{false\}/],
    ['src/app/category/[slug]/page.tsx',/href=\{productUrl\} prefetch=\{false\}/],
  ] as const) assert.match(file(path),pattern,path);
  const card=file('src/hooks/useProductCard.ts');
  assert.doesNotMatch(card,/router\.prefetch\(/);
  assert.match(card,/setIsHovered\(true\)/);
  assert.match(card,/router\.push\(\x60\/product\//);
  assert.match(card,/router\.push\('\/checkout'/);
});

function scenario(config:{processing?:boolean;pending?:boolean;cooldown?:boolean;cap?:boolean}) {
 const calls:string[]=[];
 return {calls,ops:{
  hasProcessing:async()=>{calls.push('processing');return !!config.processing},
  findPending:async()=>{calls.push('pending');return config.pending?{_id:'due'}:null},
  hasCooldown:async()=>{calls.push('cooldown');return !!config.cooldown},
  atDailyCap:async()=>{calls.push('cap');return !!config.cap}
 }};
}
test('empty channel saves 2 DB lookups (processing and pending only), separate mixed channel still checks all gates',async()=>{
 const empty=scenario({}), due=scenario({pending:true});
 assert.deepEqual(await Promise.all([inspectDispatchWork(empty.ops),inspectDispatchWork(due.ops)]),[{status:'idle'},{status:'ready',next:{_id:'due'}}]);
 assert.deepEqual(empty.calls,['processing','pending']);
 assert.deepEqual(due.calls,['processing','pending','cooldown','cap']);
});
test('active worker, cooldown and daily cap still defer; no due work does not spend history scans',async()=>{
 for(const [config,expected] of [
  [{processing:true,pending:true},['processing']],
  [{pending:true,cooldown:true},['processing','pending','cooldown']],
  [{pending:true,cap:true},['processing','pending','cooldown','cap']],
 ] as const) {
  const x=scenario(config);
  assert.deepEqual(await inspectDispatchWork(x.ops),{status:'deferred'});
  assert.deepEqual(x.calls,expected);
 }
 const idle=scenario({cap:true});assert.deepEqual(await inspectDispatchWork(idle.ops),{status:'idle'});
 assert.deepEqual(idle.calls,['processing','pending']);
});
test('queue preserves rotation expiry, provider verification, atomic claim, cap, recovery and disabled guard before database connect',()=>{
 const worker=file('src/lib/product-social/worker.ts');
 assert.match(worker,/if\(discover && process\.env\.PRODUCT_SOCIAL_AUTO_PUBLISH!=='true'\) return[^\n]+\n  await dbConnect\(\)/);
 assert.match(worker,/rotationExpiresAt:\{\$lte:new Date\(\)\}/);
 assert.match(worker,/lockedAt:\{\$lt:new Date\(Date\.now\(\)-15\*60\*1000\)\}/);
 assert.match(worker,/findPending:async\(\)=>await Job\.findOne\(query\)/);
 assert.match(worker,/rotationExpiresAt:\{\$gt:now\}/);
 assert.match(worker,/countDocuments\(\{platform,status:\{\$in:acceptedStatus\},lockedAt:\{\$gte:lastDay\}\}\)>=8/);
 assert.match(worker,/await verifyTarget\(platform\)/);
 assert.match(worker,/Job\.findOneAndUpdate\(\{ \.\.\.query, _id:next\._id, \$or:\[\{kind:\{\$ne:'rotation'\}\},\{rotationExpiresAt:\{\$gt:new Date\(\)\}\}\] \}/);
 assert.match(file('.github/workflows/product-social.yml'),/cron: '\*\/15 \* \* \* \*'/);
});

test('real worker idle call graph uses four per-channel preflight reads total, no history scans or claims',async()=>{
 const {mock}=await import('node:test');
 const mongoose=(await import('mongoose')).default;
 const Job=(await import('../src/models/ProductSocialJob')).default;
 const {runProductSocial}=await import('../src/lib/product-social/worker');
 const env={...process.env};const conn=global.mongoose!.conn;
 const calls:string[]=[];
 process.env.MONGODB_URI='mongodb://127.0.0.1:1/fixture';
 process.env.BUFFER_ACCESS_TOKEN='synthetic-only';
 process.env.PRODUCT_SOCIAL_ENABLED_PLATFORMS='facebook,tiktok';
 global.mongoose!.conn=mongoose;
 const update=mock.method(Job,'updateMany',async()=>({modifiedCount:0}));
 const find=mock.method(Job,'find',(()=>({sort:()=>({limit:()=>({lean:async()=>[]})})})) as any);
 const exists=mock.method(Job,'exists',(async(q:any)=>{calls.push('exists:'+q.platform+':'+q.status);return null}) as any);
 const pending=mock.method(Job,'findOne',((q:any)=>({sort:()=>({select:()=>({lean:async()=>{calls.push('pending:'+q.platform);return null}})})})) as any);
 const count=mock.method(Job,'countDocuments',async()=>{throw Error('idle history count must not run')});
 const claim=mock.method(Job,'findOneAndUpdate',async()=>{throw Error('idle job must not claim')});
 try {
   const result=await runProductSocial();
   assert.equal(result.status,'idle');assert.equal(result.processed,0);
   assert.deepEqual(calls.sort(),['exists:facebook:processing','exists:tiktok:processing','pending:facebook','pending:tiktok'].sort());
   assert.equal(exists.mock.callCount()+pending.mock.callCount(),4);
   assert.equal(count.mock.callCount(),0);assert.equal(claim.mock.callCount(),0);
   assert.equal(update.mock.callCount(),2);assert.equal(find.mock.callCount(),1);
   delete process.env.MONGODB_URI;process.env.PRODUCT_SOCIAL_AUTO_PUBLISH='false';
   assert.deepEqual(await runProductSocial({discover:true}),{status:'disabled',results:[],processed:0});
 }finally{
   for(const m of [update,find,exists,pending,count,claim])m.mock.restore();
   global.mongoose!.conn=conn;
   for(const k of Object.keys(process.env))if(!(k in env))delete process.env[k];Object.assign(process.env,env);
 }
});
