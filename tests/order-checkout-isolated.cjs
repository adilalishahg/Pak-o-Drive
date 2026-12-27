// Simulates transactional storage, including callback retries and aborted writes.
// This is not a live MongoDB replica-set integration test; no network or real
// orders/notifications are permitted.
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
process.env.NODE_ENV='test';
process.env.MONGODB_URI='mongodb://127.0.0.1:27099/pakodrive_audit_never_production';
for(const k of ['POSTEX_API_TOKEN','TRAX_API_KEY','META_PIXEL_ID','META_CAPI_ACCESS_TOKEN','TIKTOK_PIXEL_ID','TIKTOK_CAPI_ACCESS_TOKEN','RESEND_API_KEY']) delete process.env[k];
global.fetch=async()=>{throw new Error('External traffic disabled in audit')};
global.mongoose={conn:mongoose,promise:null};
const Product=require('../src/models/Product.ts').default;
const Order=require('../src/models/Order.ts').default;
const CampaignOffer=require('../src/models/CampaignOffer.ts').default;
const {POST}=require('../src/app/api/orders/route.ts');
const a=String(new mongoose.Types.ObjectId()), b=String(new mongoose.Types.ObjectId()),
  v=String(new mongoose.Types.ObjectId()), bundleId=String(new mongoose.Types.ObjectId());
