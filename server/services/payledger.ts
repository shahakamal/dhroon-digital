import crypto from 'crypto';
import net from 'net';
import type { PayledgerProviderCode, PayledgerPublicStatus } from '../../src/types';

export const PAYLEDGER_PROVIDERS: PayledgerProviderCode[] = ['BKASH', 'NAGAD', 'ROCKET', 'UPAY', 'BANK'];
export const PAYLEDGER_WEBHOOK_PATH = '/api/v1/webhooks/payledger';
export const PAYLEDGER_LEGACY_WEBHOOK_PATH = '/api/v1/integrations/payledger/webhook';

function isPrivateOrRestrictedIpv4(ip: string): boolean {
  const parts = ip.split('.').map((p) => Number(p));
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a >= 224) return true;
  return false;
}

function isPrivateOrRestrictedHost(hostname: string): boolean {
  const host = hostname.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) return true;
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    return true;
  }
  const ipVersion = net.isIP(host);
  if (ipVersion === 4) {
    return isPrivateOrRestrictedIpv4(host);
  }
  if (ipVersion === 6) {
    if (host === '::' || host === '::1') return true;
    if (host.startsWith('fc') || host.startsWith('fd') || host.startsWith('fe80:')) return true;
    if (host.startsWith('::ffff:')) {
      const mapped = host.slice('::ffff:'.length);
      if (net.isIP(mapped) === 4) {
        return isPrivateOrRestrictedIpv4(mapped);
      }
    }
  }
  return false;
}

