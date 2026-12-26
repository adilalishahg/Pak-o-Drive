import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NextRequest } from 'next/server';
import { proxy } from '../src/proxy';
import { isPublicProduct, isActiveOffer } from '../src/lib/productVisibility';
import { selectCheckoutVariant } from '../src/lib/commerce/selectCheckoutVariant';
import { reserveStock, rollbackStock } from '../src/lib/commerce/stockReservation';
import { CheckoutRequestSchema,ReviewSubmitSchema } from '../src/lib/commerce/validation';
import { createAdminSessionToken,verifyAdminSessionToken,adminSessionSubject,adminSessionCookieOptions } from '../src/lib/adminAuth';
import { cloudinaryLoader } from '../src/components/common/OptimizedImage';

test('apex redirect does not inherit internal Appwrite port; preserves path and query',()=>{
  const req=new NextRequest('https://pakodrive.pk:3000/product/item?utm_source=facebook',{headers:{host:'pakodrive.pk'}});
  const r=proxy(req);
  assert.equal(r.status,308);
  assert.equal(r.headers.get('location'),'https://www.pakodrive.pk/product/item?utm_source=facebook');
});
test('public products and active campaigns reject unpublished or expired entries',()=>{
  assert.equal(isPublicProduct({status:'draft'}),false);
  assert.equal(isPublicProduct({status:'archived'}),false);
  assert.equal(isPublicProduct({status:'published'}),true);
  assert.equal(isPublicProduct({}),true);
  const now=new Date('2026-12-27T00:00:00Z');
  assert.equal(isActiveOffer({isActive:true,expiryDate:'2026-12-26T00:00:00Z'},now),false);
  assert.equal(isActiveOffer({isActive:false},now),false);
  assert.equal(isActiveOffer({isActive:true,expiryDate:'2026-12-28T00:00:00Z'},now),true);
});
test('variant selection cannot silently substitute another variant or base stock',()=>{
  const product={variants:[{_id:'a',name:'H11',stock:5},{_id:'b',name:'H4',stock:5}]};
  assert.equal(selectCheckoutVariant(product),undefined);
  assert.equal(selectCheckoutVariant(product,'bad','H4'),undefined);
  assert.equal(selectCheckoutVariant(product,'b')?._id,'b');
  assert.equal(selectCheckoutVariant(product,undefined,'H11')?._id,'a');
  assert.equal(selectCheckoutVariant({variants:[product.variants[0]]})?._id,'a');
});
test('stock reservation requires published product and enough stock, records bundle allocation and rollback',async()=>{
  let stock=5;
  const store:any={findOneAndUpdate:async (filter:any,update:any)=>{
    assert.deepEqual(filter.status,{$nin:['draft','archived']});
    const required=filter.stock?.$gte ?? filter.variants?.$elemMatch?.stock?.$gte;
    if (stock<required) return null;
    stock+=Object.values(update.$inc)[0] as number;
    return {_id:'123'};
  },updateOne:async (_f:any,update:any)=>{stock+=Object.values(update.$inc)[0] as number;}};
  const allocations:any[]=[];
  const product={_id:'123',stock:5};
  assert.equal(await reserveStock(product,undefined,3,allocations,'bundle','offer1',store),true);
  assert.equal(allocations[0].sourceType,'bundle');
  assert.equal(await reserveStock(product,undefined,3,allocations,'direct',undefined,store),false);
  assert.equal(stock,2);
  await rollbackStock(allocations,store);
  assert.equal(stock,5);
});
test('checkout and review payloads validate quantity, input sizes and reject unsafe urls',()=>{
  const customerDetails={name:'Test Buyer',phone:'03001234567',address:'Sample test address',city:'Rawalpindi'};
  assert.equal(CheckoutRequestSchema.safeParse({customerDetails,items:[{productId:'p',quantity:1}],idempotencyKey:'test-12345'}).success,true);
  assert.equal(CheckoutRequestSchema.safeParse({customerDetails,items:[{productId:'p',quantity:10001}]}).success,false);
  const review={productId:'p',userName:'Test Buyer',rating:5,comment:'Sample feedback'};
  assert.equal(ReviewSubmitSchema.safeParse(review).success,true);
  assert.equal(ReviewSubmitSchema.safeParse({...review,images:['javascript:alert(1)']}).success,false);
  assert.equal(ReviewSubmitSchema.safeParse({...review,rating:6}).success,false);
});
test('new admin sessions are signed, bounded, valid for one day, and cannot validate tampering',()=>{
  const old=process.env.ADMIN_SESSION_SECRET;
  process.env.ADMIN_SESSION_SECRET='test-only-session-hmac-secret-123456';
  try{
    const t=createAdminSessionToken('test-user');
    assert.equal(adminSessionSubject(t),'test-user');
    assert.equal(verifyAdminSessionToken(t+'x'),false);
    assert.equal(verifyAdminSessionToken('a'.repeat(4200)),false);
    assert.equal(adminSessionCookieOptions().maxAge,86400);
  }finally{if(old===undefined)delete process.env.ADMIN_SESSION_SECRET;else process.env.ADMIN_SESSION_SECRET=old;}
});
test('Cloudinary uses format and bounded width without double transformation',()=>{
 const src='https://res.cloudinary.com/example/image/upload/v123/product.jpg';
 const transformed=cloudinaryLoader({src,width:640});
 assert.match(transformed,/\/upload\/f_auto,q_auto:eco,c_limit,w_640/);
 assert.equal(cloudinaryLoader({src:transformed,width:640}),transformed);
 assert.equal(cloudinaryLoader({src:'/img/local.jpg',width:640}),'/img/local.jpg');
 assert.equal(cloudinaryLoader({src:'https://res.cloudinary.com/example/image/upload/s--signed--/v123/a.jpg',width:640}),'https://res.cloudinary.com/example/image/upload/s--signed--/v123/a.jpg');
});