let products=new Map([[a,{_id:a,slug:'synthetic-variant',name:'Synthetic variant',price:13999,image:'/img/test.png',status:'published',stock:5,variants:[{_id:v,name:'H11',price:13999,stock:5},{_id:String(new mongoose.Types.ObjectId()),name:'H4',price:13999,stock:5}]}],[b,{_id:b,name:'Synthetic add-on',price:1000,image:'/img/test.png',status:'published',stock:1,variants:[]}]]);
let orders=new Map();
const offers=new Map([[bundleId,{_id:bundleId,title:'Synthetic bundle',isActive:true,offerType:'combo_bundle',bundlePrice:15999,products:[{productId:a,variantId:v,name:'Synthetic variant',quantity:1},{productId:b,name:'Synthetic add-on',quantity:1}]}]]);
let uniqueIndex=false, failSave=false, failCommit=false, retryCallback=false, ambiguousCommit=false, unsupported=false;
let transactionAttempts=0, endSessions=0, externalCompensations=0;
let mutex=Promise.resolve();
const query=(resolve)=>({session:async(session)=>{assert.ok(session?.active,'missing active transaction on data read');return resolve(session)},then:(resolveFn,reject)=>Promise.resolve(resolve(undefined)).then(resolveFn,reject)});
Order.init=async()=>Order;
Order.listIndexes=async()=>uniqueIndex?[{key:{idempotencyKey:1},unique:true,sparse:true}]:[];
mongoose.startSession=async()=>{
  const session={active:false,products:null,orders:null,endSession:async()=>{endSessions++}};
  session.withTransaction=async(fn,options)=>{
    assert.equal(options.readConcern.level,'snapshot');assert.equal(options.writeConcern.w,'majority');
    const prior=mutex;let release;mutex=new Promise(resolve=>{release=resolve});await prior;
    try{
      if(unsupported)throw Object.assign(new Error('Transactions unsupported'),{code:20});
      for(;;){
        transactionAttempts++;
        session.products=structuredClone(products);
        session.orders=new Map(orders);
        session.active=true;
        const result=await fn();
        if(retryCallback){retryCallback=false;session.active=false;continue}
        if(failCommit)throw new Error('Synthetic crash before commit');
        products=session.products;orders=session.orders;
        if(ambiguousCommit){ambiguousCommit=false;throw Object.assign(new Error('Response lost after commit'),{hasErrorLabel:k=>k==='UnknownTransactionCommitResult'})}
        return result;
      }
    }finally{session.active=false;release()}
  };
  return session;
};
Product.findOne=q=>query(session=>{
 const src=session?.products||products;
 assert.ok(q.status?.$nin?.includes('draft'));
 const p=q._id?src.get(String(q._id)):[...src.values()].find(p=>p.slug===q.slug);
 return p && !['draft','archived'].includes(p.status)?p:null;
});
CampaignOffer.findById=id=>query(()=>offers.get(String(id))||null);
Product.findOneAndUpdate=async(q,u,options)=>{
 const session=options?.session;
 assert.ok(session?.active,'missing active transaction on stock write');
 assert.ok(q.status?.$nin?.includes('draft'));
 const p=session.products.get(String(q._id));if(!p||['draft','archived'].includes(p.status))return null;
 const x=q.variants?.$elemMatch?p.variants.find(z=>String(z._id)===String(q.variants.$elemMatch._id)):p;
 const want=q.stock?.$gte??q.variants?.$elemMatch?.stock?.$gte;
 if(!x||x.stock<want)return null;
 x.stock+=Object.values(u.$inc)[0];return p;
};
Product.updateOne=async()=>{externalCompensations++;throw new Error('Manual compensation after a transaction is unsafe')};
Order.findOne=q=>query(session=>(session?.orders||orders).get(q.idempotencyKey)||null);
Order.prototype.save=async function(options){
 const session=options?.session;
 assert.ok(session?.active,'missing active transaction on order creation');
 if(failSave)throw new Error('Synthetic crash after stock write, before save');
 if(session.orders.has(this.idempotencyKey))throw Object.assign(new Error('Duplicate order'),{code:11000});
 session.orders.set(this.idempotencyKey,this);
 return this;
};
const customerDetails={name:'Synthetic Tester',phone:'03001234567',address:'Synthetic test address only',city:'Rawalpindi',notes:'Do not dispatch: isolated test'};
const base={customerDetails,items:[{productId:a,variantId:v,variantName:'H11',quantity:2}],paymentMethod:'COD',idempotencyKey:'audit-only-key-001'};
let attempt=0;
async function send(data){attempt++;const req=new Request('https://www.pakodrive.pk/api/orders',{method:'POST',headers:{'content-type':'application/json','x-real-ip':'192.0.2.'+attempt},body:JSON.stringify(data)});const res=await POST(req);return {status:res.status,data:await res.json()}}
const stock=()=>products.get(a).variants[0].stock;
async function main(){
 let missingIndex=await send(base);assert.equal(missingIndex.status,503);assert.equal(stock(),5);assert.equal(orders.size,0);
 uniqueIndex=true;console.log('PASS: checkout refuses writes without verified unique idempotency index');
 const x=await send({...base,totalAmount:1,shippingFee:1});assert.equal(x.status,200);assert.equal(x.data.data.totalAmount,27998);assert.equal(x.data.data.shippingFee,0);assert.equal(stock(),3);assert.equal(orders.size,1);console.log('PASS: authoritative COD price, variant and local delivery');
 let replay=await send(base);assert.equal(replay.data.orderId,x.data.orderId);assert.equal(orders.size,1);assert.equal(stock(),3);console.log('PASS: duplicate idempotent retry does not deduct twice');
 let conflict=await send({...base,items:[{...base.items[0],quantity:1}]});assert.equal(conflict.status,409);assert.equal(orders.size,1);console.log('PASS: reuse key with different quantity rejected');
 let insufficient=await send({...base,idempotencyKey:'audit-only-key-002',items:[{...base.items[0],quantity:1},{productId:b,quantity:2}]});assert.equal(insufficient.status,409);assert.equal(stock(),3);assert.equal(orders.size,1);console.log('PASS: insufficient second item aborts first reservation');
 let noVariant=await send({...base,idempotencyKey:'audit-only-key-003',items:[{productId:a,quantity:1}]});assert.equal(noVariant.status,400);console.log('PASS: multi-variant checkout requires an option');
 failSave=true;const crashed=await send({...base,idempotencyKey:'audit-only-crash',items:[{...base.items[0],quantity:1}]});failSave=false;assert.equal(crashed.status,500);assert.equal(stock(),3);assert.equal(orders.size,1);console.log('PASS: abort after stock write leaves both stock and orders unchanged');
 failCommit=true;const aborted=await send({...base,idempotencyKey:'audit-only-abort',items:[{...base.items[0],quantity:1}]});failCommit=false;assert.equal(aborted.status,500);assert.equal(stock(),3);assert.equal(orders.size,1);console.log('PASS: abort after order save but before commit leaves neither mutation');
 unsupported=true;const noTransaction=await send({...base,idempotencyKey:'audit-only-unsupported'});unsupported=false;assert.equal(noTransaction.status,503);assert.equal(stock(),3);assert.equal(orders.size,1);console.log('PASS: unsupported transaction fails closed, no standalone writes');
 retryCallback=true;const before=transactionAttempts;
 let online=await send({...base,idempotencyKey:'audit-only-key-004',paymentMethod:'JazzCash',items:[{...base.items[0],quantity:1}]});assert.equal(online.status,200);assert.equal(transactionAttempts,before+2);const record=orders.get('audit-only-key-004');assert.equal(record.totalAmount,13849);assert.equal(record.paymentStatus,'pending_verification');assert.equal(record.customerDetails.notes,customerDetails.notes);assert.equal(record.stockReservationRecorded,true);assert.equal(record.stockAllocations.length,1);assert.equal(record.adminNotificationStatus,'pending');assert.equal(stock(),2);console.log('PASS: transaction callback retry computes clean totals and stores exactly one allocation/order/outbox flag');
 let tooMany=await send({...base,idempotencyKey:'audit-only-bundle-invalid',items:[{...base.items[0],quantity:2},{productId:'bundle_'+bundleId,quantity:1}]});assert.equal(tooMany.status,409);assert.equal(stock(),2);assert.equal(products.get(b).stock,1);console.log('PASS: overlapping direct and bundle variant demand cannot oversell');
 ambiguousCommit=true;const unknown=await send({...base,idempotencyKey:'audit-only-ambiguous',items:[{productId:'bundle_'+bundleId,quantity:1}]});assert.equal(unknown.status,200);assert.equal(stock(),1);assert.equal(products.get(b).stock,0);
 let bundleReplay=await send({...base,idempotencyKey:'audit-only-ambiguous',items:[{productId:'bundle_'+bundleId,quantity:1}]});assert.equal(bundleReplay.data.orderId,unknown.data.orderId);assert.equal(stock(),1);console.log('PASS: lost commit response resolves same bundle order without duplicate deduction');
 const last={...base,idempotencyKey:'audit-only-concurrent',items:[{...base.items[0],quantity:1}]};const [r1,r2]=await Promise.all([send(last),send(last)]);assert.equal(r1.status,200);assert.equal(r2.status,200);assert.equal(r1.data.orderId,r2.data.orderId);assert.equal(stock(),0);assert.equal(orders.size,4);assert.equal(externalCompensations,0);assert.ok(endSessions>0);console.log('PASS: duplicate checkout requests return one order in simulated storage');
 console.log('Committed synthetic orders:',orders.size,'real orders: 0; network disabled.');
}
main().then(()=>process.exit(0)).catch(e=>{console.error(e);process.exit(1)})
