import { cleanCampaign, cleanSource } from './attribution';

export type AnalyticsRange = 'today' | '7days' | '30days' | '90days' | 'all' | 'month' | 'year';
export function normalizeRange(value: string): AnalyticsRange | undefined {
  const aliases: Record<string, AnalyticsRange> = {
    today: 'today', '7d':'7days','7days':'7days', week:'7days','this week':'7days',
    '30d':'30days','30days':'30days', '90d':'90days','90days':'90days', all:'all',
    month:'month','this month':'month', year:'year','this year':'year',
  };
  return aliases[value.toLowerCase()];
}
const DAY = 86400000;
const PK_OFFSET = 5 * 3600000; // Pakistan observes UTC+05:00 year-round.
export function getPeriod(range: AnalyticsRange, now = new Date()) {
  const local = new Date(now.getTime() + PK_OFFSET);
  const year = local.getUTCFullYear(), month = local.getUTCMonth(), date = local.getUTCDate();
  const today = Date.UTC(year, month, date) - PK_OFFSET;
  const days = range === '7days' ? 7 : range === '30days' ? 30 : range === '90days' ? 90 : 1;
  const start = range === 'all' ? undefined : new Date(
    range === 'month' ? Date.UTC(year, month, 1)-PK_OFFSET :
    range === 'year' ? Date.UTC(year, 0, 1)-PK_OFFSET : today - (days-1)*DAY
  );
  const bounds = {...(start ? {$gte:start} : {}), $lte:now};
  return {start, now, bounds, today, chartStart: start && range !== 'year' ? start.getTime() : Math.max(start?.getTime() ?? -Infinity,today-29*DAY)};
}
export function bucketKey(date: Date, hourly = false) {
  return new Date(date.getTime()+PK_OFFSET).toISOString().slice(0, hourly ? 13 : 10).replace('T','-');
}

export type SessionRow = {_id:string; source?:unknown; campaign?:unknown; first:Date; view:number; cart:number; begin:number; device?:string; page:number};
export type OrderSessionRow = {_id:string; last:Date};
export type OrderTotals = {placed:number; confirmed:number; paid:number; delivered:number; refunded:number; cancelled:number; paidRevenue:number; placedValue:number};
export const emptyTotals: OrderTotals = {placed:0,confirmed:0,paid:0,delivered:0,refunded:0,cancelled:0,paidRevenue:0,placedValue:0};
export type AttributionRow = OrderTotals & {source:string; campaign?:string; visits:number; add_to_carts:number; convertedSessions:number; purchases:number; revenue:number; roas:null};
export const pct = (n:number,d:number) => d ? Math.round(n/d*1000)/10 : null;
export function summarizeSessions(sessions:SessionRow[], orders:OrderSessionRow[], hourly=false) {
  const orderMap = new Map(orders.map(row => [row._id, row.last.getTime()]));
  const sourceMap = new Map<string,AttributionRow>();
  const campaignMap = new Map<string,AttributionRow>();
  const trend = new Map<string,{sessions:number;converted:number}>();
  let views=0,carts=0,begins=0,end=0,converted=0,cartWithoutOrder=0,mobile=0,desktop=0;
  function add(map:Map<string,AttributionRow>, source:string, campaign:string|undefined, cart:boolean, didOrder:boolean) {
    const key = source + '/' + (campaign||'');
    const row = map.get(key) || {...emptyTotals,source,campaign,visits:0,add_to_carts:0,convertedSessions:0,purchases:0,revenue:0,roas:null};
    row.visits++; if(cart) row.add_to_carts++; if(didOrder) row.convertedSessions++;
    map.set(key,row);
  }
  for (const session of sessions) {
    const source=cleanSource(session.source), campaign=cleanCampaign(session.campaign);
    const didOrder=(orderMap.get(session._id) ?? -Infinity) >= session.first.getTime();
    const viewed=!!session.view, cart=!!session.cart, begin=!!session.begin;
    if(viewed) views++;
    if(viewed && cart) carts++;
    if(viewed && cart && begin) begins++;
    if(viewed && cart && begin && didOrder) end++;
    if(didOrder) converted++;
    if(cart && !didOrder) cartWithoutOrder++;
    if(session.device==='Mobile') mobile++; else if(session.device==='Desktop') desktop++;
    add(sourceMap,source,undefined,cart,didOrder);
    if(campaign) add(campaignMap,source,campaign,cart,didOrder);
    const key=bucketKey(session.first,hourly), point=trend.get(key)||{sessions:0,converted:0};
    point.sessions++; if(didOrder) point.converted++;
    trend.set(key,point);
  }
  const count=sessions.length;
  const steps = [
    ['Recorded sessions','First-party sessions with a recorded storefront event',count],
    ['Product views','Same sessions with a product view',views],
    ['Added to cart','Same sessions with product view and cart add',carts],
    ['Began checkout','Same sessions also recording checkout start',begins],
    ['Placed order','Same sessions with a saved order; not proof of payment',end],
  ] as const;
  const funnel=steps.map(([label,description,n],i)=>({step:i+1,label,description,count:n,conversionFromPrevious:pct(n,i?steps[i-1][2]:count),conversionToEnd:pct(n,count)}));
  return {sourceMap,campaignMap,trend,funnel,conversionRate:pct(converted,count),count,converted,cartWithoutOrder,mobile,desktop};
}
export function mergeOrderAttribution(map:Map<string,AttributionRow>, rows: (OrderTotals & {_id:{source?:unknown;campaign?:unknown}})[], byCampaign=false) {
  for (const {_id,...stats} of rows) {
    const source=cleanSource(_id.source),campaign=byCampaign?cleanCampaign(_id.campaign):undefined;
    if (byCampaign && !campaign) continue;
    const key=source+'/'+(campaign||'');
    const row=map.get(key)||{...emptyTotals,source,campaign,visits:0,add_to_carts:0,convertedSessions:0,purchases:0,revenue:0,roas:null};
    for (const field of Object.keys(emptyTotals) as (keyof OrderTotals)[]) row[field]+=stats[field]||0;
    row.purchases=row.paid; row.revenue=row.paidRevenue;
    map.set(key,row);
  }
  return [...map.values()].sort((a,b)=> b.visits-a.visits || b.placed-a.placed || a.source.localeCompare(b.source));
}
