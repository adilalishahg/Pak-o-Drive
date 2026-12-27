const assert = require('node:assert/strict');
const mongoose = require('mongoose');
process.env.NODE_ENV='test';
process.env.MONGODB_URI='mongodb://127.0.0.1:27099/pakodrive_audit_never_production';
for(const k of ['POSTEX_API_TOKEN','TRAX_API_KEY','META_PIXEL_ID','META_CAPI_ACCESS_TOKEN','TIKTOK_PIXEL_ID','TIKTOK_CAPI_ACCESS_TOKEN','RESEND_API_KEY'])delete process.env[k];
global.fetch=async()=>{throw new Error('External traffic disabled in audit')};
global.mongoose={conn:mongoose,promise:null};
const Product=require('../src/models/Product.ts').default;
const Order=require('../src/models/Order.ts').default;
const Bot=require('../src/lib/whatsappBot/engine.ts').default;
Bot.getInstance=()=>({state:{status:'DISCONNECTED'}});
const {POST}=require('../src/app/api/orders/route.ts');
const a=new mongoose.Types.ObjectId(), b=new mongoose.Types.ObjectId(), v=new mongoose.Types.ObjectId();
const products=new Map([[String(a),{_id:a,name:'Synthetic variant',price:13999,image:'/img/test.png',status:'published',stock:5,variants:[{_id:v,name:'H11',price:13999,stock:5},{_id:new mongoose.Types.ObjectId(),name:'H4',price:13999,stock:5}]}],[String(b),{_id:b,name:'Synthetic add-on',price:1000,image:'/img/test.png',status:'published',stock:1,variants:[]}]]);
const orders=new Map();
let saved=0;
Product.findOne=async q=>{const p=products.get(String(q._id));return p?.status==='published'?p:null};
Product.findOneAndUpdate=async (q,u)=>{
 const p=products.get(String(q._id));if(!p||p.status!=='published')return null;
 const x=q.variants?.$elemMatch? p.variants.find(z=>String(z._id)===String(q.variants.$elemMatch._id)):p;
 const want=q.stock?.$gte??q.variants?.$elemMatch?.stock?.$gte;
 if(!x||x.stock<want)return null;
 x.stock+=Object.values(u.$inc)[0];return p;
};
Product.updateOne=async (q,u)=>{
 const p=products.get(String(q._id));const x=q['variants._id']?p.variants.find(z=>String(z._id)===String(q['variants._id'])):p;
 x.stock+=Object.values(u.$inc)[0];return {modifiedCount:1};
};
Order.findOne=async q=>orders.get(q.idempotencyKey)||null;
Order.prototype.save=async function(){saved++;orders.set(this.idempotencyKey,this);return this};
const customerDetails={name:'Synthetic Tester',phone:'03001234567',address:'Synthetic test address only',city:'Rawalpindi',notes:'Do not dispatch: isolated test'};
const base={customerDetails,items:[{productId:String(a),variantId:String(v),variantName:'H11',quantity:2}],paymentMethod:'COD',idempotencyKey:'audit-only-key-001'};
let attempt=0;
async function send(data){attempt++;const req=new Request('https://www.pakodrive.pk/api/orders',{method:'POST',headers:{'content-type':'application/json','x-real-ip':'192.0.2.'+attempt},body:JSON.stringify(data)});const res=await POST(req);return {status:res.status,data:await res.json()}}
async function main(){
 const x=await send({...base,totalAmount:1,shippingFee:1});assert.equal(x.status,200);assert.equal(x.data.data.totalAmount,27998);assert.equal(x.data.data.shippingFee,0);assert.equal(products.get(String(a)).variants[0].stock,3);console.log('PASS: authoritative COD price, variant and local delivery');
 let replay=await send(base);assert.equal(replay.data.orderId,x.data.orderId);assert.equal(saved,1);assert.equal(products.get(String(a)).variants[0].stock,3);console.log('PASS: duplicate idempotent retry does not deduct twice');
 let conflict=await send({...base,items:[{...base.items[0],quantity:1}]});assert.equal(conflict.status,409);assert.equal(saved,1);console.log('PASS: reuse key with different quantity rejected');
 let insufficient=await send({...base,idempotencyKey:'audit-only-key-002',items:[{...base.items[0],quantity:1},{productId:String(b),quantity:2}]});assert.equal(insufficient.status,409);assert.equal(products.get(String(a)).variants[0].stock,3);assert.equal(saved,1);console.log('PASS: failed second item rolls back first');
 let noVariant=await send({...base,idempotencyKey:'audit-only-key-003',items:[{productId:String(a),quantity:1}]});assert.equal(noVariant.status,400);console.log('PASS: multi-variant checkout requires an option');
 let online=await send({...base,idempotencyKey:'audit-only-key-004',paymentMethod:'JazzCash',items:[{...base.items[0],quantity:1}]});assert.equal(online.status,200);const record=orders.get('audit-only-key-004');assert.equal(record.totalAmount,13849);assert.equal(record.paymentStatus,'pending_verification');assert.equal(record.customerDetails.notes,customerDetails.notes);assert.equal(record.stockReservationRecorded,true);console.log('PASS: online discount retained, payment pending, delivery notes stored');
 console.log('Isolated simulated saved orders:',saved,'real orders: 0; network disabled.');
}
main().then(()=>process.exit(0)).catch(e=>{console.error(e);process.exit(1)})
