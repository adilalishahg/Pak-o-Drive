import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import { cleanAnalyticsPath,cleanSource,getAttribution,sanitizeAnalyticsEvent } from '../src/lib/analytics/attribution';
import { emptyTotals,getPeriod,mergeOrderAttribution,normalizeRange,summarizeSessions,type SessionRow } from '../src/lib/analytics/metrics';
import { CheckoutRequestSchema } from '../src/lib/commerce/validation';
import {liveCheckoutFingerprint} from '../src/lib/commerce/transactionalCheckout';

const sid='sess_'+'a'.repeat(32);
const date=new Date('2026-12-28T01:00:00Z');
test('only fixed marketing labels are stored from tagged links and exact referrer domains',()=>{
  assert.deepEqual(getAttribution(new URLSearchParams('utm_source=facebook&utm_medium=group&utm_campaign=twin_cities'),'https://other.example/'),{source:'facebook',medium:'group',campaign:'twin_cities'});
  assert.deepEqual(getAttribution(new URLSearchParams(),'https://www.google.com.pk/search?q=private'),{source:'google',medium:'organic'});
  assert.equal(getAttribution(new URLSearchParams(),'https://www.tiktok.com/@shop').source,'tiktok');
  assert.equal(getAttribution(new URLSearchParams(),'https://l.facebook.com/out').source,'facebook');
  assert.equal(getAttribution(new URLSearchParams(),'https://google.com.evil.test/').source,'referral');
  assert.equal(getAttribution(new URLSearchParams(),'').source,'unknown');
  assert.equal(cleanSource('someone@example.com'),'other');
  assert.equal(cleanSource('__proto__'),'other');
});
test('untrusted events never copy raw paths, order IDs, metadata, referrer, or contact details',()=>{
  const event=sanitizeAnalyticsEvent({type:'interaction',interactionType:'add_to_cart',path:'/product/private-slug?phone=03001234567',session_id:sid,utm_source:'Facebook',utm_campaign:'private@email.example',utm_medium:'social',metadata:{phone:'03001234567',orderId:'123',keyword:'private@email.example'},landing_page:'https://danger.example?token=private',age:42,timestamp:0},date);
  assert.deepEqual(event,{schemaVersion:2,type:'interaction',path:'/product/:item',interactionType:'add_to_cart',session_id:sid,utm_source:'facebook',utm_medium:'social',utm_campaign:'other',device:undefined,timestamp:date});
  assert.equal(sanitizeAnalyticsEvent({type:'pageview',path:'/order-confirmation/customerID',session_id:sid}),null);
  assert.equal(sanitizeAnalyticsEvent({type:'interaction',interactionType:'paid',path:'/checkout',session_id:sid}),null);
  assert.equal(sanitizeAnalyticsEvent({type:'pageview',path:'/',session_id:'customer@example.com'}),null);
  assert.equal(cleanAnalyticsPath('/admin/analytics'),undefined);
});
test('analytics checkout metadata is optional and cannot block or alter idempotency',()=>{
  const order={customerDetails:{name:'Test Buyer',phone:'03001234567',address:'Sample test address',city:'Rawalpindi'},items:[{productId:'123',quantity:1}],paymentMethod:'COD'};
  const base=CheckoutRequestSchema.parse(order);
  const tagged=CheckoutRequestSchema.parse({...order,analyticsSessionId:sid,utmSource:'Facebook',utmCampaign:'product_launch',utmMedium:'social'});
  assert.equal(tagged.analyticsSessionId,sid);
  assert.equal(tagged.utmSource,'facebook');
  assert.equal(tagged.utmCampaign,'product_launch');
  assert.equal(liveCheckoutFingerprint(base),liveCheckoutFingerprint(tagged));
  const hostile=CheckoutRequestSchema.parse({...order,analyticsSessionId:{email:'x'},utmSource:'test@example.com',utmCampaign:'555123456',utmMedium:42});
  assert.equal(hostile.analyticsSessionId,undefined);
  assert.equal(hostile.utmSource,'other');
  assert.equal(hostile.utmCampaign,'other');
  assert.equal(hostile.utmMedium,undefined);
});
test('range buttons correspond to exact Pakistan time periods, including 90 days and all time',()=>{
  assert.equal(normalizeRange('30d'),'30days');
  assert.equal(normalizeRange('90d'),'90days');
  assert.equal(normalizeRange('bogus'),undefined);
  const now=new Date('2026-12-28T19:10:00Z'); // Dec 29 PKT
  assert.equal(getPeriod('today',now).start?.toISOString(),'2026-12-28T19:00:00.000Z');
  assert.equal(getPeriod('7days',now).start?.toISOString(),'2026-12-22T19:00:00.000Z');
  assert.equal(getPeriod('all',now).start,undefined);
});
function row(id:string,source:string,view:number,cart:number,begin:number):SessionRow{
  return {_id:id,source,first:date,view,cart,begin,page:1,device:'Mobile',campaign:'product_launch'};
}
test('nested funnel and overall conversion use linked saved orders, not browser success events or total order count',()=>{
  const result=summarizeSessions([row('a','facebook',1,1,1),row('b','tiktok',0,1,1),row('c','google',1,1,0),row('d','google',1,0,0)],[
    {_id:'a',last:new Date('2026-12-28T02:00:00Z')},
    {_id:'b',last:new Date('2026-12-28T03:00:00Z')},
    {_id:'c',last:new Date('2026-12-28T00:00:00Z')}, // before cohort
    {_id:'other_order_no_session',last:date},
  ]);
  assert.deepEqual(result.funnel.map(x=>x.count),[4,3,2,1,1]);
  assert.equal(result.conversionRate,50);
  assert.equal(result.converted,2);
  assert.equal(result.cartWithoutOrder,1);
  assert.equal(result.funnel[0].conversionToEnd,100);
  assert.equal(result.funnel[4].conversionToEnd,25);
  assert.equal(result.sourceMap.get('facebook/')?.convertedSessions,1);
});
test('no-session conversion is unavailable; measured zero is preserved',()=>{
  assert.equal(summarizeSessions([],[]).conversionRate,null);
  assert.equal(summarizeSessions([row('a','google',0,0,0)],[]).conversionRate,0);
  assert.equal(summarizeSessions([row('a','google',0,0,0)],[]).funnel[2].conversionFromPrevious,null);
});
test('source and campaign tables keep actual order-only rows and separate placed, paid and refund counts',()=>{
  const result=summarizeSessions([row('a','facebook',1,1,1)],[]);
  const rows=mergeOrderAttribution(result.sourceMap,[
    {_id:{source:'facebook'},...emptyTotals,placed:3,paid:1,refunded:1,paidRevenue:799},
    {_id:{source:'tiktok'},...emptyTotals,placed:2},
  ]);
  assert.equal(rows[0].placed,3);assert.equal(rows[0].purchases,1);assert.equal(rows[0].revenue,799);assert.equal(rows[0].roas,null);
  const tiktok=rows.find(x=>x.source==='tiktok')!;assert.equal(tiktok.visits,0);assert.equal(tiktok.placed,2);assert.equal(tiktok.paid,0);
  const campaigns=mergeOrderAttribution(result.campaignMap,[
    {_id:{source:'facebook',campaign:'product_launch'},...emptyTotals,placed:2},
    {_id:{source:'tiktok',campaign:'product_launch'},...emptyTotals,placed:5},
  ],true);
  assert.equal(campaigns.find(x=>x.source==='facebook')?.placed,2);
  assert.equal(campaigns.find(x=>x.source==='tiktok')?.placed,5);
});
test('storefront tracking and receipt no longer call purchase or payment vendor pixels; no synthetic dashboard values',()=>{
  const load=(name:string)=>readFileSync(new URL('../'+name,import.meta.url),'utf8');
  assert.doesNotMatch(load('src/components/common/AnalyticsTracker.tsx'),/fbq|CompletePayment|posthog\.capture|dataLayer\.push/);
  assert.doesNotMatch(load('src/hooks/useOrderConfirmation.ts'),/fbq|CompletePayment/);
  assert.doesNotMatch(load('src/app/api/orders/route.ts'),/fireConversionEvent/);
  assert.doesNotMatch(load('src/components/admin/analytics/ConversionFunnelTab.tsx'),/1240|45000/);
  assert.match(load('src/components/common/AnalyticsTracker.tsx'),/globalPrivacyControl/);
});
test('ingestion rejects cross-site, oversized and opted-out payloads before DB access',async()=>{
  const {POST}=await import('../src/app/api/analytics/route');
  const send=(headers:Record<string,string>,body='{}')=>POST(new Request('https://www.pakodrive.pk/api/analytics',{method:'POST',headers,body}));
  assert.equal((await send({'sec-fetch-site':'cross-site'})).status,403);
  const optOut=await send({'sec-gpc':'1'});
  assert.equal(optOut.status,200);assert.equal((await optOut.json()).recorded,0);
  assert.equal((await send({},'x'.repeat(20001))).status,413);
  assert.equal((await send({},'{')).status,400);
  assert.equal((await send({},JSON.stringify({batch:Array(26).fill({})}))).status,400);
  assert.equal((await send({},JSON.stringify({type:'pageview',path:'/order-confirmation/private'}))).status,200);
});
