import {test} from 'node:test';
import assert from 'node:assert/strict';
import {CHECKOUT_ATTEMPT_STORAGE_KEY,getCheckoutAttempt,clearCheckoutAttempt} from '../src/lib/commerce/checkoutAttempt';

function makeStorage() {
  const values = new Map<string,string>();
  const storage = { getItem:(key:string)=>values.get(key)||null,
    setItem:(key:string,value:string)=>{values.set(key,value)},removeItem:(key:string)=>{values.delete(key)} };
  return storage;
}
const identity = {customerDetails:{name:'Synthetic Tester',phone:'03001234567',address:'Synthetic Test Address',city:'Rawalpindi'},
  items:[{productId:'synthetic-1',quantity:1}],paymentMethod:'COD'};

test('reload reuses the same random key; persisted checkout attempt contains no raw customer information',async()=>{
  const storage=makeStorage();
  const attempt=await getCheckoutAttempt(identity,null,storage);
  const persisted=storage.getItem(CHECKOUT_ATTEMPT_STORAGE_KEY)!;
  const parsed=JSON.parse(persisted);
  assert.deepEqual(Object.keys(parsed).sort(),['fingerprint','key']);
  assert.match(parsed.fingerprint,/^[a-f0-9]{64}$/);
  for (const raw of Object.values(identity.customerDetails)) assert.equal(persisted.includes(raw),false);
  assert.deepEqual(await getCheckoutAttempt(identity,null,storage),attempt);
  // Only order identity is hashed: tracking metadata or a stale client price
  // cannot trigger a duplicate order after reload.
  const churned={...identity,totalAmount:1,shippingFee:2,utmSource:'changed'};
  assert.deepEqual(await getCheckoutAttempt(churned,null,storage),attempt);
});
test('changed checkout identity receives a new key and a successful attempt may be cleared',async()=>{
  const storage=makeStorage();
  const attempt=await getCheckoutAttempt(identity,null,storage);
  const changed=await getCheckoutAttempt({...identity,items:[{productId:'synthetic-1',quantity:2}]},attempt,storage);
  assert.notEqual(changed.key,attempt.key);
  clearCheckoutAttempt(attempt.key,storage);
  assert.equal(JSON.parse(storage.getItem(CHECKOUT_ATTEMPT_STORAGE_KEY)!).key,changed.key);
  clearCheckoutAttempt(changed.key,storage);
  assert.equal(storage.getItem(CHECKOUT_ATTEMPT_STORAGE_KEY),null);
  assert.notEqual((await getCheckoutAttempt(identity,null,storage)).key,attempt.key);
});
test('disabled or corrupt storage still supports safe in-memory retries',async()=>{
  const blocked={getItem:()=>{throw Error('blocked')},setItem:()=>{throw Error('blocked')},removeItem:()=>{throw Error('blocked')}};
  const attempt=await getCheckoutAttempt(identity,null,blocked);
  assert.deepEqual(await getCheckoutAttempt(identity,attempt,blocked),attempt);
  assert.doesNotThrow(()=>clearCheckoutAttempt(attempt.key,blocked));
  const storage=makeStorage();
  storage.setItem(CHECKOUT_ATTEMPT_STORAGE_KEY,'not-json');
  assert.match((await getCheckoutAttempt(identity,null,storage)).fingerprint,/^[a-f0-9]{64}$/);
});
