import type { Platform } from './content';
export type DispatchOutcome = {platform:Platform; status:string; id?:string; error?:string};

/** At most one organic post per channel per invocation; a failed channel cannot starve others. */
export async function dispatchPerPlatform(approved:readonly Platform[], dispatch:(platform:Platform)=>Promise<DispatchOutcome>):Promise<DispatchOutcome[]> {
  return Promise.all([...new Set(approved)].map(async platform => {
    try { return await dispatch(platform); }
    catch { return {platform,status:'failed',error:'Unexpected dispatch error; inspect the queue before retrying.'}; }
  }));
}
export function summarizeBatch(outcomes:DispatchOutcome[]) {
  const bad=outcomes.some(o=>['failed','needs_review','blocked'].includes(o.status));
  const sent=outcomes.some(o=>['submitted','published'].includes(o.status));
  return {status:bad ? (sent?'partial':'failed') : (sent?'processed':outcomes.some(o=>o.status==='skipped')?'skipped':outcomes.some(o=>o.status==='deferred')?'deferred':'idle'),results:outcomes,processed:outcomes.filter(o=>!!o.id).length};
}
