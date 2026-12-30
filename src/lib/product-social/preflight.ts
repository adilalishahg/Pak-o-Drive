/** Cheap inventory of due work before history/cap scans. No provider or write operations. */
export async function inspectDispatchWork<T>(ops: {
  hasProcessing: () => Promise<boolean>;
  findPending: () => Promise<T | null>;
  hasCooldown: () => Promise<boolean>;
  atDailyCap: () => Promise<boolean>;
}): Promise<{status:'idle'|'deferred'} | {status:'ready'; next:T}> {
  if (await ops.hasProcessing()) return {status:'deferred'};
  const next = await ops.findPending();
  if (!next) return {status:'idle'};
  if (await ops.hasCooldown() || await ops.atDailyCap()) return {status:'deferred'};
  return {status:'ready', next};
}
