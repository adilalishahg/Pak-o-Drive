import assert from 'node:assert/strict';
import test from 'node:test';
import { cleanProductDescription, chooseCompanion } from '../src/lib/productDetailPresentation.ts';
import type { IProduct } from '../src/types/product';

const item = (id: string, name: string, subcategory = 'car-lights', stock = 1, variants = []) =>
  ({ _id: id, name, subcategory, stock, variants }) as unknown as IProduct;
const t10 = item('1', 'T10 RGB Remote Control LED Parking Lights Pair');
const drl = item('2', '17cm COB LED Daytime Running Lights (Pair)');
const vintage = item('3', 'Vintage perfume', 'perfumes');
const combo = item('4', 'Safety & Style LED Combo (17cm COB DRLs + T10 RGB Remote Lights)');

test('outdated product marketing shipping threshold and urgency are removed, specs retained', () => {
  const input = 'Plug & play T10 / W5W socket fitting.\n🛒 **Limited Stock Available!** Order now via Cash on Delivery across Pakistan. Add items worth Rs. 1500 for Free Delivery!\n12V DC';
  const clean = cleanProductDescription(input);
  assert.match(clean, /Plug & play T10/);
  assert.match(clean, /12V DC/);
  assert.doesNotMatch(clean, /1500|Limited Stock/);
  assert.doesNotMatch(cleanProductDescription('Free shipping on orders worth PKR 1500. 12V DC'), /1500/);
});
test('display only a known complementary pair and never duplicate a combo or choose an unrelated perfume', () => {
  assert.equal(chooseCompanion(t10, [t10, vintage, combo, drl]), drl);
  assert.equal(chooseCompanion(drl, [combo, vintage, t10]), t10);
  assert.equal(chooseCompanion(t10, [vintage, combo]), null);
  assert.equal(chooseCompanion(combo, [drl, t10]), null);
  assert.equal(chooseCompanion(t10, [item('5','17cm COB DRL', 'car-lights', 0)]), null);
});

test('phone screenshots: only marketing copy removed; separate honest image note', async () => {
  const { splitProductImageNote } = await import('../src/lib/productDetailPresentation.ts');
  const raw = '**🔥 VIRAL MUST BUY TIKTOK CAR & BIKE LIGHTING MOD!**\n\nPOV review: Unboxing and testing 16-color RGB T10 lights.\n\nPlug & play W5W.\n\n🛒 Order now via Cash on Delivery across Pakistan.\n\nImage note: AI-generated illustrations. Exact casing may vary; confirm socket fit.';
  const clean = cleanProductDescription(raw);
  assert.doesNotMatch(clean, /VIRAL MUST BUY|POV review|Order now via/);
  const {body,imageNote} = splitProductImageNote(clean);
  assert.match(body, /16-color RGB T10/);
  assert.match(body, /W5W/);
  assert.doesNotMatch(body, /Image note:/);
  assert.match(imageNote, /AI-generated illustrations/);
  assert.match(imageNote, /confirm socket fit/);
  assert.deepEqual(splitProductImageNote('Actual product description.'),{body:'Actual product description.',imageNote:''});
});

test('scoped responsive rules override Bootstrap default label and summary display', async () => {
  const {readFileSync} = await import('node:fs');
  const css=readFileSync('src/app/globals.css','utf8');
  assert.match(css,/\.pd-product-page \.pd-accordion-summary,[\s\S]*?display: grid; grid-template-columns: minmax\(0, 1fr\) 20px/);
  assert.match(css,/\.pd-product-page \.pd-pair-option\s*\{\s*grid-template-columns: 54px minmax\(0, 1fr\) 20px/);
  assert.match(css,/grid-auto-columns: calc\(\(100% - 8px\) \/ 2\)/);
  const component=readFileSync('src/components/product/ProductDetailInteractive.tsx','utf8');
  assert.doesNotMatch(component,/<details open/);
  assert.match(component,/pd-image-disclosure/);
});
