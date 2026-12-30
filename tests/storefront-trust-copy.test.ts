import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { DEFAULT_STORE_ANNOUNCEMENT, storefrontAnnouncement } from '../src/lib/storefrontTrustCopy.ts';

test('legacy announcement gets approved policy copy; custom offers stay unchanged', () => {
  assert.equal(storefrontAnnouncement('🎉 Free Shipping on orders above PKR 5,000 | 📦 30-Day Easy Returns | Shop Now →'),
    '🎉 Free nationwide delivery on Rs. 5,000+ | 📦 7-Day Returns: Eligibility Applies | Shop Now →');
  assert.equal(storefrontAnnouncement('Weekend deal | Shop now'), 'Weekend deal | Shop now');
  assert.doesNotMatch(DEFAULT_STORE_ANNOUNCEMENT, /30-Day/);
  assert.match(DEFAULT_STORE_ANNOUNCEMENT, /5,000/);
});
test('homepage and new welcome emails do not promise unverified returns, card or package inspection', () => {
  const homepage = readFileSync('src/components/home/HomeModernLayout.tsx','utf8');
  assert.doesNotMatch(homepage, /no questions asked|secure card payments|Inspect your package|30-Day Easy Returns/);
  assert.match(homepage, /href: '\/return-policy'/);
  const welcome = readFileSync('src/lib/emails/welcomeTemplate.ts','utf8');
  assert.doesNotMatch(welcome, /30-Day Easy Returns|Simply return\/replace/);
  assert.match(welcome, /\/return-policy/);
});
test('checkout noindex metadata is server-rendered without a nested head in the client page', () => {
  const page = readFileSync('src/app/checkout/page.tsx','utf8');
  const layout = readFileSync('src/app/checkout/layout.tsx','utf8');
  assert.doesNotMatch(page, /<head>/);
  assert.match(layout, /robots: \{ index: false, follow: false, noarchive: true \}/);
});
