import crypto from 'crypto';
import net from 'net';
import type { SmsDeliveryLog } from '../../src/types';
import { generateId, getState, saveState } from '../store';

export type OtpPurpose = 'REGISTER' | 'SIGN_IN' | 'PORTAL_VERIFY' | 'PASSWORD_RESET' | 'ACCOUNT_RECOVERY';

export function recordSmsDelivery(entry: {
  recipient: string;
  purpose: SmsDeliveryLog['purpose'];
  deliveryMode: SmsDeliveryLog['deliveryMode'];
  status: SmsDeliveryLog['status'];
  messageId?: string;
  summary: string;
}): SmsDeliveryLog {
  const state = getState();
  if (!Array.isArray(state.smsDeliveryLogs)) {
    state.smsDeliveryLogs = [];
  }
  const normalized = normalizeMobileNumber(entry.recipient) || entry.recipient;
  const record: SmsDeliveryLog = {
    id: generateId('sms'),
    maskedRecipient: maskMobileNumber(normalized),
    purpose: entry.purpose,
    deliveryMode: entry.deliveryMode,
    status: entry.status,
    messageId: entry.messageId,
    summary: entry.summary.slice(0, 240),
    createdAt: new Date().toISOString(),
  };
  state.smsDeliveryLogs.unshift(record);
  if (state.smsDeliveryLogs.length > 200) {
    state.smsDeliveryLogs.length = 200;
  }
  saveState(state);
  return record;
}

interface OtpChallenge {
  mobile: string;
  purpose: OtpPurpose;
  salt: string;
  codeHash: string;
  expiresAt: number;
  cooldownUntil: number;
  attempts: number;
}

const OTP_TTL_MS = 5 * 60 * 1000;
const RESEND_COOLDOWN_MS = 30 * 1000;
const MAX_OTP_ATTEMPTS = 5;
const PROOF_TTL_MS = 15 * 60 * 1000;

const challenges = new Map<string, OtpChallenge>();

function getOtpSecret(): string {
  const configured = process.env.AUTH_SECRET?.trim() || process.env.SESSION_SECRET?.trim();
  if (configured) return configured;
  if (!(globalThis as { __dhroonOtpSecret?: string }).__dhroonOtpSecret) {
    (globalThis as { __dhroonOtpSecret?: string }).__dhroonOtpSecret = crypto.randomBytes(32).toString('hex');
  }
  return (globalThis as { __dhroonOtpSecret?: string }).__dhroonOtpSecret!;
}

function hashOtpCode(mobile: string, purpose: OtpPurpose, salt: string, code: string): string {
  return crypto
    .createHmac('sha256', getOtpSecret())
    .update(`${purpose}:${mobile}:${salt}:${code}`)
    .digest('hex');
}

function constantTimeHexEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  const bufA = Buffer.from(a, 'hex');
  const bufB = Buffer.from(b, 'hex');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Normalizes international phone numbers to canonical ITU-T E.164 format (+[country][number]).
 * Also normalizes common Bangladesh local formats (01XXXXXXXXX, 8801XXXXXXXXX, +88001XXXXXXXXX) to +8801XXXXXXXXX.
 * Accepts + or 00 international prefixes and strips spaces/hyphens/parentheses.
 * Returns null if not a valid 7-15 digit international phone number.
 */
export function normalizeMobileNumber(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  let cleaned = raw.trim().replace(/[\s\-().]/g, '');
  if (!cleaned) return null;
  if (cleaned.startsWith('00')) {
    cleaned = `+${cleaned.slice(2)}`;
  } else if (/^01[3-9][0-9]{8}$/.test(cleaned)) {
    cleaned = `+880${cleaned.slice(1)}`;
  } else if (/^8801[3-9][0-9]{8}$/.test(cleaned)) {
    cleaned = `+${cleaned}`;
  }
  if (/^\+8800(1[3-9][0-9]{8})$/.test(cleaned)) {
    cleaned = `+880${cleaned.slice(5)}`;
  }
  if (!/^\+[1-9][0-9]{6,14}$/.test(cleaned)) {
    return null;
  }
  return cleaned;
}

