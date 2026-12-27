import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import Product from '../src/models/Product';
import Order from '../src/models/Order';
import CampaignOffer from '../src/models/CampaignOffer';
import { CheckoutRequestSchema } from '../src/lib/commerce/validation';
import { CheckoutTransactionError, placeTransactionalOrder } from '../src/lib/commerce/transactionalCheckout';

// Deliberately never uses MONGODB_URI. This test can only target an explicit
// localhost replica set, with a unique disposable DB and no production orders.
const uri = process.env.PAKODRIVE_CHECKOUT_TEST_MONGO_URI;
test('real Mongo transaction: rollback, overlap, concurrency, replay, totals and pending notification', { skip: !uri }, async () => {
  const url = new URL(uri!);
  assert.equal(url.protocol, 'mongodb:');
  assert.ok(['localhost', '127.0.0.1'].includes(url.hostname));
  assert.equal(url.username, '');
  assert.equal(url.password, '');
  assert.ok(url.searchParams.get('replicaSet'), 'Local replica set is required');
  // Prevent alternate database names, proxies, or routing options supplied in URI.
  assert.ok(url.pathname === '/' || url.pathname === '');
  assert.deepEqual(Array.from(url.searchParams.keys()), ['replicaSet']);
  const name = `pakodrive_checkout_isolated_${randomUUID().replace(/-/g,'')}`;
  await mongoose.connect(uri!,{dbName:name,serverSelectionTimeoutMS:10000});
  assert.equal(mongoose.connection.name,name);
  try {
    await Promise.all([Product.init(),Order.init(),CampaignOffer.init()]);
    const productId = new mongoose.Types.ObjectId();
    const variantId = new mongoose.Types.ObjectId();
    const secondId = new mongoose.Types.ObjectId();
    const invalidId = new mongoose.Types.ObjectId();
    const bundleId = new mongoose.Types.ObjectId();
    const draftId = new mongoose.Types.ObjectId();
    // Only synthetic test records in the fresh disposable DB.
    await Product.collection.insertMany([
      {_id:productId,name:'Synthetic headlight',slug:'synthetic-headlight',image:'/test.png',price:13999,stock:10,status:'published',variants:[{_id:variantId,name:'H11',price:13999,stock:3}]},
      {_id:secondId,name:'Synthetic add-on',image:'/test.png',price:1000,stock:1,status:'published',variants:[]},
      {_id:invalidId,name:'',image:'/test.png',price:10,stock:1,status:'published',variants:[]},
      {_id:draftId,name:'Synthetic draft',image:'/test.png',price:10,stock:1,status:'draft',variants:[]},
    ]);
    await CampaignOffer.collection.insertOne({_id:bundleId,title:'Synthetic offer',isActive:true,offerType:'combo_bundle',bundlePrice:14999,products:[{productId,variantId,quantity:1,name:'Synthetic headlight'},{productId:secondId,quantity:1,name:'Synthetic add-on'}]});
    const customerDetails={name:'Synthetic Tester',phone:'03001234567',address:'Synthetic test address only',city:'Rawalpindi',notes:'Never dispatch'};
    const line={productId:String(productId),variantId:String(variantId),quantity:1};
    const attempt=(key:string,items:unknown[],paymentMethod='COD',city='Rawalpindi')=>placeTransactionalOrder(CheckoutRequestSchema.parse({customerDetails:{...customerDetails,city},items,idempotencyKey:key,paymentMethod,totalAmount:1,shippingFee:1}));
    const stock=async()=>(await Product.findById(productId).lean())!.variants![0].stock;
    const secondStock=async()=>(await Product.findById(secondId).lean())!.stock;
    await assert.rejects(attempt('test-failing-second-line',[line,{productId:String(secondId),quantity:2}]),/Insufficient stock/);
    assert.equal(await stock(),3); assert.equal(await secondStock(),1);assert.equal(await Order.countDocuments(),0);
    await assert.rejects(attempt('test-invalid-order-save',[{productId:String(invalidId),quantity:1}]), (error: unknown) => error instanceof mongoose.Error.ValidationError && Boolean(error.errors['items.0.name']));
    assert.equal((await Product.findById(invalidId).lean())!.stock,1);assert.equal(await Order.countDocuments(),0);
    await assert.rejects(attempt('test-draft-visibility',[{productId:String(draftId),quantity:1}]),/not found/);
    assert.equal((await Product.findById(draftId).lean())!.stock,1);
    await assert.rejects(attempt('test-overlap-bundle',[{...line,quantity:3},{productId:'bundle_'+String(bundleId),quantity:1}]),/out of stock/);
    assert.equal(await stock(),3);assert.equal(await secondStock(),1);assert.equal(await Order.countDocuments(),0);
    const [first,duplicate]=await Promise.all([attempt('test-same-key',[line],'JazzCash'),attempt('test-same-key',[line],'JazzCash')]);
    assert.equal(String(first.order._id),String(duplicate.order._id));
    assert.equal([first,duplicate].filter(r=>r.replayed).length,1);
    assert.equal(await stock(),2);assert.equal(await Order.countDocuments(),1);
    assert.equal(first.order.totalAmount,13849);assert.equal(first.order.paymentStatus,'pending_verification');assert.equal(first.order.customerDetails.notes,'Never dispatch');
    assert.equal(first.order.adminNotificationStatus,'pending');
    await assert.rejects(attempt('test-same-key',[{...line,quantity:2}],'JazzCash'),(e:any)=>e instanceof CheckoutTransactionError&&e.status===409);
    const bundle=await attempt('test-valid-bundle',[{productId:'bundle_'+String(bundleId),quantity:1}]);
    assert.equal(bundle.order.totalAmount,14999);assert.equal(bundle.order.stockAllocations?.length,2);
    assert.equal(await stock(),1);assert.equal(await secondStock(),0);
    const last=await Promise.allSettled([attempt('test-final-stock-one',[line]),attempt('test-final-stock-two',[line])]);
    assert.equal(last.filter(r=>r.status==='fulfilled').length,1);
    const failure=last.find(r=>r.status==='rejected') as PromiseRejectedResult;
    assert.equal(failure.reason.status,409);
    assert.equal(await stock(),0);assert.equal(await Order.countDocuments(),3);
  } finally {
    assert.equal(mongoose.connection.name,name);
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }
});