export function validateSafeHttpUrl(
  rawUrl: unknown,
  options?: { allowHttp?: boolean },
): string | null {
  if (typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 2048) return null;
  try {
    const parsed = new URL(trimmed);
    const allowedProtocols = options?.allowHttp ? ['https:', 'http:'] : ['https:'];
    if (!allowedProtocols.includes(parsed.protocol)) return null;
    if (parsed.username || parsed.password) return null;
    if (isPrivateOrRestrictedHost(parsed.hostname)) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export function getPayledgerConfig() {
  const rawBaseUrl = (process.env.PAYLEDGER_BASE_URL || 'https://payment.dhroon.xyz').trim().replace(/\/+$/, '');
  const safeBaseUrl = validateSafeHttpUrl(rawBaseUrl, { allowHttp: false }) ?? 'https://payment.dhroon.xyz';
  const apiKey = (process.env.PAYLEDGER_API_KEY || '').trim();
  const webhookSecret = (process.env.PAYLEDGER_WEBHOOK_SECRET || '').trim();
  return {
    baseUrl: safeBaseUrl.replace(/\/+$/, ''),
    apiKey,
    webhookSecret,
    enabled: Boolean(apiKey),
    webhookConfigured: Boolean(webhookSecret),
  };
}

export function getPayledgerPublicStatus(): PayledgerPublicStatus {
  const cfg = getPayledgerConfig();
  return {
    enabled: cfg.enabled,
    webhookConfigured: cfg.webhookConfigured,
    baseUrl: cfg.baseUrl,
    providers: [...PAYLEDGER_PROVIDERS],
    webhookPath: PAYLEDGER_WEBHOOK_PATH,
  };
}

export function resolvePayledgerChannel(providerCode: PayledgerProviderCode): string {
  return providerCode === 'BANK' ? 'BANK_TRANSFER' : 'MFS_TRANSFER';
}

export function isValidPayledgerProvider(value: unknown): value is PayledgerProviderCode {
  return typeof value === 'string' && PAYLEDGER_PROVIDERS.includes(value as PayledgerProviderCode);
}

export function verifyDhroonSignature(
  rawBody: string,
  signatureHeader: string,
  timestampHeader: string,
  webhookSecret: string,
  legacyHeader = '',
): boolean {
  let cleanSig = signatureHeader.trim().toLowerCase();
  let timestampStr = timestampHeader.trim();

  if ((!cleanSig || !timestampStr) && legacyHeader.includes('t=') && legacyHeader.includes('v1=')) {
    const parts = Object.fromEntries(
      legacyHeader.split(',').map((segment) => {
        const idx = segment.indexOf('=');
        return idx >= 0
          ? [segment.slice(0, idx).trim(), segment.slice(idx + 1).trim()]
          : [segment.trim(), ''];
      }),
    );
    timestampStr = parts.t || '';
    cleanSig = (parts.v1 || '').toLowerCase();
  }

  const timestamp = Number(timestampStr);
  if (!Number.isFinite(timestamp) || !cleanSig || !webhookSecret) return false;

  const timestampSec = timestamp > 1e12 ? Math.floor(timestamp / 1000) : timestamp;
  const nowSec = Math.floor(Date.now() / 1000);
  if (Math.abs(nowSec - timestampSec) > 300) return false;

  if (!/^[0-9a-f]+$/.test(cleanSig) || cleanSig.length % 2 !== 0) return false;

  const signedPayload = `${timestampStr}.${rawBody}`;
  const expected = crypto
    .createHmac('sha256', webhookSecret)
    .update(signedPayload, 'utf8')
    .digest('hex');

  const actualBuf = Buffer.from(cleanSig, 'hex');
  const expectedBuf = Buffer.from(expected, 'hex');
  return actualBuf.length === expectedBuf.length && crypto.timingSafeEqual(actualBuf, expectedBuf);
}

export interface CreatePayledgerInvoiceResult {
  invoiceId: string;
  invoiceRef: string;
  amountBdt: number;
  receivingNumber: string | null;
  accountHolder: string | null;
  accountType: string | null;
  expiresAt: string | null;
  checkoutUrl?: string;
  status: string;
  paymentChannel: string;
}

export async function createPayledgerInvoice(params: {
  businessRef: string;
  customerRef?: string;
  expectedAmountMinor: number;
  currency: 'BDT';
  providerCode: PayledgerProviderCode;
  idempotencyKey: string;
}): Promise<CreatePayledgerInvoiceResult> {
  const cfg = getPayledgerConfig();
  if (!cfg.apiKey) {
    throw new Error('PayLedger API key is not configured on this server.');
  }

  const endpoint = validateSafeHttpUrl(`${cfg.baseUrl}/api/v1/integrations/ext/invoices`, { allowHttp: false });
  if (!endpoint) {
    throw new Error('Configured PayLedger URL is invalid or unsafe.');
  }

  const paymentChannel = resolvePayledgerChannel(params.providerCode);
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Api-Key': cfg.apiKey,
      'Idempotency-Key': params.idempotencyKey,
    },
    body: JSON.stringify({
      businessRef: params.businessRef,
      customerRef: params.customerRef,
      expectedAmountMinor: params.expectedAmountMinor,
      currency: params.currency,
      providerCode: params.providerCode,
      paymentChannel,
      idempotencyKey: params.idempotencyKey,
      expiresInSeconds: 1800,
    }),
    signal: AbortSignal.timeout(15_000),
  });

  const text = await response.text();
  let parsed: Record<string, unknown> = {};
  try {
    parsed = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    parsed = {};
  }

  if (!response.ok) {
    const errMessage =
      (typeof parsed.message === 'string' && parsed.message) ||
      (typeof parsed.error === 'string' && parsed.error) ||
      `PayLedger returned HTTP ${response.status}.`;
    throw new Error(errMessage);
  }

  const invoiceObj =
    parsed.invoice && typeof parsed.invoice === 'object' && !Array.isArray(parsed.invoice)
      ? (parsed.invoice as Record<string, unknown>)
      : {};
  const nested =
    parsed.data && typeof parsed.data === 'object' && !Array.isArray(parsed.data)
      ? (parsed.data as Record<string, unknown>)
      : {};

  const invoiceIdRaw =
    invoiceObj.id ?? parsed.invoiceId ?? parsed.id ?? nested.invoiceId ?? nested.id;
  const invoiceRefRaw =
    invoiceObj.invoice_ref ??
    invoiceObj.invoiceRef ??
    parsed.invoiceRef ??
    parsed.invoice_ref ??
    parsed.ref ??
    nested.invoiceRef ??
    nested.ref;
  const checkoutUrlRaw =
    parsed.checkoutUrl ??
    parsed.paymentUrl ??
    parsed.hostedUrl ??
    parsed.url ??
    invoiceObj.checkout_url ??
    invoiceObj.checkoutUrl ??
    nested.checkoutUrl ??
    nested.paymentUrl ??
    nested.hostedUrl ??
    nested.url;
  const statusRaw = invoiceObj.status ?? parsed.status ?? nested.status;
  const expiresAtRaw = invoiceObj.expires_at ?? invoiceObj.expiresAt ?? parsed.expiresAt ?? nested.expiresAt;
  const minorRaw =
    invoiceObj.expected_amount_minor ??
    invoiceObj.expectedAmountMinor ??
    parsed.expectedAmountMinor ??
    nested.expectedAmountMinor;

  let instructions: Record<string, unknown> = {};
  const rawInstr = invoiceObj.payment_instructions_json ?? parsed.payment_instructions_json ?? nested.payment_instructions_json;
  if (typeof rawInstr === 'string' && rawInstr.trim()) {
    try {
      const dec = JSON.parse(rawInstr);
      if (dec && typeof dec === 'object' && !Array.isArray(dec)) {
        instructions = dec as Record<string, unknown>;
      }
    } catch {
      instructions = {};
    }
  } else if (rawInstr && typeof rawInstr === 'object' && !Array.isArray(rawInstr)) {
    instructions = rawInstr as Record<string, unknown>;
  }

  const invoiceId =
    typeof invoiceIdRaw === 'string' && invoiceIdRaw.trim()
      ? invoiceIdRaw.trim()
      : params.businessRef;
  const invoiceRef =
    typeof invoiceRefRaw === 'string' && invoiceRefRaw.trim()
      ? invoiceRefRaw.trim()
      : invoiceId;
  const checkoutUrl = validateSafeHttpUrl(checkoutUrlRaw, { allowHttp: false }) ?? undefined;
  const status =
    typeof statusRaw === 'string' && statusRaw.trim() ? statusRaw.trim() : 'PENDING';
  const amountBdt =
    typeof minorRaw === 'number' && Number.isFinite(minorRaw)
      ? Number((minorRaw / 100).toFixed(2))
      : Number((params.expectedAmountMinor / 100).toFixed(2));

  return {
    invoiceId,
    invoiceRef,
    amountBdt,
    receivingNumber:
      typeof instructions.receivingAccountNumber === 'string' && instructions.receivingAccountNumber.trim()
        ? instructions.receivingAccountNumber.trim()
        : null,
    accountHolder:
      typeof instructions.receivingAccountHolder === 'string' && instructions.receivingAccountHolder.trim()
        ? instructions.receivingAccountHolder.trim()
        : null,
    accountType:
      typeof instructions.receivingAccountType === 'string' && instructions.receivingAccountType.trim()
        ? instructions.receivingAccountType.trim()
        : null,
    expiresAt: typeof expiresAtRaw === 'string' && expiresAtRaw.trim() ? expiresAtRaw.trim() : null,
    checkoutUrl,
    status,
    paymentChannel,
  };
}

