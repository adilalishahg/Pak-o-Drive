import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockCookies = new Map<string, string>();

vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (name: string) => (mockCookies.has(name) ? { value: mockCookies.get(name)! } : undefined),
  }),
}));

vi.mock('@/lib/mongodb', () => ({
  default: async () => null,
}));

vi.mock('@/lib/adminAuth', async () => {
  const actual = await vi.importActual<typeof import('@/lib/adminAuth')>('@/lib/adminAuth');
  return {
    ...actual,
    isAdminAuthenticated: vi.fn(async () => mockCookies.get('__test_admin') === '1'),
  };
});

import { PUT as updateOrder } from '@/app/api/orders/[id]/route';
import { PUT as updateProduct } from '@/app/api/products/[id]/route';
import { POST as bookCourier } from '@/app/api/orders/[id]/courier/route';
import { GET as linkedinCallback } from '@/app/api/auth/linkedin/callback/route';
import { POST as uploadFile } from '@/app/api/upload/route';
import { PUT as updatePolicy, POST as activatePolicy } from '@/app/api/admin/commerce-policy/route';
import { PUT as updateBlog } from '@/app/api/admin/blogs/[id]/route';
import { PUT as updateOffer } from '@/app/api/admin/campaign-offers/[id]/route';
import { PUT as updateContact } from '@/app/api/contacts/[id]/route';
import { PUT as updatePromotion } from '@/app/api/promotions/[id]/route';
import { PUT as updateWaRule } from '@/app/api/whatsapp-bot/rules/[id]/route';
import { verifyCronRequest } from '@/lib/cronAuth';
import { auditServerEnv } from '@/config/env';