export function mobilesMatch(a: string, b: string): boolean {
  const normA = normalizeMobileNumber(a);
  const normB = normalizeMobileNumber(b);
  if (normA && normB) return normA === normB;
  const digitsA = a.replace(/\D/g, '');
  const digitsB = b.replace(/\D/g, '');
  if (digitsA.length >= 7 && digitsB.length >= 7) {
    return digitsA === digitsB;
  }
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

export function maskMobileNumber(mobile: string): string {
  if (mobile.length <= 6) return '***';
  return `${mobile.slice(0, 4)}****${mobile.slice(-3)}`;
}

function isPrivateOrLoopbackHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (lower === 'localhost' || lower.endsWith('.local') || lower.endsWith('.internal')) {
    return true;
  }
  const ipVer = net.isIP(lower);
  if (ipVer === 4) {
    const parts = lower.split('.').map(Number);
    if (parts[0] === 127 || parts[0] === 10 || parts[0] === 0) return true;
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
    if (parts[0] === 192 && parts[1] === 168) return true;
    if (parts[0] === 169 && parts[1] === 254) return true;
    return false;
  }
  if (ipVer === 6) {
    return lower === '::1' || lower.startsWith('fe80:') || lower.startsWith('fc') || lower.startsWith('fd');
  }
  return false;
}

function resolveGatewayEndpoint(): { url: URL; isSimSmsGateway: boolean; apiKey: string } | null {
  const apiKey =
    process.env.SMS_GATEWAY_API_KEY?.trim() || process.env.SMS_API_KEY?.trim() || '';
  const rawUrl =
    process.env.SMS_GATEWAY_URL?.trim() ||
    (apiKey.startsWith('sms_live_') ? 'https://smsgateway.dhroon.xyz' : '');
  if (!rawUrl) return null;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return null;
    if (isPrivateOrLoopbackHost(parsed.hostname)) return null;

    const normalizedPath = parsed.pathname.replace(/\/+$/, '');
    const isSimDomain = parsed.hostname.toLowerCase() === 'smsgateway.dhroon.xyz';
    if (normalizedPath === '' && isSimDomain) {
      parsed.pathname = '/api/v1/messages/send';
    } else if (normalizedPath === '' && apiKey.startsWith('sms_live_')) {
      parsed.pathname = '/api/v1/messages/send';
    }

    const isSimSmsGateway =
      isSimDomain || parsed.pathname.replace(/\/+$/, '').endsWith('/api/v1/messages/send');

    if (isSimSmsGateway && !apiKey) {
      return null;
    }

    return { url: parsed, isSimSmsGateway, apiKey };
  } catch {
    return null;
  }
}

export function isSmsGatewayConfigured(): boolean {
  return resolveGatewayEndpoint() !== null;
}