export async function submitPayledgerAttempt(params: {
  invoiceRef: string;
  providerCode: string;
  senderNumber: string;
  submittedTxId?: string | null;
}) {
  const cfg = getPayledgerConfig();
  if (!cfg.apiKey) {
    throw new Error('PayLedger API key is not configured on this server.');
  }
  const endpoint = validateSafeHttpUrl(
    `${cfg.baseUrl}/api/v1/integrations/ext/invoices/${encodeURIComponent(params.invoiceRef)}/attempts`,
    { allowHttp: false },
  );
  if (!endpoint) {
    throw new Error('Configured PayLedger URL is invalid or unsafe.');
  }

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Api-Key': cfg.apiKey,
    },
    body: JSON.stringify({
      providerCode: params.providerCode.toUpperCase(),
      senderNumber: params.senderNumber.trim(),
      submittedTxId: params.submittedTxId?.trim() || null,
    }),
    signal: AbortSignal.timeout(15_000),
  });

  const text = await response.text();
  let raw: Record<string, unknown> = {};
  try {
    raw = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    raw = {};
  }

  if (!response.ok) {
    const errMsg =
      (typeof raw.message === 'string' && raw.message) ||
      (typeof raw.error === 'string' && raw.error) ||
      `PayLedger verification failed (HTTP ${response.status}).`;
    throw new Error(errMsg);
  }

  const rawInv =
    raw.invoice && typeof raw.invoice === 'object' && !Array.isArray(raw.invoice)
      ? (raw.invoice as Record<string, unknown>)
      : {};
  const status =
    (typeof rawInv.status === 'string' && rawInv.status) ||
    (typeof raw.status === 'string' && raw.status) ||
    '';
  const paymentStatus =
    (typeof rawInv.payment_status === 'string' && rawInv.payment_status) ||
    (typeof rawInv.paymentStatus === 'string' && rawInv.paymentStatus) ||
    (typeof raw.payment_status === 'string' && raw.payment_status) ||
    (typeof raw.paymentStatus === 'string' && raw.paymentStatus) ||
    '';
  const settledTx =
    (typeof rawInv.settled_transaction_id === 'string' && rawInv.settled_transaction_id) ||
    (typeof rawInv.settledTransactionId === 'string' && rawInv.settledTransactionId) ||
    (typeof raw.settled_transaction_id === 'string' && raw.settled_transaction_id) ||
    (typeof raw.settledTransactionId === 'string' && raw.settledTransactionId) ||
    null;

  return {
    verificationOutcome:
      (typeof raw.verificationOutcome === 'string' && raw.verificationOutcome) ||
      (typeof raw.verification_outcome === 'string' && raw.verification_outcome) ||
      undefined,
    reason: typeof raw.reason === 'string' ? raw.reason : undefined,
    status: status || undefined,
    paymentStatus: paymentStatus || undefined,
    invoice: {
      status,
      payment_status: paymentStatus,
      settled_transaction_id: settledTx,
    },
  };
}

