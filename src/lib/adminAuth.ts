import { createHmac, timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';
import dbConnect from '@/lib/mongodb';
import AdminUser from '@/models/AdminUser';
import { verifyPasswordHash } from '@/lib/passwordHash';

export const ADMIN_SESSION_COOKIE = 'pakodrive_admin_session';
const SESSION_TTL_MS = 24 * 60 * 60 * 1000; // New sessions last 24 hours

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  return bufA.length === bufB.length && timingSafeEqual(bufA, bufB);
}

function getSessionSecret(): string | null {
  const s = process.env.ADMIN_SESSION_SECRET?.trim();
  return s && s.length >= 16 ? s : null;
}

export function hasAdminSessionSecret(): boolean {
  return getSessionSecret() !== null;
}

export async function verifyAdminCredentials(
  username: string,
  password: string
): Promise<{ ok: boolean; username?: string; role?: string }> {
  const normalizedUsername = username.trim().toLowerCase();
  if (!normalizedUsername || normalizedUsername.length > 128 || !password || password.length > 1024) return { ok: false };

  await dbConnect();
  const admin = await AdminUser.findOne({
    username: normalizedUsername,
    isActive: true,
  })
    .select('+passwordHash username role isActive')
    .exec();

  if (!admin || !verifyPasswordHash(password, admin.passwordHash)) {
    return { ok: false };
  }

  // Record last login timestamp (non-blocking if update fails)
  AdminUser.updateOne({ _id: admin._id }, { $set: { lastLoginAt: new Date() } }).catch(() => {});

  return { ok: true, username: admin.username, role: admin.role };
}

export function createAdminSessionToken(username: string): string {
  const secret = getSessionSecret();
  if (!secret) {
    throw new Error('ADMIN_SESSION_SECRET (min 16 chars) is not configured.');
  }
  const exp = Date.now() + SESSION_TTL_MS;
  const payload = Buffer.from(JSON.stringify({ sub: username, exp })).toString('base64url');
  const sig = createHmac('sha256', secret).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function adminSessionSubject(token: string | undefined | null): string | null {
  if (!token || token.length > 4096) return null;
  const secret = getSessionSecret();
  if (!secret) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expectedSig = createHmac('sha256', secret).update(payload).digest('base64url');
  if (!safeEqual(sig, expectedSig)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    return typeof parsed?.exp === 'number' && parsed.exp > Date.now() && typeof parsed?.sub === 'string' && parsed.sub.length > 0 ? parsed.sub : null;
  } catch {
    return null;
  }
}

export function verifyAdminSessionToken(token:string | undefined | null): boolean { return adminSessionSubject(token) !== null; }

export async function isAdminAuthenticated(): Promise<boolean> {
  const store = await cookies();
  const username=adminSessionSubject(store.get(ADMIN_SESSION_COOKIE)?.value);
  if (!username) return false;
  try { await dbConnect();return Boolean(await AdminUser.exists({username,isActive:true})); }
  catch {return false;}
}

export function adminSessionCookieOptions(maxAgeSeconds = SESSION_TTL_MS / 1000) {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: maxAgeSeconds,
  };
}