export async function sendTransactionalSms(params: {
  recipient: string;
  message: string;
  priority?: 1 | 2;
}): Promise<{ queued: boolean; messageId?: string }> {
  const endpoint = resolveGatewayEndpoint();
  if (!endpoint) {
    return { queued: false };
  }

  const normalizedRecipient = normalizeMobileNumber(params.recipient);
  if (!normalizedRecipient) {
    throw new Error('Invalid recipient phone number (E.164 format required).');
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (endpoint.apiKey) {
    headers['X-API-Key'] = endpoint.apiKey;
    if (!endpoint.isSimSmsGateway) {
      headers.Authorization = `Bearer ${endpoint.apiKey}`;
    }
  }

  let bodyPayload: Record<string, unknown>;
  if (endpoint.isSimSmsGateway) {
    const rawSlot = process.env.SMS_GATEWAY_SIM_SLOT?.trim();
    const simSlot = rawSlot === '0' ? 0 : rawSlot === '1' ? 1 : null;
    const gatewayCode = process.env.SMS_GATEWAY_CODE?.trim() || '';
    const rawWebhook = process.env.SMS_GATEWAY_WEBHOOK_URL?.trim();
    let webhookUrl: string | undefined;
    if (rawWebhook) {
      try {
        const wh = new URL(rawWebhook);
        if (wh.protocol === 'https:' && !isPrivateOrLoopbackHost(wh.hostname)) {
          webhookUrl = wh.toString();
        }
      } catch {
        // Ignore invalid optional webhookUrl
      }
    }

    bodyPayload = {
      recipient: normalizedRecipient,
      message: params.message.slice(0, 2000),
      priority: params.priority ?? 1,
      simSlot,
      gatewayCode,
      ...(webhookUrl ? { webhookUrl } : {}),
    };
  } else {
    const senderId = process.env.SMS_SENDER_ID?.trim() || 'Dhroon';
    bodyPayload = {
      to: normalizedRecipient,
      senderId,
      message: params.message.slice(0, 2000),
    };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const resp = await fetch(endpoint.url.toString(), {
      method: 'POST',
      headers,
      body: JSON.stringify(bodyPayload),
      signal: controller.signal,
    });
    const data = (await resp.json().catch(() => ({}))) as { messageId?: string; error?: string; message?: string };
    if (!resp.ok) {
      throw new Error(data.error || data.message || `SMS provider returned HTTP ${resp.status}.`);
    }
    return { queued: true, messageId: data.messageId };
  } finally {
    clearTimeout(timeout);
  }
}

async function dispatchSmsViaGateway(mobile: string, code: string, purpose: OtpPurpose): Promise<string | undefined> {
  const senderId = process.env.SMS_SENDER_ID?.trim() || 'Dhroon Digital';
  const label =
    purpose === 'PASSWORD_RESET'
      ? 'password reset code'
      : purpose === 'ACCOUNT_RECOVERY'
      ? 'account recovery verification code'
      : 'verification code';
  const message = `Your ${senderId} ${label} is ${code}. Valid for 5 minutes.`;
  const result = await sendTransactionalSms({
    recipient: mobile,
    message,
    priority: 1,
  });
  if (!result.queued) {
    throw new Error('SMS gateway is not configured.');
  }
  return result.messageId;
}

function purgeExpiredChallenges(): void {
  const now = Date.now();
  for (const [key, ch] of challenges.entries()) {
    if (ch.expiresAt < now) {
      challenges.delete(key);
    }
  }
}

export async function issueMobileOtp(
  mobile: string,
  purpose: OtpPurpose,
): Promise<{
  maskedMobile: string;
  expiresInSeconds: number;
  resendCooldownSeconds: number;
  deliveryMode: 'SMS_GATEWAY' | 'SANDBOX_PREVIEW';
  previewCode?: string;
}> {
  purgeExpiredChallenges();
  const key = `${purpose}:${mobile}`;
  const existing = challenges.get(key);
  const now = Date.now();
  if (existing && existing.cooldownUntil > now) {
    const waitSec = Math.max(1, Math.ceil((existing.cooldownUntil - now) / 1000));
    throw new Error(`Please wait ${waitSec} seconds before requesting another verification code.`);
  }

  const code = String(crypto.randomInt(100000, 1000000));
  const salt = crypto.randomBytes(16).toString('hex');
  const codeHash = hashOtpCode(mobile, purpose, salt, code);

  challenges.set(key, {
    mobile,
    purpose,
    salt,
    codeHash,
    expiresAt: now + OTP_TTL_MS,
    cooldownUntil: now + RESEND_COOLDOWN_MS,
    attempts: 0,
  });

  if (isSmsGatewayConfigured()) {
    try {
      const messageId = await dispatchSmsViaGateway(mobile, code, purpose);
      recordSmsDelivery({
        recipient: mobile,
        purpose,
        deliveryMode: 'SMS_GATEWAY',
        status: 'SENT',
        messageId,
        summary: `Dispatched 6-digit ${purpose} verification SMS via configured gateway.`,
      });
      return {
        maskedMobile: maskMobileNumber(mobile),
        expiresInSeconds: OTP_TTL_MS / 1000,
        resendCooldownSeconds: RESEND_COOLDOWN_MS / 1000,
        deliveryMode: 'SMS_GATEWAY',
      };
    } catch (err) {
      challenges.delete(key);
      const errMsg = err instanceof Error ? err.message : 'SMS dispatch failed.';
      recordSmsDelivery({
        recipient: mobile,
        purpose,
        deliveryMode: 'SMS_GATEWAY',
        status: 'FAILED',
        summary: `Failed ${purpose} SMS dispatch: ${errMsg}`,
      });
      throw new Error(err instanceof Error ? `Could not send SMS: ${err.message}` : 'SMS dispatch failed.');
    }
  }

  recordSmsDelivery({
    recipient: mobile,
    purpose,
    deliveryMode: 'SANDBOX_PREVIEW',
    status: 'SENT',
    summary: `Issued ${purpose} OTP challenge in local sandbox preview mode (gateway not configured).`,
  });

  return {
    maskedMobile: maskMobileNumber(mobile),
    expiresInSeconds: OTP_TTL_MS / 1000,
    resendCooldownSeconds: RESEND_COOLDOWN_MS / 1000,
    deliveryMode: 'SANDBOX_PREVIEW',
    previewCode: code,
  };
}

export function verifyMobileOtpCode(mobile: string, purpose: OtpPurpose, rawCode: unknown): { ok: true } | { ok: false; error: string } {
  purgeExpiredChallenges();
  const code = typeof rawCode === 'string' ? rawCode.trim() : '';
  if (!/^\d{6}$/.test(code)) {
    return { ok: false, error: 'Enter the 6-digit verification code.' };
  }
  const key = `${purpose}:${mobile}`;
  const challenge = challenges.get(key);
  if (!challenge) {
    return { ok: false, error: 'Verification code expired or not requested. Please request a new code.' };
  }
  if (Date.now() > challenge.expiresAt) {
    challenges.delete(key);
    return { ok: false, error: 'Verification code has expired. Request a new code.' };
  }

  const expectedHash = hashOtpCode(mobile, purpose, challenge.salt, code);
  if (!constantTimeHexEqual(expectedHash, challenge.codeHash)) {
    challenge.attempts += 1;
    if (challenge.attempts >= MAX_OTP_ATTEMPTS) {
      challenges.delete(key);
      return { ok: false, error: 'Too many incorrect attempts. Request a new verification code.' };
    }
    return { ok: false, error: 'Incorrect verification code. Check your code and try again.' };
  }

  challenges.delete(key);
  return { ok: true };
}

export function signMobileVerificationProof(mobile: string, purpose: 'REGISTER' | 'ACCOUNT_RECOVERY'): string {
  const payload = {
    mobile,
    purpose,
    exp: Date.now() + PROOF_TTL_MS,
    jti: crypto.randomBytes(12).toString('hex'),
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', getOtpSecret()).update(`otp-proof:${encoded}`).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyMobileVerificationProof(
  token: unknown,
  expectedMobile: string,
  expectedPurpose: 'REGISTER' | 'ACCOUNT_RECOVERY',
): boolean {
  if (typeof token !== 'string') return false;
  const dot = token.indexOf('.');
  if (dot <= 0) return false;
  const encoded = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  if (!encoded || !sig) return false;

  const expectedSig = crypto
    .createHmac('sha256', getOtpSecret())
    .update(`otp-proof:${encoded}`)
    .digest('base64url');

  const bufSig = Buffer.from(sig, 'utf8');
  const bufExpected = Buffer.from(expectedSig, 'utf8');
  if (bufSig.length !== bufExpected.length || !crypto.timingSafeEqual(bufSig, bufExpected)) {
    return false;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as {
      mobile?: string;
      purpose?: string;
      exp?: number;
    };
    if (!parsed || parsed.purpose !== expectedPurpose || typeof parsed.exp !== 'number') {
      return false;
    }
    if (Date.now() > parsed.exp) return false;
    return parsed.mobile === expectedMobile;
  } catch {
    return false;
  }
}
