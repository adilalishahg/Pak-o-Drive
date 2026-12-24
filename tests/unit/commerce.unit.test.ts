import { describe, expect, it, vi, beforeEach } from 'vitest';
import {
  calculatePercentDiscountMinor,
  formatPKR,
  fromMinorUnits,
  multiplyMinor,
  sumMinor,
  toMinorUnits,
} from '@/lib/commerce/money';
import {
  canTransitionOrderStatus,
  shouldAutoRestockOnStatus,
} from '@/lib/commerce/orderStateMachine';
import {
  buildLegacyFallbackPolicy,
  buildProposedDraftPolicy,
} from '@/lib/commerce/policyService';
import {
  calculatePaymentDiscount,
  calculateShippingFromPolicy,
} from '@/lib/commerce/policyCalculator';
import { CommercePolicyUpdateSchema } from '@/lib/commerce/validation';
import { bookCourierParcel } from '@/lib/couriers';
import {
  detectMediaSignature,
  escapeHtml,
  escapeRegex,
  isValidPakistaniMobile,
  normalizePakistaniPhone,
  stripUnsafeKeys,
} from '@/lib/security';
import { buildProductJsonLd } from '@/lib/productSeo';
import type { IProduct } from '@/types';

describe('Money precision helpers', () => {
  it('avoids floating-point rounding drift using minor units', () => {
    const subtotal = sumMinor([toMinorUnits(1999.99), toMinorUnits(0.01), multiplyMinor(toMinorUnits(500.5), 2)]);
    expect(fromMinorUnits(subtotal)).toBe(3001);
    expect(calculatePercentDiscountMinor(toMinorUnits(2500), 10, toMinorUnits(200))).toBe(20000);
    expect(formatPKR(5000)).toContain('5,000');
  });
});

