import crypto from 'crypto';
import type { UserRole } from '../../src/types';

// Ephemeral in-memory fallback for token signing if SESSION_SECRET is unset
const SESSION_SIGNING_KEY =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16
    ? process.env.SESSION_SECRET
    : crypto.randomBytes(32).toString('hex');

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

export function generateId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(6).toString('hex')}`;
}

export function generateLicenseCredentials(productCode: string): {
  readableLicenseId: string;
  rawToken: string;
  tokenFingerprint: string;
} {
  const year = new Date().getFullYear();
  const suffix = crypto.randomInt(1000, 9999);
  const block = crypto.randomBytes(2).toString('hex').toUpperCase();
  const readableLicenseId = `VK-${productCode}-${year}-${block}-${suffix}`;
  const rawToken = crypto.randomBytes(24).toString('base64url');
  const tokenFingerprint = crypto
    .createHash('sha256')
    .update(rawToken)
    .digest('hex')
    .slice(0, 16)
    .toUpperCase();
  return { readableLicenseId, rawToken, tokenFingerprint };
}

export function signAuthToken(
  payload: {
    userId: string;
    role: UserRole;
    sessionId: string;
    mfaVerified: boolean;
  },
  ttlMs = 1000 * 60 * 60 * 8,
): string {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const exp = Date.now() + ttlMs;
  const body = Buffer.from(JSON.stringify({ ...payload, exp })).toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SIGNING_KEY)
    .update(`${header}.${body}`)
    .digest('base64url');
  return `${header}.${body}.${sig}`;
}

export function verifyAuthToken(token: string): {
  userId: string;
  role: UserRole;
  sessionId: string;
  mfaVerified: boolean;
  exp: number;
} | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [header, body, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SIGNING_KEY)
    .update(`${header}.${body}`)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (!parsed.exp || parsed.exp < Date.now()) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function signAppEntitlementToken(payload: Record<string, unknown>): string {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'APP_ENTITLEMENT' })).toString('base64url');
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SIGNING_KEY)
    .update(`${header}.${body}`)
    .digest('base64url');
  return `${header}.${body}.${sig}`;
}
