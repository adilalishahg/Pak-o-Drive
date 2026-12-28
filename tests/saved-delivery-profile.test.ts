import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  SAVED_DELIVERY_PROFILE_KEY as key, SAVED_DELIVERY_PROFILE_TTL as ttl,
  readSavedDeliveryProfile, saveDeliveryProfileAfterOrder, forgetSavedDeliveryProfile,
} from '../src/lib/commerce/savedDeliveryProfile';

function makeStorage() {
  const values = new Map<string,string>();
  return {
    getItem: (k:string) => values.get(k) ?? null,
    setItem: (k:string,v:string) => { values.set(k,v); },
    removeItem: (k:string) => { values.delete(k); },
  };
}
const now = 1_800_000_000_000;
const details = { fullName:'Synthetic Test', phone:'03001234567', city:'Rawalpindi', address:'Test Street 1', email:'fake@example.test', orderNotes:'Synthetic note' };

test('unchecked delivery profile persists no customer information', () => {
  const s = makeStorage();
  assert.equal(saveDeliveryProfileAfterOrder(s, details, false, now), false);
  assert.equal(s.getItem(key), null);
});
test('checked profile saves minimum information only for 30 days', () => {
  const s = makeStorage();
  assert.equal(saveDeliveryProfileAfterOrder(s, details, true, now), true);
  assert.equal(JSON.parse(s.getItem(key)!).expiresAt, now + ttl);
  assert.deepEqual(readSavedDeliveryProfile(s, now + 1), {
    fullName: details.fullName, phone: details.phone, city: details.city, address: details.address
  });
  assert.equal(s.getItem(key)!.includes(details.email), false);
  assert.equal(s.getItem(key)!.includes(details.orderNotes), false);
  assert.equal(readSavedDeliveryProfile(s, now + ttl), null);
  assert.equal(s.getItem(key), null);
});
test('legacy, malformed, invalid and implausibly long-lasting profiles are deleted', () => {
  const s = makeStorage();
  for (const raw of [JSON.stringify({...details, savedAt: now}), '{broken', JSON.stringify({version:2, optedIn:true, expiresAt:now+ttl+1, profile:details}), JSON.stringify({version:2,optedIn:false,expiresAt:now+100,profile:details}), JSON.stringify({version:2,optedIn:true,expiresAt:now+100,profile:{...details, address:' '}})]) {
    s.setItem(key,raw);
    assert.equal(readSavedDeliveryProfile(s, now), null);
    assert.equal(s.getItem(key), null);
  }
});
test('forget clears storage and invalid profile or denied storage cannot break checkout', () => {
  const s = makeStorage();
  assert.equal(saveDeliveryProfileAfterOrder(s, {...details, address:'x'}, true, now), false);
  assert.equal(saveDeliveryProfileAfterOrder(s, details, true, now), true);
  assert.equal(forgetSavedDeliveryProfile(s), true);
  assert.equal(s.getItem(key), null);
  const blocked = {getItem:()=>{throw Error('blocked')},setItem:()=>{throw Error('blocked')},removeItem:()=>{throw Error('blocked')}};
  assert.equal(readSavedDeliveryProfile(blocked, now), null);
  assert.equal(saveDeliveryProfileAfterOrder(blocked, details, true, now), false);
  assert.equal(forgetSavedDeliveryProfile(blocked), false);
});