describe('Security & input sanitization helpers', () => {
  it('normalizes Pakistani local and international phone formats to E.164', () => {
    expect(normalizePakistaniPhone('0300-1234567')).toBe('923001234567');
    expect(normalizePakistaniPhone('+92 312 9876543')).toBe('923129876543');
    expect(normalizePakistaniPhone('00923451234567')).toBe('923451234567');
    expect(normalizePakistaniPhone('3001234567')).toBe('923001234567');
    expect(isValidPakistaniMobile('0300-1234567')).toBe(true);
    expect(isValidPakistaniMobile('12345')).toBe(false);
  });

  it('escapes HTML and regex metacharacters safely', () => {
    expect(escapeHtml('<script>alert("x")</script>')).toBe('&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;');
    expect(escapeRegex('a.*+?^${}()|[]\\b')).toBe('a\\.\\*\\+\\?\\^\\$\\{\\}\\(\\)\\|\\[\\]\\\\b');
  });

  it('strips prototype pollution and Mongo operator keys recursively', () => {
    const malicious = JSON.parse('{"name":"LED","__proto__":{"polluted":true},"$set":{"price":0},"a.b":1}');
    const cleaned = stripUnsafeKeys(malicious) as Record<string, unknown>;
    expect(cleaned.name).toBe('LED');
    expect('$set' in cleaned).toBe(false);
    expect('a.b' in cleaned).toBe(false);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it('detects real image/video binary magic bytes and rejects fake payloads', () => {
    const pngHeader = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
    const fakePhp = Buffer.from('<?php echo "evil"; ?>');
    expect(detectMediaSignature(pngHeader)).toBe('png');
    expect(detectMediaSignature(fakePhp)).toBeNull();
  });
});

describe('Order lifecycle state machine (Tests #17)', () => {
  it('allows valid lifecycle transitions including legacy On the Way', () => {
    expect(canTransitionOrderStatus('Pending', 'Confirmed').allowed).toBe(true);
    expect(canTransitionOrderStatus('Confirmed', 'Packed').allowed).toBe(true);
    expect(canTransitionOrderStatus('Packed', 'Shipped').allowed).toBe(true);
    expect(canTransitionOrderStatus('On the Way', 'Delivered').allowed).toBe(true);
    expect(canTransitionOrderStatus('Delivered', 'Return Requested').allowed).toBe(true);
    expect(shouldAutoRestockOnStatus('Cancelled')).toBe(true);
    expect(shouldAutoRestockOnStatus('Returned')).toBe(false);
  });

  it('rejects invalid backwards or terminal transitions', () => {
    expect(canTransitionOrderStatus('Delivered', 'Pending').allowed).toBe(false);
    expect(canTransitionOrderStatus('Cancelled', 'Delivered').allowed).toBe(false);
    expect(canTransitionOrderStatus('Refunded', 'Shipped').allowed).toBe(false);
    expect(canTransitionOrderStatus('Pending', 'Pending').allowed).toBe(false);
  });
});

describe('Centralized shipping & payment discount policy (Tests #30–#32)', () => {
  it('preserves draft shipping rates and deterministic city override precedence', () => {
    const draft = buildProposedDraftPolicy();
    expect(calculateShippingFromPolicy(draft, 'active_policy', { city: 'Rawalpindi', subtotalPkr: 1000 }).rate).toBe(150);
    expect(calculateShippingFromPolicy(draft, 'active_policy', { city: 'Lahore', subtotalPkr: 1000 }).rate).toBe(200);
    expect(calculateShippingFromPolicy(draft, 'active_policy', { city: 'Karachi', subtotalPkr: 1000 }).rate).toBe(250);
    expect(calculateShippingFromPolicy(draft, 'active_policy', { city: 'Skardu', subtotalPkr: 1000 }).rate).toBe(350);
    expect(calculateShippingFromPolicy(draft, 'active_policy', { city: 'Lahore', subtotalPkr: 5000 }).rate).toBe(0);

    // City override takes precedence over zone standard fee
    draft.shippingZones[0].cityOverrides.push({ city: 'Taxila', fee: 180 });
    expect(calculateShippingFromPolicy(draft, 'active_policy', { city: 'Taxila', subtotalPkr: 1000 }).rate).toBe(180);
  });

  it('keeps online payment discounts disabled by default and NEVER applies to COD', () => {
    const legacy = buildLegacyFallbackPolicy();
    const draft = buildProposedDraftPolicy();
    expect(calculatePaymentDiscount(legacy, { paymentMethod: 'JazzCash', subtotalPkr: 3000 }).discountAmount).toBe(0);
    expect(calculatePaymentDiscount(draft, { paymentMethod: 'Easypaisa', subtotalPkr: 3000 }).discountAmount).toBe(0);

    // Enable rule and verify COD is still 0, eligible online gets capped discount
    draft.paymentDiscounts[0].enabled = true;
    draft.paymentDiscounts[0].type = 'percent';
    draft.paymentDiscounts[0].value = 10;
    draft.paymentDiscounts[0].maxDiscount = 200;
    draft.paymentDiscounts[0].minOrderValue = 1000;

    expect(calculatePaymentDiscount(draft, { paymentMethod: 'COD', subtotalPkr: 5000 }).discountAmount).toBe(0);
    expect(calculatePaymentDiscount(draft, { paymentMethod: 'JazzCash', subtotalPkr: 5000 }).discountAmount).toBe(200);
    expect(calculatePaymentDiscount(draft, { paymentMethod: 'JazzCash', subtotalPkr: 500 }).discountAmount).toBe(0);
  });

  it('rejects invalid shipping policy configuration via Zod schema', () => {
    const parsed = CommercePolicyUpdateSchema.safeParse({
      shippingZones: [],
      defaultShippingFee: -50,
      defaultFreeThreshold: 5000,
      defaultDeliveryEstimate: '2 days',
      paymentDiscounts: [],
      returnPolicy: {
        enabled: true,
        windowDays: 7,
        requiresEvidence: true,
        excludedCategories: [],
        eligibleConditions: ['damaged'],
        summary: 'Short',
      },
      codVerification: { enabled: true, thresholdAmount: 10000, requireManualConfirmation: true },
    });
    expect(parsed.success).toBe(false);
  });
});

describe('Courier booking fail-loud integrity (Tests #21–#22)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    delete process.env.POSTEX_API_TOKEN;
    delete process.env.TRAX_API_KEY;
  });

  it('refuses to generate fake tracking numbers when credentials are missing', async () => {
    const res = await bookCourierParcel('PostEx', {
      orderId: 'abc123',
      customerName: 'Test Buyer',
      customerPhone: '03001234567',
      deliveryAddress: 'Street 1',
      city: 'Lahore',
      totalAmount: 2500,
      itemsCount: 1,
      itemDescription: 'Car Perfume',
    });
    expect(res.success).toBe(false);
    expect(res.trackingNumber).toBe('');
  });

  it('fails cleanly when external courier API errors or omits tracking number', async () => {
    process.env.POSTEX_API_TOKEN = 'test_only_token';
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ statusCode: '500', dist: {} }),
      })
    );
    const res = await bookCourierParcel('PostEx', {
      orderId: 'abc123',
      customerName: 'Test Buyer',
      customerPhone: '03001234567',
      deliveryAddress: 'Street 1',
      city: 'Lahore',
      totalAmount: 2500,
      itemsCount: 1,
      itemDescription: 'Car Perfume',
    });
    expect(res.success).toBe(false);
    expect(res.trackingNumber).toBe('');
  });
});

describe('Product JSON-LD honest review structured data (Test #29)', () => {
  const baseProduct: IProduct = {
    _id: '65f000000000000000000001',
    name: 'LED Headlight Kit',
    slug: 'led-headlight-kit',
    description: 'Bright LED bulbs for cars.',
    price: 4500,
    originalPrice: 5500,
    category: 'lighting',
    image: 'https://res.cloudinary.com/demo/image/upload/led.webp',
    rating: 0,
    reviewsCount: 0,
    isNewArrival: false,
    isFeatured: false,
    isTopSelling: false,
    stock: 5,
    specifications: {},
  };

  it('omits aggregateRating completely when a product has zero real reviews', () => {
    const ld = buildProductJsonLd(baseProduct, 'https://www.pakodrive.pk', 'Pak-o-Drive') as Record<string, unknown>;
    expect(ld.aggregateRating).toBeUndefined();
  });

  it('emits exact aggregateRating matching approved review stats when reviews exist', () => {
    const ld = buildProductJsonLd(
      { ...baseProduct, rating: 4.3, reviewsCount: 3 },
      'https://www.pakodrive.pk',
      'Pak-o-Drive'
    ) as Record<string, unknown>;
    expect(ld.aggregateRating).toEqual({
      '@type': 'AggregateRating',
      ratingValue: 4.3,
      reviewCount: 3,
      bestRating: 5,
      worstRating: 1,
    });
  });
});
