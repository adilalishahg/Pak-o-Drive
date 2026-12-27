/** Read-only HTTP release gate and strictly isolated 10/50/100-user load runner. */
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';

const STAGES = [10, 50, 100];
const TIMEOUT_MS = 12_000;
const MAX_BODY_BYTES = 4 * 1024 * 1024;
const LIVE = 'www.pakodrive.pk';
const LOOPBACK = new Set(['127.0.0.1', '[::1]']);

function validateBase(raw, mode, previewHost) {
  let url;
  try { url = new URL(raw); } catch { throw new Error('Explicit HTTP(S) origin is required'); }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password ||
      url.pathname !== '/' || url.search || url.hash) throw new Error('Use an origin without path, credentials, or query');
  const local = LOOPBACK.has(url.hostname);
  if (mode === 'load') {
    if (!local || !url.port || url.protocol !== 'http:') throw new Error('Load tests only permit an explicit loopback HTTP port');
  } else if (!local) {
    if (url.protocol !== 'https:' || url.port ||
        (url.hostname !== LIVE && (!previewHost || url.hostname !== previewHost ||
          !url.hostname.endsWith('.appwrite.network')))) {
      throw new Error('Health check only supports canonical Pakodrive, a specifically approved Appwrite preview, or loopback');
    }
  }
  return url.origin;
}

function validateSlug(slug, mode) {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug || '') || slug.length > 160)
    throw new Error('A real fixture/product slug is required');
  if (mode === 'load' && !/^(qa|readiness)-/.test(slug)) throw new Error('Load test requires synthetic QA product slug');
  return slug;
}

