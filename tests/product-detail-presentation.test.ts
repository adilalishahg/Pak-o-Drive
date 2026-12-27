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
