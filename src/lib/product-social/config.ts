import type {Platform} from './content';
export const graphVersion = () => /^v\d+\.\d+$/.test(process.env.META_GRAPH_API_VERSION||'') ? process.env.META_GRAPH_API_VERSION! : 'v24.0';
export const facebook = () => ({
  id: process.env.FACEBOOK_PAGE_ID || process.env.FB_PAGE_ID,
  token: process.env.FACEBOOK_PAGE_ACCESS_TOKEN || process.env.FB_PAGE_ACCESS_TOKEN || process.env.FACEBOOK_ACCESS_TOKEN,
});
export const instagram = () => ({id:process.env.INSTAGRAM_ACCOUNT_ID,token:process.env.INSTAGRAM_ACCESS_TOKEN});
export const buffer = () => ({token:process.env.BUFFER_ACCESS_TOKEN,organization:process.env.BUFFER_ORGANIZATION_ID,channels:{
  facebook:process.env.BUFFER_FACEBOOK_CHANNEL_ID,
  instagram:process.env.BUFFER_INSTAGRAM_CHANNEL_ID,
  tiktok:process.env.BUFFER_TIKTOK_CHANNEL_ID,
}});
export function expectedAccount(platform:Platform) {
  const override=process.env[`PRODUCT_SOCIAL_${platform.toUpperCase()}_ACCOUNT_NAME`]?.trim();
  return override || (platform==='facebook'?'Rasheed Car Sound System':process.env.PRODUCT_SOCIAL_ACCOUNT_NAME?.trim()||'Pakodrive');
}
// Explicit per-channel allowlist: never dispatch to an unapproved platform merely because a Buffer token exists.
export function platformEnabled(platform:Platform) {
  const value=process.env.PRODUCT_SOCIAL_ENABLED_PLATFORMS ?? 'facebook,tiktok';
  return value.split(',').map(v=>v.trim().toLowerCase()).includes(platform);
}
export function configured(platform:Platform) {
  if(!platformEnabled(platform)) return false;
  const b=buffer(), f=facebook(), i=instagram();
  if(platform==='facebook' && f.id && f.token) return true;
  if(platform==='instagram' && i.id && i.token) return true;
  return !!b.token; // A unique approved channel can be discovered by name.
}
export function channelStatuses() {
  return {autoEnabled:process.env.PRODUCT_SOCIAL_AUTO_PUBLISH==='true', facebook:configured('facebook'),instagram:configured('instagram'),tiktok:configured('tiktok'),
    cloudinary:!!(process.env.CLOUDINARY_CLOUD_NAME&&process.env.CLOUDINARY_API_KEY&&process.env.CLOUDINARY_API_SECRET),
    catalogConfigured:!!process.env.META_CATALOG_ID, catalogFeed:'/feeds/meta-catalog.csv',cronConfigured:!!process.env.PRODUCT_SOCIAL_CRON_SECRET};
}