describe('API Security Regression Tests (#18, #34–#37 + Phase 2)', () => {
  beforeEach(() => {
    mockCookies.clear();
  });

  it('rejects unauthenticated admin mutations with HTTP 401 (#18, #34)', async () => {
    const idParams = { params: Promise.resolve({ id: '65f000000000000000000001' }) };
    const req = () => new Request('http://localhost/api/test', { method: 'PUT', body: JSON.stringify({}) });

    expect((await updateOrder(req(), idParams)).status).toBe(401);
    expect((await updateProduct(req(), idParams)).status).toBe(401);
    expect((await bookCourier(req() as never, idParams)).status).toBe(401);
    expect((await updatePolicy(req())).status).toBe(401);
    expect((await activatePolicy(req())).status).toBe(401);
    expect((await updateBlog(req(), idParams)).status).toBe(401);
    expect((await updateOffer(req(), idParams)).status).toBe(401);
    expect((await updateContact(req(), idParams)).status).toBe(401);
    expect((await updatePromotion(req(), idParams)).status).toBe(401);
    expect((await updateWaRule(req() as never, idParams)).status).toBe(401);
    expect((await linkedinCallback(new Request('http://localhost/api/auth/linkedin/callback'))).status).toBe(401);
  });

  it('rejects invalid ObjectIds with HTTP 400 on ALL authenticated [id] endpoints', async () => {
    mockCookies.set('__test_admin', '1');
    const badParams = { params: Promise.resolve({ id: 'not-an-object-id' }) };
    const req = () => new Request('http://localhost/api/test', { method: 'PUT', body: JSON.stringify({}) });

    expect((await updateOrder(req(), badParams)).status).toBe(400);
    expect((await updateProduct(req(), badParams)).status).toBe(400);
    expect((await updateBlog(req(), badParams)).status).toBe(400);
    expect((await updateOffer(req(), badParams)).status).toBe(400);
    expect((await updateContact(req(), badParams)).status).toBe(400);
    expect((await updatePromotion(req(), badParams)).status).toBe(400);
    expect((await updateWaRule(req() as never, badParams)).status).toBe(400);
  });

  it('rejects mass-assignment-only payloads containing disallowed fields like rating/reviewsCount (#35)', async () => {
    mockCookies.set('__test_admin', '1');
    const req = new Request('http://localhost/api/products/65f000000000000000000001', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        rating: 5,
        reviewsCount: 9999,
        _id: '000000000000000000000000',
        __proto__: { polluted: true },
      }),
    });
    const res = await updateProduct(req, { params: Promise.resolve({ id: '65f000000000000000000001' }) });
    expect(res.status).toBe(400);
  });

  it('rejects invalid or missing OAuth state in LinkedIn callback (#36)', async () => {
    mockCookies.set('__test_admin', '1');
    mockCookies.set('pakodrive_linkedin_oauth_state', 'expected_state_value');

    const res = await linkedinCallback(
      new Request('http://localhost/api/auth/linkedin/callback?code=abc&state=wrong_state')
    );
    expect(res.status).toBe(403);
  });

  it('rejects SVG and spoofed file uploads (#37)', async () => {
    mockCookies.set('__test_admin', '1');

    const svgForm = new FormData();
    svgForm.append('file', new File(['<svg onload=alert(1)></svg>'], 'xss.svg', { type: 'image/svg+xml' }));
    const svgRes = await uploadFile(new Request('http://localhost/api/upload', { method: 'POST', body: svgForm }));
    expect(svgRes.status).toBe(400);

    const fakePngForm = new FormData();
    fakePngForm.append('file', new File(['not a real png at all'], 'shell.png', { type: 'image/png' }));
    const fakeRes = await uploadFile(new Request('http://localhost/api/upload', { method: 'POST', body: fakePngForm }));
    expect(fakeRes.status).toBe(400);
  });

  it('rejects cron query-string secrets and hardcoded backdoor, accepts Bearer header only', () => {
    const prevDisable = process.env.DISABLE_CRON_JOBS;
    const prevSecret = process.env.CRON_SECRET;
    process.env.DISABLE_CRON_JOBS = 'false';
    process.env.CRON_SECRET = 'super_secret_cron_test_token_123456';

    try {
      // Query param secret MUST be rejected
      expect(
        verifyCronRequest(new Request('http://localhost/api/cron/auto-blog?secret=super_secret_cron_test_token_123456'))?.status
      ).toBe(401);

      // Hardcoded old backdoor MUST be rejected
      expect(
        verifyCronRequest(
          new Request('http://localhost/api/cron/auto-instagram-reel', {
            headers: { Authorization: 'Bearer pakodrive_secret_2026' },
          })
        )?.status
      ).toBe(401);

      // Valid Bearer header passes
      expect(
        verifyCronRequest(
          new Request('http://localhost/api/cron/auto-blog', {
            headers: { Authorization: 'Bearer super_secret_cron_test_token_123456' },
          })
        )
      ).toBeNull();

      // Kill switch overrides valid Bearer token
      process.env.DISABLE_CRON_JOBS = 'true';
      expect(
        verifyCronRequest(
          new Request('http://localhost/api/cron/auto-blog', {
            headers: { Authorization: 'Bearer super_secret_cron_test_token_123456' },
          })
        )?.status
      ).toBe(503);
    } finally {
      process.env.DISABLE_CRON_JOBS = prevDisable;
      process.env.CRON_SECRET = prevSecret;
    }
  });

  it('audits server env vars safely without leaking secret values', () => {
    const result = auditServerEnv({
      NODE_ENV: 'test',
      MONGODB_URI: 'mongodb://example',
      ADMIN_PASSWORD: 'short',
    } as NodeJS.ProcessEnv);
    expect(result.missingRequired).toContain('ADMIN_USERNAME');
    expect(result.missingRequired).toContain('ADMIN_SESSION_SECRET');
    expect(result.missingRequired).toContain('CRON_SECRET');
    expect(result.weakSecrets).toContain('ADMIN_PASSWORD');
    expect(JSON.stringify(result)).not.toContain('short');
  });
});
