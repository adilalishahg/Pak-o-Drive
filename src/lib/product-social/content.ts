import { socialWhatsAppContact, type SocialWhatsAppContact } from './contact';

export type SocialProduct = {
  _id: unknown; name: string; slug?: string; description?: string; price: number; stock: number;
  status?: string; seoNoIndex?: boolean; image: string; brand?: string; category?: string;
  subcategory?: string; video?: string; variants?: {name: string; price: number; stock: number; image?: string}[];
};
export const platforms = ['facebook', 'instagram', 'tiktok'] as const;
export type Platform = typeof platforms[number];
export const siteUrl = () => (process.env.NEXT_PUBLIC_SITE_URL || 'https://www.pakodrive.pk').replace(/\/$/, '');
export function productUrl(p: SocialProduct) {
  return siteUrl() + '/product/' + encodeURIComponent(p.slug || String(p._id));
}
export function absoluteMedia(value: string): string {
  try {
    const u = new URL(value, siteUrl());
    return u.protocol === 'https:' && !u.username && !u.password ? u.href : '';
  } catch { return ''; }
}
export function isPublished(p: SocialProduct) { return (p.status || 'published') === 'published' && !p.seoNoIndex; }
const validPrice = (price:number) => Number.isFinite(price) && price > 0 && Number.isSafeInteger(Math.round(price * 100)) && Math.round(price * 100) > 0;
const availableOption = (option:{price:number;stock:number}) => Number.isFinite(option.stock) && option.stock > 0 && validPrice(option.price);

/** Derive caption and artwork from the same current, in-stock catalog prices. Never infer a sale. */
export function socialPrice(p: Pick<SocialProduct,'price'|'stock'|'variants'>) {
  const options = p.variants?.length ? p.variants.filter(availableOption) : [];
  const prices = p.variants?.length ? options.map(v=>v.price) : availableOption(p) ? [p.price] : [];
  if (!prices.length) return null;
  const minor = prices.map(price=>Math.round(price * 100));
  const min = Math.min(...minor), max = Math.max(...minor);
  const amount = (value:number) => (value/100).toLocaleString('en-PK',{maximumFractionDigits:2});
  return {
    label: min === max ? `PKR ${amount(min)}` : `PKR ${amount(min)}–${amount(max)}`,
    variantNames: options.map(v=>v.name),
    isVariant: Boolean(p.variants?.length),
  };
}
export function purchasable(p: SocialProduct) { return socialPrice(p) !== null; }

/** Match only a fully published TikTok job for this specific launch or rotation slot. */
export function correspondingTikTokJobQuery(job:{productId:string;kind?:string;rotationSlot?:string}) {
  const base={productId:job.productId,platform:'tiktok',status:'published',postUrl:{$type:'string',$ne:''}};
  if(job.kind==='rotation') return job.rotationSlot ? {...base,kind:'rotation',rotationSlot:job.rotationSlot} : null;
  return {...base,kind:{$in:['launch',null]}};
}
/** Upload IDs, short links, profiles, other accounts and guessed URLs are never published as a video link. */
export function verifiedTikTokVideoLink(value:unknown, expectedHandle:string):string|undefined {
  if(typeof value!=='string') return;
  try {
    const url=new URL(value);
    const match=url.pathname.match(/^\/@([a-z0-9_.]{2,32})\/video\/([0-9]{8,30})\/?$/i);
    if(url.protocol!=='https:'||!['tiktok.com','www.tiktok.com'].includes(url.hostname)||url.username||url.password||url.port||!match) return;
    if(match[1].toLowerCase()!==expectedHandle.trim().replace(/^@/,'').toLowerCase()) return;
    return `https://www.tiktok.com/@${match[1]}/video/${match[2]}`;
  }catch{}
}
export function productCaption(
  p: SocialProduct, platform: Platform, kind:'launch'|'rotation'='launch',
  matchingTikTok?:{url:string;account:string},
  contact:SocialWhatsAppContact=socialWhatsAppContact(),
) {
  const price = socialPrice(p);
  if (!price) throw new Error('No available catalog price');
  // Use only verified catalog fields; no invented claims, reviews or performance.
  const tags = [p.brand, p.category, p.subcategory].filter(Boolean).map(s=>'#'+s!.replace(/[^a-zA-Z0-9]/g,'')).filter(s=>s.length>1);
  const link = platform === 'facebook' ? productUrl(p) + '?utm_source=facebook&utm_medium=social&utm_campaign=product_'+kind : 'Shop at www.pakodrive.pk — search the product name';
  const tiktok = platform==='facebook'&&matchingTikTok ? verifiedTikTokVideoLink(matchingTikTok.url,matchingTikTok.account) : undefined;
  const cta=link+(tiktok?'\nTikTok video: '+tiktok:'');
  // Put both confirmed links before optional variant names/tags so long options cannot truncate them.
  const required=`${p.name.slice(0,300)}\n${price.label}\nRawalpindi & Islamabad: order online. Cash on delivery across Pakistan, subject to store policies.\n${cta}`;
  const variants = price.variantNames.length ? '\nAvailable: ' + price.variantNames.join(', ') : '';
  // Use a visible number on every network; Facebook supports ordinary caption links.
  // TikTok's caption is not guaranteed clickable, so the number is copyable text there.
  const footer=`\nWhatsApp: ${contact.display}${platform==='facebook'?' '+contact.url:''}`;
  const body=required+variants+`\n#Pakodrive #Rawalpindi #Islamabad #Pakistan ${[...new Set(tags)].join(' ')}`;
  // Long option names/hashtags must never truncate the final customer contact.
  return body.slice(0,2000-footer.length).trimEnd()+footer;
}
export function catalogRows(p: SocialProduct) {
  if (!isPublished(p) || !absoluteMedia(p.image)) return [];
  const base = String(p._id);
  const variants = p.variants?.length ? p.variants : [{name:'', price:p.price, stock:p.stock, image:p.image}];
  return variants.filter(v=>Number.isFinite(v.price)&&v.price>0).map(v=>({
    // Use a stable SKU-like ID based on the option name, not array index or transient subdocument ID.
    id: v.name ? base+'-'+Buffer.from(v.name.trim().toLowerCase()).toString('base64url') : base,
    item_group_id: v.name ? base : '',
    title: (p.name + (v.name ? ' - '+v.name : '')).slice(0,150),
    description: (p.description || p.name).slice(0,5000),
    availability: v.stock > 0 ? 'in stock' : 'out of stock',
    condition:'new',
    price: v.price.toFixed(2)+' PKR',
    link: productUrl(p)+(v.name?'?variant='+encodeURIComponent(v.name):''),
    image_link: absoluteMedia(v.image || p.image) || absoluteMedia(p.image),
    brand: p.brand || '',
  }));
}
export function serializeCatalog(products: SocialProduct[]) {
  const fields = ['id','item_group_id','title','description','availability','condition','price','link','image_link','brand'] as const;
  const csv = (val: string) => '"' + val.replace(/"/g,'""') + '"';
  return [fields.join(','), ...products.flatMap(catalogRows).map(r=>fields.map(k=>csv(r[k])).join(','))].join('\r\n')+'\r\n';
}
