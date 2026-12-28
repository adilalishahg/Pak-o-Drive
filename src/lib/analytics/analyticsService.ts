import dbConnect from '../mongodb';
import Order from '../../models/Order';
import Product from '../../models/Product';
import Analytics from '../../models/Analytics';
import Contact from '../../models/Contact';
import Promotion from '../../models/Promotion';
import { sanitizeAnalyticsEvent, sessionPattern } from './attribution';
import { normalizeRange, getPeriod, summarizeSessions, mergeOrderAttribution, emptyTotals, bucketKey, pct, type OrderTotals, type SessionRow, type OrderSessionRow } from './metrics';

const MAX_SESSIONS=20000;
const activeStatuses=['Confirmed','Processing','Packed','On the Way','Shipped','Delivered','Return Requested','Return Approved','Returned','Replacement Processing','Refunded'];
const paidExpr={$eq:['$paymentStatus','paid']};
const conditionalCount=(condition:object)=>({$sum:{$cond:[condition,1,0]}});
const orderStats={
  placed:{$sum:1},
  confirmed:conditionalCount({$or:[{$eq:['$confirmationStatus','confirmed']},{$in:['$status',activeStatuses]},{$in:['Confirmed',{$ifNull:['$statusHistory.status',[]]}]}]}),
  paid:conditionalCount(paidExpr),
  delivered:conditionalCount({$or:[{$eq:['$status','Delivered']},{$in:['Delivered',{$ifNull:['$statusHistory.status',[]]}]}]}),
  refunded:conditionalCount({$eq:['$paymentStatus','refunded']}),
  cancelled:conditionalCount({$eq:['$status','Cancelled']}),
  paidRevenue:{$sum:{$cond:[paidExpr,'$totalAmount',0]}},
  placedValue:{$sum:'$totalAmount'},
};
const rangeOf=(range:string)=>normalizeRange(range)||'7days';
const eventFilter=(range:string,now=new Date())=>({schemaVersion:2,timestamp:getPeriod(rangeOf(range),now).bounds});
export async function fetchSessionCohort(range:string,now=new Date()){
  await dbConnect();
  const normalized=rangeOf(range), period=getPeriod(normalized,now);
  const events=eventFilter(normalized,now), signal=(type:string)=>({$max:{$cond:[{$eq:['$interactionType',type]},1,0]}});
  const [sessions,orders]=await Promise.all([
    Analytics.aggregate<SessionRow>([
      {$match:{...events,session_id:sessionPattern}},{$sort:{timestamp:1,_id:1}},
      {$group:{_id:'$session_id',first:{$min:'$timestamp'},source:{$first:'$utm_source'},campaign:{$first:'$utm_campaign'},device:{$first:'$device'},view:signal('view_product'),cart:signal('add_to_cart'),begin:signal('begin_checkout'),page:{$max:{$cond:[{$eq:['$type','pageview']},1,0]}}}},
      {$limit:MAX_SESSIONS+1}
    ]).option({maxTimeMS:10000}),
    Order.aggregate<OrderSessionRow>([{$match:{createdAt:period.bounds,analyticsSessionId:sessionPattern}},{$group:{_id:'$analyticsSessionId',last:{$max:'$createdAt'}}},{$limit:MAX_SESSIONS+1}]).option({maxTimeMS:10000})
  ]);
  // Never present truncated cohorts as complete.
  const cohortAvailable=sessions.length<=MAX_SESSIONS && orders.length<=MAX_SESSIONS;
  return {cohortAvailable,cohort:summarizeSessions(cohortAvailable?sessions:[],cohortAvailable?orders:[],normalized==='today')};
}

export async function fetchCardMetric(type:string,range:string,now=new Date()){
  await dbConnect();
  const normalized=rangeOf(range), period=getPeriod(normalized,now);
  const orderMatch={createdAt:period.bounds}, events=eventFilter(normalized,now);
  if(type==='orders') return Order.countDocuments(orderMatch);
  if(type==='revenue'||['aov','avg_order_value','average_order_value'].includes(type)){
    const result=await Order.aggregate<OrderTotals>([{$match:orderMatch},{$group:{_id:null,...orderStats}}]);
    const row=result[0]||emptyTotals;
    return type==='revenue'?row.paidRevenue:row.placed?row.placedValue/row.placed:0;
  }
  if(type==='pageviews') return Analytics.countDocuments({...events,type:'pageview'});
  if(type==='cart_clicks') return Analytics.countDocuments({...events,interactionType:'add_to_cart'});
  if(type==='whatsapp_clicks') return Analytics.countDocuments({...events,interactionType:'whatsapp_click'});
  if(type==='abandoned_cart') return null;
  if(['conversion','conversion_rate','sessions','unique_sessions','cart_without_order'].includes(type)){
    const {cohortAvailable,cohort}=await fetchSessionCohort(normalized,now);
    if(!cohortAvailable) return null;
    return type==='conversion'||type==='conversion_rate'?cohort.conversionRate:type==='cart_without_order'?cohort.cartWithoutOrder:cohort.count;
  }
  return undefined;
}

