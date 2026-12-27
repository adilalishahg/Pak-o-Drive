'use client';
import {useCallback,useEffect,useState} from 'react';
import Link from 'next/link';
type Platform='facebook'|'instagram'|'tiktok';
const platforms:Platform[]=['facebook','instagram','tiktok'];
type Product={_id:string;name:string;slug?:string;price:number;stock:number;variants?:{name:string;price:number;stock:number}[]};
type Job={_id:string;kind?:'launch'|'rotation';rotationSlot?:string;rotationExpiresAt?:string;productId:string;platform:Platform;status:string;error?:string;externalId?:string;postUrl?:string;providerState?:string;attempts:number};
type Config={autoEnabled:boolean;facebook:boolean;instagram:boolean;tiktok:boolean;cloudinary:boolean;catalogConfigured:boolean;catalogFeed:string;cronConfigured:boolean};
export default function ProductSocialPage(){
  const [products,setProducts]=useState<Product[]>([]),[jobs,setJobs]=useState<Job[]>([]);
  const [config,setConfig]=useState<Config|null>(null),[productId,setProductId]=useState('');
  const [selected,setSelected]=useState<Platform[]>(platforms),[busy,setBusy]=useState(false),[notice,setNotice]=useState('');
  const [checks,setChecks]=useState<{platform:Platform;ok:boolean;account?:string;error?:string}[]>([]);
  const load=useCallback(async()=>{
    const res=await fetch('/api/admin/products/social',{cache:'no-store'});
    const data=await res.json();
    if(!res.ok)throw new Error(data.error||'Unable to open queue');
    setJobs(data.jobs);setProducts(data.products);setConfig(data.config);
  },[]);
  useEffect(()=>{load().catch(e=>setNotice(e.message));},[load]);
  async function action(payload:Record<string,unknown>){
    setBusy(true);setNotice('');
    try{
      const res=await fetch('/api/admin/products/social',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
      const data=await res.json();if(!res.ok)throw new Error(data.error||'Action failed');
      if(payload.action==='verify'&&data.results){setChecks(data.results);setNotice('Read-only connection check completed. No posts sent.');}
      else if(payload.action==='run'&&Array.isArray(data.results)) setNotice('Queue '+data.status+': '+data.results.map((r:{platform:string;status:string;error?:string})=>r.platform+': '+r.status+(r.error?' ('+r.error+')':'')).join(' · '));
      else setNotice('Queue result: '+data.status);
      await load();
    }catch(e){setNotice(e instanceof Error?e.message:'Request failed');}finally{setBusy(false);}
  }
  const current=products.find(p=>p._id===productId);
  const groupUrl=current?'https://www.pakodrive.pk/product/'+encodeURIComponent(current.slug||current._id)+'?utm_source=facebook&utm_medium=group&utm_campaign=twin_cities':'';
  async function copyGroupDraft(){
    if(!current) return;
    const available=current.variants?.filter(v=>v.stock>0&&v.price>0)||[];
    const prices=available.length?available.map(v=>v.price):[current.price];
    const currency=(v:number)=>'Rs. '+v.toLocaleString('en-PK');
    const price=Math.min(...prices)===Math.max(...prices)?currency(Math.min(...prices)):currency(Math.min(...prices))+' – '+currency(Math.max(...prices));
    const variantText=available.length?'\nAvailable variants: '+available.map(v=>v.name).join(', '):'';
    try{await navigator.clipboard.writeText(current.name+'\n'+price+variantText+'\nRawalpindi & Islamabad: order online. Cash on delivery across Pakistan, subject to store policies.\n'+groupUrl+'\n#Rawalpindi #Islamabad #Pakodrive');setNotice('Group draft copied. Share only in groups that allow this product promotion.');}
    catch{setNotice('Clipboard access unavailable. Open the product link to share manually.');}
  }
  return <div className="container-fluid py-3">
    <Link href="/admin/products" className="btn btn-outline-secondary btn-sm mb-3">← Products</Link>
    <h3 className="fw-bold">Product Social Publishing</h3>
    <p className="text-muted">New products are queued once. Dispatch processes at most one job per approved channel per run, spaced at least 10 minutes apart, with a conservative limit of eight posts per channel per rolling day. Existing in-stock products rotate twice daily (12 PM and 7 PM Pakistan time), without reposting the same product within 24 hours.</p>
    {notice&&<div className="alert alert-info">{notice}</div>}
    <section className="card border-0 shadow-sm p-4 mb-3"><h5>Connections &amp; automation</h5>
      {config?<><div className="row g-2 mb-3">{platforms.map(p=><div className="col-sm-4" key={p}><div className="border rounded-3 p-3"><strong className="text-capitalize">{p}</strong><div className={config[p]?'text-success':'text-warning'}>{config[p]?'Credentials configured':'Not configured'}</div><small>{checks.find(c=>c.platform===p)?.ok?'Account verified':checks.find(c=>c.platform===p)?.error||'Permissions not yet tested'}</small></div></div>)}</div>
      <div>Automatic dispatch: <b>{config.autoEnabled?'Enabled':'Paused (server configuration)'}</b> · Cloudinary: {config.cloudinary?'Configured':'Missing'} · Cron: {config.cronConfigured?'Configured':'Missing'}</div>
      <div className="mt-3 d-flex flex-wrap gap-2"><button className="btn btn-outline-primary" disabled={busy} onClick={()=>action({action:'verify'})}>Check connections (read only)</button><button className="btn btn-outline-secondary" disabled={busy} onClick={()=>load().catch(e=>setNotice(e.message))}>Refresh queue</button></div></>:<p>Loading…</p>}
    </section>
    <section className="card border-0 shadow-sm p-4 mb-3"><h5>Facebook &amp; WhatsApp Business catalog</h5>
      <p>Connect this scheduled data feed in Meta Commerce Manager, then link the catalog to your Facebook Page and WhatsApp Business account. The feed includes each variant, live PKR price and availability. No unsolicited WhatsApp messages are sent.</p>
      <a href="/feeds/meta-catalog.csv" target="_blank" rel="noreferrer">Open Meta catalog CSV</a>
      <small className="text-muted mt-2">Feed ready is not confirmation that Meta has imported or linked the catalog. Verify in Commerce Manager.</small>
    </section>
    <section className="card border-0 shadow-sm p-4 mb-3"><h5>Queue a product manually</h5>
      <select className="form-select mb-3" value={productId} onChange={e=>setProductId(e.target.value)}><option value="">Choose published product</option>{products.map(p=><option value={p._id} key={p._id}>{p.name} — PKR {p.price.toLocaleString()}</option>)}</select>
      <div className="d-flex flex-wrap gap-3 mb-3">{platforms.map(p=><label key={p} className="text-capitalize"><input type="checkbox" className="form-check-input me-1" checked={selected.includes(p)&&!!config?.[p]} disabled={!config?.[p]} onChange={e=>setSelected(s=>e.target.checked?[...s,p]:s.filter(v=>v!==p))}/>{p}</label>)}</div>
      <div className="border rounded p-3 mb-3">
        <strong>Rawalpindi / Islamabad Facebook groups</strong>
        <p className="small text-muted mb-2">Prepare a localized product message. Only share in a group with rules permitting commercial posts; you choose the group and submit manually.</p>
        <button className="btn btn-outline-secondary btn-sm me-2" disabled={!current} onClick={copyGroupDraft}>Copy group post</button>
        {current&&<a className="btn btn-outline-primary btn-sm" href={'https://www.facebook.com/sharer/sharer.php?u='+encodeURIComponent(groupUrl)} target="_blank" rel="noreferrer">Open Facebook share</a>}
      </div>
      <p className="small text-muted">Queued content uses the current primary product image. Instagram and TikTok use a silent vertical photo reel. Existing posts are never submitted twice automatically.</p>
      <div className="d-flex flex-wrap gap-2"><button className="btn btn-primary" disabled={busy||!productId||!selected.some(p=>config?.[p])} onClick={()=>action({action:'enqueue',productId,platforms:selected.filter(p=>config?.[p])})}>Queue selected product</button>
      <button className="btn btn-outline-danger" disabled={busy} onClick={()=>{if(window.confirm('Process one queued job per connected approved platform? This can publish live organically.'))action({action:'run'});}}>Process per-channel queue</button></div>
    </section>
    <section className="card border-0 shadow-sm p-4 mb-3"><h5>Publishing history</h5><div className="table-responsive"><table className="table align-middle"><thead><tr><th>Product</th><th>Platform</th><th>Status</th><th>Provider response</th><th>Action</th></tr></thead><tbody>
      {jobs.length===0?<tr><td colSpan={5}>No product social jobs yet.</td></tr>:jobs.map(j=><tr key={j._id}><td>{products.find(p=>p._id===j.productId)?.name||j.productId}{j.kind==='rotation'&&<small className="d-block text-muted">Daily promotion</small>}</td><td className="text-capitalize">{j.platform}</td><td>{j.status==='submitted'?(j.providerState==='sent'?'Sent by provider · public link unverified':'Submitted / scheduled'):j.status==='needs_review'?'Needs review (do not repost)':j.status==='pending'&&!config?.[j.platform]?'Pending credentials':j.status}</td><td>{j.error||j.externalId||'—'} {j.postUrl&&/^https:\/\//.test(j.postUrl)&&<a href={j.postUrl} target="_blank" rel="noreferrer">View post</a>}</td><td>{['failed','skipped'].includes(j.status)&&!j.externalId&&!(j.kind==='rotation'&&j.rotationExpiresAt&&new Date(j.rotationExpiresAt)<=new Date())&&<button className="btn btn-outline-primary btn-sm" disabled={busy} onClick={()=>action({action:'retry',id:j._id})}>Retry</button>}</td></tr>)}
    </tbody></table></div></section>
  </div>;
}
