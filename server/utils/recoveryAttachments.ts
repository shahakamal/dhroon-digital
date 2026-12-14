import crypto from 'crypto';
import path from 'path';
import type { RecoveryAttachment } from '../../src/types';

export const RECOVERY_ATTACHMENTS_DIR = path.resolve(process.cwd(), 'data', 'recovery-attachments');
export const MAX_RECOVERY_FILE_BYTES = 10 * 1024 * 1024; // 10 MB per file
export const MAX_RECOVERY_FILES_PER_REQUEST = 5;
const ATTACHMENT_PROOF_TTL_MS = 20 * 60 * 1000;

function getAttachmentSecret(): string {
  const configured = process.env.AUTH_SECRET?.trim() || process.env.SESSION_SECRET?.trim();
  if (configured) return configured;
  const g = globalThis as { __dhroonOtpSecret?: string; __dhroonRecoveryAttSecret?: string };
  if (g.__dhroonOtpSecret) return g.__dhroonOtpSecret;
  if (!g.__dhroonRecoveryAttSecret) {
    g.__dhroonRecoveryAttSecret = crypto.randomBytes(32).toString('hex');
  }
  return g.__dhroonRecoveryAttSecret;
}

export function resolveSafeRecoveryAttachmentPath(storedName: string): string | null {
  if (
    !storedName ||
    storedName.includes('/') ||
    storedName.includes('\\') ||
    storedName.includes('..') ||
    !/^[a-zA-Z0-9._-]+$/.test(storedName)
  ) {
    return null;
  }
  const resolved = path.resolve(RECOVERY_ATTACHMENTS_DIR, storedName);
  if (!resolved.startsWith(RECOVERY_ATTACHMENTS_DIR + path.sep)) {
    return null;
  }
  return resolved;
}

export function detectRecoveryFileType(
  buf: Buffer,
): { ext: '.png' | '.jpg' | '.pdf'; mime: 'image/png' | 'image/jpeg' | 'application/pdf' } | null {
  if (buf.length < 8) return null;

  // PNG magic: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return { ext: '.png', mime: 'image/png' };
  }

  // JPEG magic: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { ext: '.jpg', mime: 'image/jpeg' };
  }

  // PDF magic: %PDF-
  if (buf.subarray(0, 5).toString('ascii') === '%PDF-') {
    return { ext: '.pdf', mime: 'application/pdf' };
  }

  return null;
}

export function sanitizeAttachmentDisplayName(
  rawHeaderName: string | undefined,
  fallbackExt: '.png' | '.jpg' | '.pdf',
): string {
  let decoded = '';
  if (typeof rawHeaderName === 'string' && rawHeaderName.trim()) {
    try {
      decoded = decodeURIComponent(rawHeaderName.trim());
    } catch {
      decoded = rawHeaderName.trim();
    }
  }
  const base = path.basename(decoded).replace(/[\r\n"\\/<>:|?*]/g, '_').trim();
  const clean = base.replace(/\s+/g, ' ').slice(0, 80);
  if (!clean || clean === '.' || clean === '..') {
    return `document${fallbackExt}`;
  }
  const currentExt = path.extname(clean).toLowerCase();
  if (currentExt === fallbackExt || (fallbackExt === '.jpg' && currentExt === '.jpeg')) {
    return clean;
  }
  const stem = clean.replace(/\.[^.]+$/, '').slice(0, 72) || 'document';
  return `${stem}${fallbackExt}`;
}

export function signRecoveryAttachmentProof(
  mobile: string,
  attachment: RecoveryAttachment,
): string {
  const payload = {
    mobile,
    attachment,
    exp: Date.now() + ATTACHMENT_PROOF_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getAttachmentSecret())
    .update(`rec-att:${encoded}`)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyRecoveryAttachmentProof(
  token: unknown,
  expectedMobile: string,
): RecoveryAttachment | null {
  if (typeof token !== 'string') return null;
  const dot = token.indexOf('.');
  if (dot <= 0) return null;
  const encoded = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  if (!encoded || !sig) return null;

  const expectedSig = crypto
    .createHmac('sha256', getAttachmentSecret())
    .update(`rec-att:${encoded}`)
    .digest('base64url');

  const bufSig = Buffer.from(sig, 'utf8');
  const bufExpected = Buffer.from(expectedSig, 'utf8');
  if (bufSig.length !== bufExpected.length || !crypto.timingSafeEqual(bufSig, bufExpected)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as {
      mobile?: string;
      attachment?: RecoveryAttachment;
      exp?: number;
    };
    if (
      !parsed ||
      parsed.mobile !== expectedMobile ||
      typeof parsed.exp !== 'number' ||
      Date.now() > parsed.exp ||
      !parsed.attachment ||
      typeof parsed.attachment.id !== 'string' ||
      typeof parsed.attachment.storedName !== 'string' ||
      typeof parsed.attachment.fileName !== 'string' ||
      typeof parsed.attachment.sizeBytes !== 'number'
    ) {
      return null;
    }
    const allowedMimes = ['image/png', 'image/jpeg', 'application/pdf'];
    if (!allowedMimes.includes(parsed.attachment.mimeType)) {
      return null;
    }
    if (!resolveSafeRecoveryAttachmentPath(parsed.attachment.storedName)) {
      return null;
    }
    return parsed.attachment;
  } catch {
    return null;
  }
}
