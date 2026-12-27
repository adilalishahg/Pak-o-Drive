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
export function purchasable(p: SocialProduct) {
  return p.variants?.length ? p.variants.some(v => v.stock > 0 && v.price > 0) : p.stock > 0 && p.price > 0;
}
export function productCaption(p: SocialProduct, platform: Platform, kind:'launch'|'rotation'='launch') {
  const available = p.variants?.filter(v=>v.stock > 0 && v.price > 0) || [];
  const prices = available.length ? available.map(v=>v.price) : [p.price];
  const min = Math.min(...prices), max = Math.max(...prices);
  const price = min === max ? `Rs. ${min.toLocaleString('en-PK')}` : `Rs. ${min.toLocaleString('en-PK')}–${max.toLocaleString('en-PK')}`;
  const variants = available.length ? '\nAvailable: ' + available.map(v=>v.name).join(', ') : '';
  // Use only verified catalog fields; no invented claims, reviews or performance.
  const tags = [p.brand, p.category, p.subcategory].filter(Boolean).map(s=>'#'+s!.replace(/[^a-zA-Z0-9]/g,'')).filter(s=>s.length>1);
  const cta = platform === 'facebook' ? productUrl(p) + '?utm_source=facebook&utm_medium=social&utm_campaign=product_'+kind : 'Shop at www.pakodrive.pk — search the product name';
  return `${p.name}\n${price}${variants}\nRawalpindi & Islamabad: order online. Cash on delivery across Pakistan, subject to store policies.\n${cta}\n#Pakodrive #Rawalpindi #Islamabad #Pakistan ${[...new Set(tags)].join(' ')}`.slice(0,2000);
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
