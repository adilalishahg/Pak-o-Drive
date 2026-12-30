import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { calculateDeliveryFee, FREE_DELIVERY_THRESHOLD_PKR } from '../src/lib/shippingRates';
import { buildLegacyFallbackPolicy, calculateShippingFromPolicy as serverPolicyQuote } from '../src/lib/commerce/policyService';
import { calculateShippingFromPolicy as browserPolicyQuote } from '../src/lib/commerce/policyCalculator';
import { approvedShippingPolicy, approvedReturnPolicy, approvedTermsConditions } from '../src/lib/commerce/approvedPolicyCopy';

const policy = buildLegacyFallbackPolicy();
const cities = [['Rawalpindi',0],['Islamabad',0],['Wah Cantt',0],['Taxila',0],['rwp',0],['isb',0],['Lahore',200],['Peshawar',200],['Karachi',300],['Quetta',350],['Skardu',350],['Other City',250],['Islamabad fake',250],['ra',250]] as const;
for (const [city, fee] of cities) {
  test(`${city}: checkout and fallback policy preserve local eligibility and ${FREE_DELIVERY_THRESHOLD_PKR} threshold`, () => {
    for(const subtotal of [0, 799, 4999, 4999.99, 5000, 5000.01, 7999, 8000]) {
      const quote = calculateDeliveryFee(city, subtotal);
      assert.equal(quote.rate, subtotal >= FREE_DELIVERY_THRESHOLD_PKR ? 0 : fee);
      assert.equal(quote.originalRate, fee);
      for (const calculate of [serverPolicyQuote, browserPolicyQuote]) {
        const { codAvailable, policyVersion, policySource, ...fallback } = calculate(policy, 'legacy_fallback', { city, subtotalPkr: subtotal });
        assert.deepEqual(fallback, quote);
        assert.equal(codAvailable,true); assert.equal(policyVersion,0); assert.equal(policySource,'legacy_fallback');
      }
    }
  });
}

test('public fallback policy carries the same thresholds and existing regional fees', () => {
  assert.deepEqual(policy.shippingZones.map(z=>[z.id,z.standardFee,z.freeDeliveryThreshold]), [['twin_cities',0,0],['sindh',300,5000],['punjab_kpk',200,5000],['remote',350,5000]]);
  assert.equal(policy.defaultShippingFee,250); assert.equal(policy.defaultFreeThreshold,5000);
  assert.equal(policy.returnPolicy.windowDays,7); assert.equal(policy.returnPolicy.requiresEvidence,true);
  assert.deepEqual(policy.returnPolicy.eligibleConditions,['damaged','wrong_item','defective']);
});

test('narrow render transforms preserve unrelated stored content and custom policies', () => {
 const shipping = '### Shipping Charges\n- Free shipping on orders above PKR 5,000\n- Standard shipping: PKR 200 for orders below PKR 5,000\n\n### Tracking\nOwner custom tracking text';
 const updated = approvedShippingPolicy(shipping);
 for (const term of [/Rs\. 5,000\+/,/PKR 200/,/PKR 300/,/PKR 350/,/PKR 250/,/Wah Cantt and Taxila/,/Owner custom tracking text/]) assert.match(updated,term);
 assert.doesNotMatch(updated,/above PKR 5,000|Standard shipping: PKR 200/);
 const original = 'We offer a hassle-free **30-day return policy**.\n\n- Product not as described\n1. Contact us via WhatsApp or email within 30 days\n2. Share your order ID and reason for return\n3. We will arrange pickup or ask you to ship the item back\n4. Refund or replacement processed within 3-5 business days\n- Items without original packaging after 7 days';
 const returns = approvedReturnPolicy(original);
 assert.doesNotMatch(returns,/30-day|within 30 days/i);
 assert.match(returns,/7 days of delivery/); assert.match(returns,/materially not-as-described/); assert.match(returns,/supporting photo\/video evidence/); assert.match(returns,/Refund or replacement processed within 3-5 business days/); assert.match(returns,/Items without original packaging after 7 days/);
 assert.match(approvedTermsConditions('- 30-day return policy on all products\n- Items must be in original condition and packaging'),/within 7 days of delivery with supporting evidence\.\n- Items must be in original condition and packaging/);
 for (const f of [approvedShippingPolicy, approvedReturnPolicy, approvedTermsConditions]) assert.equal(f('Custom terms: read before ordering.'),'Custom terms: read before ordering.');
});

test('transactional path continues to reprice server-side using the same calculator as checkout', () => {
 const checkout = readFileSync('src/hooks/useCheckout.ts','utf8'); const order = readFileSync('src/lib/commerce/transactionalCheckout.ts','utf8');
 assert.match(checkout,/calculateDeliveryFee\(formData.city, cartTotal\)/);
 assert.match(order,/calculateDeliveryFee\(customerDetails.city, calculatedTotal\)/);
 for(const [route,fn] of [['shipping-policy','approvedShippingPolicy'],['return-policy','approvedReturnPolicy'],['terms','approvedTermsConditions']]) assert.match(readFileSync(`src/app/${route}/page.tsx`,'utf8'),new RegExp(`parseMarkdown\\(${fn}\\(`));
});