export async function getPayledgerInvoiceStatus(invoiceRef: string) {
  const cfg = getPayledgerConfig();
  if (!cfg.apiKey) {
    throw new Error('PayLedger API key is not configured on this server.');
  }
  const endpoint = validateSafeHttpUrl(
    `${cfg.baseUrl}/api/v1/integrations/ext/invoices/${encodeURIComponent(invoiceRef)}/status`,
    { allowHttp: false },
  );
  if (!endpoint) {
    throw new Error('Configured PayLedger URL is invalid or unsafe.');
  }

  const response = await fetch(endpoint, {
    headers: {
      'Content-Type': 'application/json',
      'X-Api-Key': cfg.apiKey,
    },
    signal: AbortSignal.timeout(15_000),
  });

  const text = await response.text();
  let raw: Record<string, unknown> = {};
  try {
    raw = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    raw = {};
  }

  if (!response.ok) {
    const errMsg =
      (typeof raw.message === 'string' && raw.message) ||
      (typeof raw.error === 'string' && raw.error) ||
      `Status check failed (HTTP ${response.status}).`;
    throw new Error(errMsg);
  }

  const nested =
    raw.invoice && typeof raw.invoice === 'object' && !Array.isArray(raw.invoice)
      ? (raw.invoice as Record<string, unknown>)
      : raw;

  return {
    invoice_ref:
      (typeof nested.invoice_ref === 'string' && nested.invoice_ref) ||
      (typeof nested.invoiceRef === 'string' && nested.invoiceRef) ||
      undefined,
    status: typeof nested.status === 'string' ? nested.status : undefined,
    payment_status:
      (typeof nested.payment_status === 'string' && nested.payment_status) ||
      (typeof nested.paymentStatus === 'string' && nested.paymentStatus) ||
      undefined,
    paid_at:
      (typeof nested.paid_at === 'string' && nested.paid_at) ||
      (typeof nested.paidAt === 'string' && nested.paidAt) ||
      null,
    settled_transaction_id:
      (typeof nested.settled_transaction_id === 'string' && nested.settled_transaction_id) ||
      (typeof nested.settledTransactionId === 'string' && nested.settledTransactionId) ||
      null,
  };
}

export interface PayledgerCheckoutAccount {
  id: string;
  accountNumber: string;
  accountHolderName?: string | null;
  accountType: string;
}

export interface PayledgerCheckoutOption {
  providerCode: string;
  providerName: string;
  providerType?: string;
  accounts: PayledgerCheckoutAccount[];
}

export interface PayledgerCheckoutSession {
  invoice: {
    invoiceRef: string;
    businessRef: string;
    businessName: string;
    expectedAmountMinor: number;
    currency: string;
    paymentChannel?: string;
    status: string;
    paymentStatus?: string;
    lockedProviderCode?: string | null;
    lockedProviderName?: string | null;
    expiresAt?: string | null;
    settledTxId?: string | null;
  };
  paymentOptions: PayledgerCheckoutOption[];
  lastAttempt?: {
    providerCode?: string;
    senderNumber?: string;
    submittedTxId?: string;
  } | null;
}

export async function getPayledgerCheckoutSession(
  invoiceRef: string,
): Promise<PayledgerCheckoutSession | null> {
  const cfg = getPayledgerConfig();
  const endpoint = validateSafeHttpUrl(
    `${cfg.baseUrl}/api/v1/checkout/${encodeURIComponent(invoiceRef)}`,
    { allowHttp: false },
  );
  if (!endpoint) return null;

  const response = await fetch(endpoint, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) {
    return null;
  }
  const data = (await response.json().catch(() => null)) as PayledgerCheckoutSession | null;
  if (!data || typeof data !== 'object' || !data.invoice || !Array.isArray(data.paymentOptions)) {
    return null;
  }
  return data;
}