export async function fetchDashboardAnalytics(range:string='7days') {
  await dbConnect();
  const selectedRange=rangeOf(range), period=getPeriod(selectedRange), hourly=selectedRange==='today';
  const orderMatch={createdAt:period.bounds}, events=eventFilter(selectedRange,period.now);
  const bucket=(date:string)=>({$dateToString:{format:hourly?'%Y-%m-%d-%H':'%Y-%m-%d',date,timezone:'Asia/Karachi'}});
  const [sessionReport, summary, sourceOrders, campaignOrders, pageTrend, paidTrend, pageviews, cartClicks, whatsappClicks, searchesCount, productsCount, unreadContactsCount, activePromosCount, topProducts, locations] = await Promise.all([
    fetchSessionCohort(selectedRange,period.now),
    Order.aggregate<OrderTotals>([{$match:orderMatch},{$group:{_id:null,...orderStats}}]),
    Order.aggregate([{$match:orderMatch},{$group:{_id:{source:'$utmSource'},...orderStats}}]),
    Order.aggregate([{$match:{...orderMatch,utmCampaign:{$type:'string',$ne:''}}},{$group:{_id:{source:'$utmSource',campaign:'$utmCampaign'},...orderStats}}]),
    Analytics.aggregate([{$match:{...events,type:'pageview'}},{$group:{_id:bucket('$timestamp'),count:{$sum:1}}}]),
    Order.aggregate([{$match:{...orderMatch,paymentStatus:'paid'}},{$group:{_id:bucket('$createdAt'),revenue:{$sum:'$totalAmount'}}}]),
    Analytics.countDocuments({...events,type:'pageview'}),
    Analytics.countDocuments({...events,interactionType:'add_to_cart'}),
    Analytics.countDocuments({...events,interactionType:'whatsapp_click'}),
    Analytics.countDocuments({...events,interactionType:'search_intent'}),
    Product.countDocuments(),
    Contact.countDocuments({status:'Unread'}),
    Promotion.countDocuments(),
    Order.aggregate([{$match:{...orderMatch,paymentStatus:'paid'}},{$unwind:'$items'},{$group:{_id:'$items.productId',name:{$first:'$items.name'},image:{$first:'$items.image'},quantity:{$sum:'$items.quantity'},revenue:{$sum:{$multiply:['$items.price','$items.quantity']}}}},{$sort:{quantity:-1}},{$limit:5}]),
    Order.aggregate([{$match:{...orderMatch,status:'Delivered'}},{$group:{_id:{$toLower:{$ifNull:['$customerDetails.city','']}},count:{$sum:1}}},{$match:{_id:{$in:['karachi','lahore','islamabad','rawalpindi','faisalabad','multan','peshawar','quetta','sialkot','gujranwala']}}},{$sort:{count:-1}}]),
  ]);
  const {cohortAvailable,cohort}=sessionReport;
  const totals=summary[0]||emptyTotals;
  const marketing=mergeOrderAttribution(cohort.sourceMap,sourceOrders);
  const campaigns=mergeOrderAttribution(cohort.campaignMap,campaignOrders,true);
  const labels:string[]=[],revenue:number[]=[],conversion:(number|null)[]=[],pageviewsData:number[]=[];
  const viewsMap=new Map(pageTrend.map(row=>[row._id,row.count]));
  const paidMap=new Map(paidTrend.map(row=>[row._id,row.revenue]));
  const end=hourly?Math.floor(period.now.getTime()/3600000)*3600000:period.today;
  const start=hourly?period.today:period.chartStart;
  const stride=hourly?3600000:86400000;
  for(let ms=start;ms<=end;ms+=stride){
    const d=new Date(ms),key=bucketKey(d,hourly);
    labels.push(d.toLocaleString('en-PK',{timeZone:'Asia/Karachi',...(hourly?{hour:'numeric',hour12:true}:{month:'short',day:'numeric'})}));
    revenue.push(paidMap.get(key)||0);pageviewsData.push(viewsMap.get(key)||0);
    const point=cohort.trend.get(key);
    conversion.push(cohortAvailable&&point?pct(point.converted,point.sessions):null);
  }
  return {
    range:selectedRange,cohortAvailable,
    stats:{
      revenue:totals.paidRevenue,orders:totals.placed,orderLifecycle:totals,
      averageOrderValue:totals.placed?totals.placedValue/totals.placed:0,
      conversionRate:cohortAvailable?cohort.conversionRate:null,
      uniqueSessionsCount:cohortAvailable?cohort.count:null,
      convertedSessions:cohortAvailable?cohort.converted:null,
      cartWithoutOrder:cohortAvailable?cohort.cartWithoutOrder:null,
      // Actual unfinished-cart contents/removals and eventual orders are unknown.
      abandonedCartLeak:null,
      products:productsCount,unreadContacts:unreadContactsCount,activePromos:activePromosCount,pageviews,cartClicks,whatsappClicks,searchesCount,
    },
    marketing,campaigns,topProducts,
    funnel:cohortAvailable?cohort.funnel:[],
    insights:{searches:[],categories:[],devices:{mobile:cohort.mobile,desktop:cohort.desktop},locations:locations.map(row=>({city:row._id.charAt(0).toUpperCase()+row._id.slice(1),count:row.count}))},
    feed:[],
    charts:{labels,revenue,sales:revenue,conversion,pageviews:pageviewsData},
  };
}

export async function trackAnalyticsInteraction(body:unknown){
  const {recorded}=await trackAnalyticsInteractionsBatch([body]);
  return {recorded};
}
export async function trackAnalyticsInteractionsBatch(events:unknown[]){
  if(!Array.isArray(events)||!events.length) return {recorded:0};
  const docs=events.slice(0,25).map(body=>sanitizeAnalyticsEvent(body)).filter(doc=>doc!==null);
  if(!docs.length) return {recorded:0};
  await dbConnect();
  const inserted=await Analytics.insertMany(docs,{ordered:false});
  return {recorded:inserted.length};
}
