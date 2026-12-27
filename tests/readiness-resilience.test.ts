import test from 'node:test';
import assert from 'node:assert/strict';
import { ProviderCircuit } from '../src/lib/commerce/providerCircuit';
import { adminNotificationJid, notificationText, processOrderNotification } from '../src/worker/order-notification-outbox.mjs';

test('provider breaker opens after bounded consecutive failures and allows one recovery probe', () => {
  let time = 1000;
  const c = new ProviderCircuit(3, 100, () => time);
  for (let i=0;i<3;i++) { assert.equal(c.enter(),true); c.failure(); }
  assert.equal(c.enter(),false);
  time+=101;
  assert.equal(c.enter(),true); assert.equal(c.enter(),false);
  c.failure(); assert.equal(c.enter(),false);
  time+=101; assert.equal(c.enter(),true); c.success();
  assert.equal(c.enter(),true); c.success();
});
function mockOrder() {
  const order:any = {_id:'111111111111111111111111',totalAmount:100,paymentMethod:'COD',status:'Pending',whatsappSent:false,adminNotificationStatus:'pending',customerDetails:{phone:'private',address:'private'}};
  return {order,
    model: {
      async updateMany(filter:any, update:any) {
        if (filter.adminNotificationStatus==='processing' && order.adminNotificationStatus==='processing' && order.adminNotificationLockedAt<=filter.adminNotificationLockedAt.$lte) Object.assign(order,update.$set);
      },
      findOneAndUpdate(_filter:any, update:any) {
        const eligible=order.adminNotificationStatus==='pending'&&!order.whatsappSent;
        if(eligible) Object.assign(order,update.$set);
        return {lean:async()=>eligible?{...order}:null};
      },
      async updateOne(filter:any, update:any) {
        if (order.adminNotificationClaim===filter.adminNotificationClaim && order.adminNotificationStatus===filter.adminNotificationStatus) {
          Object.assign(order,update.$set);
          for (const key of Object.keys(update.$unset || {})) delete order[key];
        }
      }
    }};
}
test('durable notification claims only once; stores provider acknowledgement; no PII in text',async()=>{
  const {order,model}=mockOrder();
  let sent=0;
  const send=async(text:string)=>{sent++; assert.equal(text.includes('private'),false); return {key:{id:'ack'}};};
  const outcomes=await Promise.all([processOrderNotification(model,send),processOrderNotification(model,send)]);
  assert.equal(sent,1); assert.equal(order.whatsappSent,true); assert.equal(order.adminNotificationStatus,'sent');
  assert.ok(outcomes.includes('sent'));
});
test('ambiguous notification is not falsely marked sent or retried',async()=>{
  const {order,model}=mockOrder(); let sent=0;
  const send=async()=>{sent++; throw new Error('network');};
  assert.equal(await processOrderNotification(model,send),'needs_review');
  assert.equal(await processOrderNotification(model,send),'empty');
  assert.equal(sent,1); assert.equal(order.whatsappSent,false);
});
test('disconnected worker leaves pending order untouched; invalid recipient fails closed',async()=>{
  const {order,model}=mockOrder(); let sent=0;
  assert.equal(await processOrderNotification(model,async()=>{sent++;},{connected:()=>false}),'disconnected');
  assert.equal(sent,0); assert.equal(order.adminNotificationStatus,'pending');
  assert.equal(adminNotificationJid(''),null);
  assert.equal(adminNotificationJid('03001234567'),'923001234567@s.whatsapp.net');
  assert.equal(notificationText(order).includes('private'),false);
});
