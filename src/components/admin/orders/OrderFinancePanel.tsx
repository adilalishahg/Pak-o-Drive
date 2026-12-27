'use client';
import React, {useState} from 'react';
import type {OrderData} from '@/types';

const keys = ['supplier','shipping','packing','fees','refunds'] as const;
const labels = {supplier:'Supplier purchase cost (all items)',shipping:'Actual courier / rider cost',packing:'Packaging cost',fees:'COD / transaction fees & other direct costs',refunds:'Actual refunds paid'};

export function OrderFinancePanel({order,onSave}:{order:OrderData;onSave:(body:Record<string,unknown>)=>Promise<void>}) {
  const [values,setValues] = useState(()=>Object.fromEntries(keys.map(k=>[k,order.expenses?.[k]?.toString() ?? ''])));
  const [reference,setReference]=useState('');
  const [verified,setVerified]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const valid=keys.every(k=>values[k]!=='' && Number.isFinite(Number(values[k])) && Number(values[k])>=0);
  const margin=order.status==='Delivered' && order.paymentStatus==='paid' && order.expenses && keys.every(k=>typeof order.expenses?.[k]==='number')
    ? order.totalAmount-keys.reduce((s,k)=>s+order.expenses![k],0):null;
  const save=async (body:Record<string,unknown>)=>{
    setBusy(true);setError('');
    try{await onSave(body)}catch(e){setError(e instanceof Error?e.message:'Could not save record')}finally{setBusy(false)}
  };
  return <div className="card border-0 shadow-sm rounded-4 p-3 mb-3">
    <h6 className="fw-bold">Payment &amp; actual order profit</h6>
    <p className="small mb-2">Payment: <strong>{order.paymentStatus || 'unpaid'}</strong> · {order.paymentMethod}</p>
    {order.paymentStatus==='refunded' ? <p className="small text-muted">Refund recorded</p> : order.paymentStatus==='paid' ? <p className="small text-success">Verified reference: {order.paymentReference || 'Legacy record'}</p> : <>
      <input className="form-control form-control-sm mb-2" placeholder="Transaction / COD remittance reference" value={reference} onChange={e=>setReference(e.target.value)} maxLength={200}/>
      <label className="small mb-2 d-flex gap-2"><input type="checkbox" checked={verified} onChange={e=>setVerified(e.target.checked)}/> I checked the actual payment/remittance.</label>
      <button className="btn btn-sm btn-outline-success mb-3" disabled={busy||!verified||reference.trim().length<4||(order.paymentMethod==='COD'&&order.status!=='Delivered')} onClick={()=>void save({action:'verify_payment',reference})}>Mark payment verified</button>
    </>}
    {order.paymentStatus==='paid' && ['Pending','Confirmed','Processing','Packed'].includes(order.status) && <div className="border-top mt-2 pt-2">
      <p className="small">If cancelling a prepaid order, first refund the full amount outside this website, then record the actual refund.</p>
      <button disabled={busy} className="btn btn-sm btn-outline-danger" onClick={()=>{
        const ref=window.prompt('Actual FULL refund transaction reference (does not transfer money):');
        if(ref && ref.trim().length>=4 && window.confirm('Confirm you already returned the full payment to the customer.')) void save({action:'verify_refund',reference:ref});
      }}>Record completed refund</button>
    </div>}
    <div className="border-top pt-2 small text-muted">Enter actual PKR costs for this order. Enter 0 only when no cost was incurred.</div>
    {keys.map(k=><label key={k} className="small mt-2">{labels[k]}<input type="number" min="0" max="100000000" step="0.01" value={values[k]} onChange={e=>setValues(p=>({...p,[k]:e.target.value}))} className="form-control form-control-sm"/></label>)}
    <button className="btn btn-sm btn-outline-primary mt-2" disabled={!valid||busy} onClick={()=>void save({action:'save_expenses',expenses:Object.fromEntries(keys.map(k=>[k,Number(values[k])]))})}>Save actual expenses</button>
    <p className="small mt-2 mb-0"><strong>Realized order contribution:</strong> {margin===null?'Not available until delivered, payment verified and actual costs recorded':`PKR ${margin.toLocaleString(undefined,{maximumFractionDigits:2})}`}</p>
    <small className="text-muted">Excludes general business overhead and taxes not entered above.</small>
    {error&&<p className="small text-danger mt-2 mb-0" role="alert">{error}</p>}
  </div>;
}
