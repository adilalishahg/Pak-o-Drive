import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const tokens = read('src/styles/design-tokens.css');
const css = read('src/app/globals.css');
const values = new Map([...tokens.matchAll(/(--pd-[\w-]+):\s*([^;]+);/g)].map(m => [m[1],m[2].trim()]));
function resolve(name, seen = []) {
  assert.ok(!seen.includes(name), 'alias cycle: ' + name);
  const value = values.get(name);
  assert.ok(value, 'missing design token ' + name);
  const alias = /^var\((--pd-[\w-]+)\)$/.exec(value);
  return alias ? resolve(alias[1], [...seen, name]) : value;
}
function luminance(hex) {
  assert.match(hex, /^#[\da-f]{6}$/i);
  const channels = hex.slice(1).match(/../g).map(n => parseInt(n, 16) / 255)
    .map(x => x <= 0.04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4);
  return channels[0]*.2126 + channels[1]*.7152 + channels[2]*.0722;
}
function ratio(a,b) {
  const [low,high] = [luminance(resolve(a)),luminance(resolve(b))].sort((x,y)=>x-y);
  return (high+.05)/(low+.05);
}
test('canonical token sheet loaded once; original brand variables preserved', () => {
  assert.equal(css.match(/@import "..\/styles\/design-tokens\.css";/g)?.length,1);
  assert.equal(resolve('--pd-primary'),'#ea580c');
  assert.equal(resolve('--pd-secondary'),'#0f172a');
  assert.equal(resolve('--pd-target-min'),'44px');
  assert.equal(resolve('--pd-radius-panel'),'12px');
  assert.doesNotMatch(css,/--pd-primary:\s*#/);
  assert.match(read('AGENTS.md'),/design\.md/);
  assert.match(read('CLAUDE.md'),/@AGENTS\.md/);
});
test('semantic foreground/background token pairs meet normal text contrast target', () => {
  for (const [a,b] of [
    ['--pd-text','--pd-surface'],['--pd-text-muted','--pd-surface'],
    ['--pd-on-action','--pd-action'],['--pd-on-action','--pd-action-hover'],
    ['--pd-success-text','--pd-success-surface'],['--pd-danger','--pd-surface'],
  ]) assert.ok(ratio(a,b)>=4.5,`${a} / ${b}: ${ratio(a,b)}`);
});
test('shared action and product cards use the contract rather than a new palette',()=>{
  const button=read('src/components/ui/ActionButton.tsx');
  const card=read('src/components/product/ProductCardModern.tsx');
  assert.match(button,/min-h-\[var\(--pd-target-min\)\]/);
  assert.match(button,/aria-busy=/);
  assert.match(button,/motion-reduce:transition-none/);
  assert.match(card,/var\(--pd-surface\)/);
  assert.match(card,/objectFit: 'contain'/);
  assert.match(css,/\.product-card-btn \{ min-height: var\(--pd-target-min\)/);
});
test('browser QA uses synthetic-only database and scoped read-only flow', () => {
  const workflow=read('.github/workflows/ui-visual-qa.yml');
  const script=read('scripts/ui-visual-qa.mjs');
  assert.match(workflow,/permissions:\s*\n\s*contents: read/);
  assert.match(workflow,/--network container:visual-qa-mongo/);
  assert.match(workflow,/READINESS_SEED_CONFIRM=ISOLATED_SYNTHETIC_ONLY/);
  assert.match(script,/http:\/\/127\.0\.0\.1:3578/);
  assert.match(script,/ISOLATED_SYNTHETIC_ONLY/);
  assert.match(script,/\[320, 360, 390, 430, 768, 1280\]/);
  assert.doesNotMatch(script,/placeOrder|\/api\/orders|handlePlaceOrder/);
});
