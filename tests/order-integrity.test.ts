import {test} from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import Order from '../src/models/Order';
import Product from '../src/models/Product';
import InventoryMovement from '../src/models/InventoryMovement';
import {calculateDeliveryFee} from '../src/lib/shippingRates';
import {bookCourierParcel} from '../src/lib/couriers';
import {validateStatusChange,requireDispatchReady,calculateOrderMargin,parseExpenses,updateOrderStatus} from '../src/lib/commerce/adminOrderService';

test('shipping keeps real rates and rejects substring city matches',()=>{
 for(const city of ['Rawalpindi','ISLAMABAD','Wah Cantt','Taxila','rwp']) assert.equal(calculateDeliveryFee(city,100).rate,0);
 for(const city of ['ra','is','lah','Islamabad fake']) assert.equal(calculateDeliveryFee(city,100).rate,250);
 assert.equal(calculateDeliveryFee('Lahore',4999).rate,200);
 assert.equal(calculateDeliveryFee('Lahore',5000).rate,0);
 assert.equal(calculateDeliveryFee('Karachi',5000).rate,150);
 assert.equal(calculateDeliveryFee('Quetta',5000).rate,175);
 assert.equal(calculateDeliveryFee('Quetta',8000).rate,0);
});
test('courier without working provider never fabricates a consignment',async()=>{
 const fetchBefore=global.fetch;global.fetch=async()=>{throw Error('No network in test')};
 const a=process.env.POSTEX_API_TOKEN,b=process.env.TRAX_API_KEY;
 delete process.env.POSTEX_API_TOKEN;delete process.env.TRAX_API_KEY;
 try {
  for(const provider of ['TCS','Trax','PostEx','Leopards','CallCourier'] as const){
   const result=await bookCourierParcel(provider,{orderId:'test',customerName:'Synthetic',customerPhone:'000',deliveryAddress:'Test',city:'Rawalpindi',totalAmount:100,itemsCount:1,itemDescription:'Test'});
   assert.equal(result.success,false);assert.equal(result.trackingNumber,'');
  }
 }finally{global.fetch=fetchBefore;if(a!==undefined)process.env.POSTEX_API_TOKEN=a;if(b!==undefined)process.env.TRAX_API_KEY=b;}
});
test('dispatch requires real recorded tracking and paid online order',()=>{
 assert.throws(()=>requireDispatchReady({paymentMethod:'COD'}),/tracking/);
 assert.throws(()=>requireDispatchReady({paymentMethod:'JazzCash',paymentStatus:'pending_verification',trackingVerified:true,trackingNumber:'CN1234'}),/payment/);
 assert.doesNotThrow(()=>requireDispatchReady({paymentMethod:'JazzCash',paymentStatus:'paid',trackingVerified:true,trackingNumber:'CN1234'}));
 assert.throws(()=>validateStatusChange({status:'Shipped'},'Cancelled'),/transition/);
 assert.throws(()=>validateStatusChange({status:'Pending',paymentStatus:'paid'},'Cancelled'),/refund/);
 assert.throws(()=>validateStatusChange({status:'Cancelled'},'Processing'),/transition/);
});
test('profit only when delivered, paid and actual expenses are all known',()=>{
 const expenses={supplier:700,shipping:50,packing:25,fees:10,refunds:0};
 assert.equal(calculateOrderMargin({status:'Delivered',paymentStatus:'paid',totalAmount:1000,expenses}),215);
 assert.equal(calculateOrderMargin({status:'Delivered',paymentStatus:'unpaid',totalAmount:1000,expenses}),null);
 assert.equal(calculateOrderMargin({status:'Delivered',paymentStatus:'paid',totalAmount:1000}),null);
 assert.throws(()=>parseExpenses({...expenses,supplier:-1}));
 assert.throws(()=>parseExpenses({supplier:700}));
});
test('cancellation aggregates exact recorded variant allocations and repeated cancellation is a no-op (isolated storage)',async()=>{
 const id=String(new mongoose.Types.ObjectId()), productId=String(new mongoose.Types.ObjectId()),variantId=String(new mongoose.Types.ObjectId());
 let stock=3,movements=0,saves=0;
 const order:any={_id:id,status:'Processing',paymentStatus:'unpaid',stockAllocations:[{productId,variantId,quantity:1,sourceType:'direct'},{productId,variantId,quantity:2,sourceType:'bundle'}],stockReservationRecorded:true,statusHistory:[],save:async()=>{saves++}};
 const oldSession=mongoose.startSession,oldFind=Order.findById,oldUpdate=Product.updateOne,oldCreate=InventoryMovement.create;
 try{
  (mongoose as any).startSession=async()=>({withTransaction:async(fn:any)=>fn(),endSession:async()=>{}});
  (Order as any).findById=()=>({session:async()=>order});
  (Product as any).updateOne=async(q:any,u:any,opts:any)=>{assert.equal(q.variants.$elemMatch._id,variantId);assert.ok(opts.session);stock+=u.$inc['variants.$.stock'];return {matchedCount:1}};
  (InventoryMovement as any).create=async(rows:any,opts:any)=>{assert.equal(rows[0].quantity,3);assert.ok(opts.session);movements++};
  await updateOrderStatus(id,'Cancelled');assert.equal(stock,6);assert.equal(order.status,'Cancelled');assert.equal(order.stockRestored,true);assert.equal(saves,1);
  await updateOrderStatus(id,'Cancelled');assert.equal(stock,6);assert.equal(movements,1);assert.equal(saves,1);
  order.status='Processing';order.stockRestored=false;order.stockAllocations=[];order.stockReservationRecorded=false;
  await assert.rejects(updateOrderStatus(id,'Cancelled'),/Legacy order/);assert.equal(order.status,'Processing');
 }finally{mongoose.startSession=oldSession;Order.findById=oldFind;Product.updateOne=oldUpdate;InventoryMovement.create=oldCreate;}
});