async function readBounded(res) {
  if (!res.body) return '';
  const reader = res.body.getReader();
  const chunks = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > MAX_BODY_BYTES) throw new Error('response-too-large');
      chunks.push(value);
    }
    return Buffer.concat(chunks).toString('utf8');
  } finally {
    if (size > MAX_BODY_BYTES) await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

function pageSpecs(slug) {
  return [
    { name: 'home', path: '/', kind: 'html' },
    { name: 'shop', path: '/shop', kind: 'html' },
    { name: 'product', path: '/product/' + slug, kind: 'html', marker: slug },
    { name: 'checkout', path: '/checkout', kind: 'checkout' },
  ];
}

async function probe(base, spec) {
  const start = performance.now();
  let status = null;
  let issue;
  try {
    const url = new URL(spec.path, base);
    if (url.origin !== base) throw new Error('cross-origin');
    const res = await fetch(url, { method: 'GET', redirect: 'manual',
      headers: { 'User-Agent': 'Pakodrive-Readiness-Check/1.0', Accept: spec.kind === 'api' || spec.kind === 'private' ? 'application/json' : 'text/html' },
      signal: AbortSignal.timeout(TIMEOUT_MS) });
    status = res.status;
    const type = res.headers.get('content-type') || '';
    // Never retain or report response bodies (they can include sensitive data).
    if (spec.kind === 'private') {
      await res.body?.cancel();
      if (status !== 401) issue = 'unexpected-auth-status';
    } else if (status !== 200) {
      await res.body?.cancel();
      issue = 'unexpected-status';
    } else {
      const body = await readBounded(res);
      if (spec.kind === 'api') {
        if (!type.includes('application/json')) issue = 'expected-json';
        else {
          const data = JSON.parse(body);
          if (data.success !== true || !Array.isArray(data.data) || data.data.length === 0) issue = 'empty-or-invalid-catalog';
        }
      } else if (!type.includes('text/html') || !/<html[\s>]/i.test(body) ||
          !/pak[- ]?o[- ]?drive|pakodrive/i.test(body) || /Application error: a server-side exception|NEXT_HTTP_ERROR_FALLBACK;404/i.test(body)) {
        issue = 'unexpected-html';
      } else if (spec.marker && !body.toLowerCase().includes(spec.marker)) issue = 'expected-product-missing';
      else if (spec.kind === 'checkout' && !/checkout|shopping cart is empty/i.test(body)) issue = 'expected-checkout-missing';
    }
  } catch (error) {
    issue = error.name === 'TimeoutError' ? 'timeout' :
      error.message === 'response-too-large' ? 'response-too-large' : 'request-or-response-error';
  }
  return { route: spec.name, status, ok: !issue, ...(issue ? { issue } : {}), ms: Math.round(performance.now() - start) };
}

export async function smokeCheck({ baseUrl, slug, approvedPreviewHost }) {
  const base = validateBase(baseUrl, 'health', approvedPreviewHost);
  const pages = pageSpecs(validateSlug(slug, 'health'));
  const checks = [];
  for (const spec of [...pages,
    { name: 'catalog', path: '/api/products?view=cards&limit=1', kind: 'api' },
    { name: 'orders-auth', path: '/api/orders', kind: 'private' },
  ]) checks.push(await probe(base, spec));
  return { mode: 'read-only-health', ok: checks.every(check => check.ok), checks };
}

function quantile(sorted, p) {
  return sorted[Math.max(0, Math.ceil(sorted.length * p) - 1)] || 0;
}

function summarize(users, elapsed, samples) {
  const latencies = samples.map(s => s.ms).sort((a, b) => a - b);
  const failures = samples.filter(s => !s.ok);
  const statuses = {};
  for (const sample of samples) {
    const key = sample.status ?? 'networkError';
    statuses[key] = (statuses[key] || 0) + 1;
  }
  const p95 = quantile(latencies, 0.95);
  const failureRate = failures.length / samples.length;
  const perRoute = {};
  for (const route of new Set(samples.map(s => s.route))) {
    const list = samples.filter(s => s.route === route);
    perRoute[route] = { requests: list.length, failures: list.filter(s => !s.ok).length,
      p95Ms: quantile(list.map(s => s.ms).sort((a,b)=>a-b), 0.95) };
  }
  return { users, requests: samples.length, failures: failures.length,
    failureRatePct: Number((failureRate * 100).toFixed(2)), statuses, perRoute,
    p50Ms: quantile(latencies, 0.5), p95Ms: p95, p99Ms: quantile(latencies, 0.99),
    maxMs: latencies.at(-1), requestsPerSecond: Number((samples.length / (elapsed / 1000)).toFixed(1)),
    gatePassed: failureRate <= 0.01 && p95 <= 3000 };
}

export async function runLoadStages({ baseUrl, slug, confirmation }) {
  if (confirmation !== 'ISOLATED_SYNTHETIC_ONLY') throw new Error('Explicit synthetic isolation confirmation is required');
  const base = validateBase(baseUrl, 'load');
  const specs = pageSpecs(validateSlug(slug, 'load'));
  const warmup = [];
  for (const spec of specs) warmup.push(await probe(base, spec));
  if (warmup.some(s => !s.ok)) return { mode: 'loopback-read-only-load', ok: false, warmup, stages: [], stoppedBefore: 10 };
  const stages = [];
  for (const users of STAGES) {
    const start = performance.now();
    // Each virtual user performs exactly four read-only page requests, rotating
    // the first route so this is not just a homepage burst. No cart submission,
    // AI search, customer records, real order data, or external assets requested.
    const batches = await Promise.all(Array.from({ length: users }, (_, index) => (async () => {
      const samples = [];
      for (let n = 0; n < specs.length; n++) {
        if (n) await wait(125);
        samples.push(await probe(base, specs[(index + n) % specs.length]));
        // A failed request is not retried; keep stage sample count predictable.
      }
      return samples;
    })()));
    const stage = summarize(users, performance.now() - start, batches.flat());
    stages.push(stage);
    if (!stage.gatePassed) break; // Never escalate a failing stage.
    await wait(1000);
  }
  return { mode: 'loopback-read-only-load', ok: stages.length === STAGES.length && stages.every(s => s.gatePassed), warmup, stages };
}

async function main() {
  const env = process.env;
  const args = { baseUrl: env.READINESS_BASE_URL, slug: env.READINESS_PRODUCT_SLUG };
  let report;
  if (process.argv[2] === 'health') report = await smokeCheck({ ...args, approvedPreviewHost: env.READINESS_APPROVED_PREVIEW_HOST });
  else if (process.argv[2] === 'load') report = await runLoadStages({ ...args, confirmation: env.READINESS_LOAD_CONFIRM });
  else throw new Error('Usage: node scripts/readiness-http.mjs health|load');
  console.log(JSON.stringify(report, null, 2));
  if (!report.ok) process.exitCode = 1;
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  main().catch(error => { console.error(error.message); process.exitCode = 1; });
}
