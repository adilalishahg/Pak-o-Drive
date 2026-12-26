// Fetch Metadata is browser-controlled, enabling same-origin requests behind the
// Appwrite preview reverse proxy without trusting arbitrary forwarded host headers.
export function isSameOriginAdminRequest(request:Request, canonicalSite:string) {
  const origin=request.headers.get('origin');
  const site=request.headers.get('sec-fetch-site');
  if(!origin || (site && site!=='same-origin')) return false;
  try {
    const parsed=new URL(origin);
    if(parsed.origin!==origin || !['https:','http:'].includes(parsed.protocol)) return false;
    if([new URL(request.url).origin,new URL(canonicalSite).origin].includes(origin))return true;
    return site==='same-origin' && parsed.protocol==='https:' && parsed.hostname.endsWith('.appwrite.network');
  }catch{return false;}
}
