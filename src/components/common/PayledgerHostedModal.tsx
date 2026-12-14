import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  ExternalLink,
  Landmark,
  RefreshCw,
  ShoppingCart,
} from 'lucide-react';
import { apiRequest } from '../../api/client';
import type { License, Order, PayledgerProviderCode } from '../../types';

interface CheckoutAccount {
  id: string;
  accountNumber: string;
  accountHolderName?: string | null;
  accountType: string;
}

interface CheckoutOption {
  providerCode: string;
  providerName: string;
  providerType?: string;
  accounts: CheckoutAccount[];
}

interface CheckoutSessionPayload {
  invoice: {
    invoiceRef: string;
    businessRef: string;
    businessName: string;
    expectedAmountMinor: number;
    currency: string;
    status: string;
    paymentStatus?: string;
    lockedProviderCode?: string | null;
    lockedProviderName?: string | null;
    expiresAt?: string | null;
  };
  paymentOptions: CheckoutOption[];
}

export interface PayledgerVerifiedPayload {
  order: Order;
  licenses: License[];
  licenseKey: string | null;
}

interface PayledgerHostedModalProps {
  open: boolean;
  authToken: string | null;
  orderId?: string | null;
  checkoutUrl: string | null | undefined;
  allowedBaseUrl?: string;
  orderNumber?: string;
  invoiceRef?: string;
  providerCode?: PayledgerProviderCode | string;
  amountBdt?: number | string | null;
  receivingNumber?: string | null;
  accountHolder?: string | null;
  accountType?: string | null;
  statusNote?: string | null;
  checking?: boolean;
  onCheckStatus?: () => void;
  onPaymentVerified?: (payload: PayledgerVerifiedPayload) => void;
  onClose: () => void;
}

type ProviderKey = 'BKASH' | 'NAGAD' | 'ROCKET' | 'UPAY' | 'BANK_TRANSFER';
type AccountSubTab = 'PERSONAL' | 'MERCHANT' | 'AGENT';

interface ProviderTheme {
  code: ProviderKey;
  name: string;
  bannerTitle: string;
  subtitle: string;
  bg: string;
  deep: string;
  ink: string;
  divider: string;
  accentStrip?: string;
  poly: [string, string, string, string];
  appLabel: string;
  ussdDial: string;
  trxPlaceholder: string;
  hasTabs: boolean;
}

const PROVIDER_ORDER: ProviderKey[] = ['BKASH', 'NAGAD', 'ROCKET', 'UPAY', 'BANK_TRANSFER'];

const PROVIDER_THEMES: Record<ProviderKey, ProviderTheme> = {
  BKASH: {
    code: 'BKASH',
    name: 'bKash',
    bannerTitle: 'Payment',
    subtitle: 'Pay with bKash Wallet',
    bg: '#D51065',
    deep: '#B80953',
    ink: '#B70056',
    divider: '#E84B70',
    poly: ['#C60B5B', '#DF116B', '#D10E62', '#B80953'],
    appLabel: 'বিকাশ অ্যাপে',
    ussdDial: '*247#',
    trxPlaceholder: '8N7A6B5C4D',
    hasTabs: true,
  },
  NAGAD: {
    code: 'NAGAD',
    name: 'Nagad',
    bannerTitle: 'Payment',
    subtitle: 'Pay with Nagad Account',
    bg: '#B01216',
    deep: '#8E0B0E',
    ink: '#9E0E12',
    divider: '#C81D22',
    poly: ['#9E0E12', '#C81D22', '#A31014', '#8E0B0E'],
    appLabel: 'নগদ অ্যাপে',
    ussdDial: '*167#',
    trxPlaceholder: '71N9A8B2C3',
    hasTabs: true,
  },
  ROCKET: {
    code: 'ROCKET',
    name: 'Rocket',
    bannerTitle: 'Payment',
    subtitle: 'Dutch-Bangla Mobile Banking',
    bg: '#8C3494',
    deep: '#6E2475',
    ink: '#6E2475',
    divider: '#8C3494',
    poly: ['#6E2475', '#8C3494', '#A243AA', '#531959'],
    appLabel: 'রকেট অ্যাপে',
    ussdDial: '*322#',
    trxPlaceholder: 'RK82910455',
    hasTabs: true,
  },
  UPAY: {
    code: 'UPAY',
    name: 'Upay',
    bannerTitle: 'Payment',
    subtitle: 'UCB Fintech Mobile Wallet',
    bg: '#183F85',
    deep: '#143673',
    ink: '#143673',
    divider: '#FFD100',
    accentStrip: '#FFD100',
    poly: ['#143673', '#1D4B9A', '#183F85', '#0F2959'],
    appLabel: 'উপায় অ্যাপে',
    ussdDial: '*268#',
    trxPlaceholder: '6U4P8A2Y9K',
    hasTabs: true,
  },
  BANK_TRANSFER: {
    code: 'BANK_TRANSFER',
    name: 'Bank Transfer',
    bannerTitle: 'Bank Transfer',
    subtitle: 'NPSB, BEFTN & Local Bank',
    bg: '#0F4C5C',
    deep: '#0B3945',
    ink: '#0B3945',
    divider: '#0F4C5C',
    poly: ['#0B3945', '#0F4C5C', '#135D70', '#082A33'],
    appLabel: 'ব্যাংক অ্যাপ / ইন্টারনেট ব্যাংকিংয়ে',
    ussdDial: 'NPSB / BEFTN',
    trxPlaceholder: 'NPSB98451203',
    hasTabs: false,
  },
};

const SUB_TAB_META: Record<AccountSubTab, { label: string; numberTitle: string; actionName: string }> = {
  PERSONAL: {
    label: 'Personal',
    numberTitle: 'PERSONAL NUMBER (SEND MONEY)',
    actionName: 'Send Money',
  },
  MERCHANT: {
    label: 'Payment',
    numberTitle: 'MERCHANT NUMBER (PAYMENT)',
    actionName: 'Make Payment',
  },
  AGENT: {
    label: 'Cash Out',
    numberTitle: 'AGENT NUMBER (CASH OUT)',
    actionName: 'Cash Out',
  },
};

function normalizeProviderKey(raw: string | undefined | null): ProviderKey {
  const upper = (raw || '').trim().toUpperCase();
  if (upper === 'NAGAD') return 'NAGAD';
  if (upper === 'ROCKET') return 'ROCKET';
  if (upper === 'UPAY') return 'UPAY';
  if (upper === 'BANK' || upper === 'BANK_TRANSFER') return 'BANK_TRANSFER';
  return 'BKASH';
}

function toSubmitProviderCode(key: ProviderKey): string {
  return key === 'BANK_TRANSFER' ? 'BANK' : key;
}

export function resolveSafePayledgerCheckoutUrl(
  rawUrl: string | null | undefined,
  allowedBaseUrl?: string,
): string | null {
  if (typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 2048) return null;

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return null;
    if (parsed.username || parsed.password) return null;
    if (!parsed.pathname.startsWith('/pay/')) return null;

    const allowedHosts = new Set<string>(['payment.dhroon.xyz']);
    if (allowedBaseUrl) {
      try {
        const base = new URL(allowedBaseUrl);
        if (base.protocol === 'https:' && base.hostname) {
          allowedHosts.add(base.hostname.toLowerCase());
        }
      } catch {
        // Ignore invalid override base URL
      }
    }

    if (!allowedHosts.has(parsed.hostname.toLowerCase())) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

const ProviderEmblem: React.FC<{ provider: ProviderKey; wide?: boolean }> = ({
  provider,
  wide = false,
}) => {
  if (provider === 'BKASH') {
    if (wide) {
      return (
        <div className="inline-flex items-center gap-1.5 border border-[#E2136E] rounded-sm px-3 py-1 bg-white">
          <span className="font-sans text-lg font-bold tracking-tight text-[#333333]">
            <span className="text-[#E2136E]">b</span>Kash
          </span>
          <svg viewBox="0 0 32 30" className="w-6 h-5" aria-hidden="true">
            <polygon points="3,3 17,12 11,18" fill="#E2136E" />
            <polygon points="3,3 12,9 8.5,14" fill="#F04D92" />
            <polygon points="11,18 17,12 22,15 14,22" fill="#CF105D" />
            <polygon points="11,18 14,22 7,28" fill="#E2136E" />
            <polygon points="17,12 23.5,11.5 22,15" fill="#E2136E" />
            <polygon points="23.5,11.5 28.5,13 22.3,14.2" fill="#B50C4E" />
          </svg>
          <span className="font-sans text-base font-semibold text-[#E2136E] pl-0.5">Payment</span>
        </div>
      );
    }
    return (
      <svg viewBox="0 0 32 30" className="w-7 h-6" aria-hidden="true">
        <polygon points="3,3 17,12 11,18" fill="#E2136E" />
        <polygon points="3,3 12,9 8.5,14" fill="#F04D92" />
        <polygon points="11,18 17,12 22,15 14,22" fill="#CF105D" />
        <polygon points="11,18 14,22 7,28" fill="#E2136E" />
        <polygon points="17,12 23.5,11.5 22,15" fill="#E2136E" />
        <polygon points="23.5,11.5 28.5,13 22.3,14.2" fill="#B50C4E" />
      </svg>
    );
  }

  if (provider === 'NAGAD') {
    return (
      <div className="inline-flex items-center gap-1.5">
        <svg viewBox="0 0 32 32" className="w-6 h-6" aria-hidden="true">
          <path
            d="M25.6 8.8A12.5 12.5 0 1 0 27.5 19a11 11 0 0 1-14.2 5.4A10.5 10.5 0 0 1 18.2 5.2c2.9.2 5.6 1.5 7.4 3.6z"
            fill="#F37021"
          />
          <path
            d="M23.5 11.2A9 9 0 1 0 24.8 18a7.6 7.6 0 0 1-10.2 3.1A7.4 7.4 0 0 1 17.8 8.3c2.2.1 4.2 1.2 5.7 2.9z"
            fill="#ED1C24"
          />
          <circle cx="16.3" cy="15.7" r="2.2" fill="#F37021" />
        </svg>
        {wide && <span className="font-sans text-base font-bold text-[#B01216]">Nagad Payment</span>}
      </div>
    );
  }

  if (provider === 'ROCKET') {
    return (
      <div className="inline-flex items-center gap-2">
        <svg viewBox="0 0 46 28" className="w-8 h-5" aria-hidden="true">
          <rect width="46" height="28" rx="3" fill="#8C3494" />
          <path d="M27.5 4.2 39.5 4.2 34.5 10.8 32.5 8.5 28.8 10.6Z" fill="#FFFFFF" />
          <text x="21" y="19.5" textAnchor="middle" fill="#FFFFFF" fontSize="11.5" fontWeight="700">
            রকেট
          </text>
        </svg>
        {wide && <span className="font-sans text-base font-bold text-[#6E2475]">Rocket Payment</span>}
      </div>
    );
  }

  if (provider === 'UPAY') {
    return (
      <div className="inline-flex items-center gap-1.5">
        <svg viewBox="0 0 28 28" className="w-6 h-6" aria-hidden="true">
          <path
            d="M5 9v7.5a9 9 0 0 0 18 0"
            fill="none"
            stroke="#FFD100"
            strokeWidth="4.2"
            strokeLinecap="round"
          />
          <path
            d="M23 9v7.5a9 9 0 0 1-5.2 8.2"
            fill="none"
            stroke="#0054A6"
            strokeWidth="4.2"
            strokeLinecap="round"
          />
          <circle cx="11.5" cy="9.5" r="2.6" fill="#0054A6" />
        </svg>
        {wide && <span className="font-sans text-base font-bold text-[#143673]">Upay Payment</span>}
      </div>
    );
  }

  return (
    <div className="inline-flex items-center gap-1.5 text-[#0F4C5C]">
      <Landmark className="w-5 h-5" />
      {wide && <span className="font-sans text-base font-bold">Bank Transfer</span>}
    </div>
  );
};

const PolygonBackdrop: React.FC<{ bg: string; poly: [string, string, string, string] }> = ({
  bg,
  poly,
}) => (
  <svg
    viewBox="0 0 380 210"
    preserveAspectRatio="none"
    className="absolute inset-0 w-full h-full pointer-events-none"
    aria-hidden="true"
  >
    <rect width="380" height="210" fill={bg} />
    <polygon points="0,0 95,0 45,65" fill={poly[1]} />
    <polygon points="95,0 190,0 135,55" fill={bg} />
    <polygon points="190,0 285,0 245,70" fill={poly[1]} />
    <polygon points="285,0 380,0 340,60" fill={poly[0]} />
    <polygon points="0,0 45,65 0,120" fill={bg} />
    <polygon points="95,0 135,55 45,65" fill={poly[0]} />
    <polygon points="190,0 245,70 135,55" fill={poly[1]} />
    <polygon points="285,0 340,60 245,70" fill={bg} />
    <polygon points="380,0 380,95 340,60" fill={poly[1]} />
    <polygon points="45,65 135,55 90,145" fill={poly[2]} />
    <polygon points="135,55 245,70 195,140" fill={poly[0]} />
    <polygon points="245,70 340,60 295,150" fill={poly[1]} />
    <polygon points="0,120 45,65 90,145" fill={poly[0]} />
    <polygon points="90,145 195,140 140,210" fill={poly[3]} />
    <polygon points="195,140 295,150 250,210" fill={poly[2]} />
    <polygon points="295,150 380,95 380,210" fill={poly[3]} />
  </svg>
);

export const PayledgerHostedModal: React.FC<PayledgerHostedModalProps> = ({
  open,
  authToken,
  orderId,
  checkoutUrl,
  allowedBaseUrl,
  orderNumber,
  invoiceRef,
  providerCode,
  amountBdt,
  receivingNumber,
  accountHolder,
  accountType,
  statusNote,
  checking = false,
  onCheckStatus,
  onPaymentVerified,
  onClose,
}) => {
  const safeUrl = resolveSafePayledgerCheckoutUrl(checkoutUrl, allowedBaseUrl);

  const [step, setStep] = useState<'SELECTOR' | 'ACCOUNT' | 'INSTRUCTIONS'>('SELECTOR');
  const [session, setSession] = useState<CheckoutSessionPayload | null>(null);
  const [loadingSession, setLoadingSession] = useState(false);
  const [selectedProvider, setSelectedProvider] = useState<ProviderKey>(() =>
    normalizeProviderKey(providerCode),
  );
  const [subTab, setSubTab] = useState<AccountSubTab>('PERSONAL');
  const [senderAccountInput, setSenderAccountInput] = useState('');
  const [trxIdInput, setTrxIdInput] = useState('');
  const [showTermsNote, setShowTermsNote] = useState(false);
  const [copiedNumber, setCopiedNumber] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [inlineError, setInlineError] = useState<string | null>(null);
  const [inlineInfo, setInlineInfo] = useState<string | null>(null);
  const onPaymentVerifiedRef = useRef(onPaymentVerified);

  useEffect(() => {
    onPaymentVerifiedRef.current = onPaymentVerified;
  }, [onPaymentVerified]);

  useEffect(() => {
    if (!open) return;
    setStep('SELECTOR');
    setSelectedProvider(normalizeProviderKey(providerCode));
    setSenderAccountInput('');
    setTrxIdInput('');
    setShowTermsNote(false);
    setInlineError(null);
    setInlineInfo(null);
  }, [open, orderId, providerCode]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (!open || !orderId || !authToken) {
      setSession(null);
      return;
    }
    let cancelled = false;
    setLoadingSession(true);
    apiRequest<{
      order: Order;
      licenses?: License[];
      licenseKey?: string | null;
      session: CheckoutSessionPayload;
    }>(`/api/v1/orders/${encodeURIComponent(orderId)}/payledger-checkout`, {
      token: authToken,
    })
      .then((res) => {
        if (cancelled) return;
        setSession(res.session);
        if (res.order.status === 'CONFIRMED' && onPaymentVerifiedRef.current) {
          onPaymentVerifiedRef.current({
            order: res.order,
            licenses: res.licenses ?? [],
            licenseKey: res.licenseKey ?? null,
          });
          return;
        }
        if (res.session?.invoice?.lockedProviderCode) {
          setSelectedProvider(normalizeProviderKey(res.session.invoice.lockedProviderCode));
        } else if (res.session?.paymentOptions?.length > 0) {
          const firstEnabled = res.session.paymentOptions.find(
            (opt) => opt.accounts && opt.accounts.length > 0,
          );
          if (firstEnabled) {
            setSelectedProvider(normalizeProviderKey(firstEnabled.providerCode));
          }
        }
      })
      .catch(() => {
        if (!cancelled) setSession(null);
      })
      .finally(() => {
        if (!cancelled) setLoadingSession(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, orderId, authToken]);

  const optionByKey = useMemo(() => {
    const map = new Map<ProviderKey, CheckoutOption>();
    if (session?.paymentOptions) {
      for (const opt of session.paymentOptions) {
        const key = normalizeProviderKey(opt.providerCode);
        if (opt.accounts && opt.accounts.length > 0) {
          map.set(key, opt);
        }
      }
    }
    if (map.size === 0 && receivingNumber) {
      const fallbackKey = normalizeProviderKey(providerCode);
      map.set(fallbackKey, {
        providerCode: fallbackKey,
        providerName: PROVIDER_THEMES[fallbackKey].name,
        providerType: fallbackKey === 'BANK_TRANSFER' ? 'BANK' : 'MFS',
        accounts: [
          {
            id: 'fallback',
            accountNumber: receivingNumber,
            accountHolderName: accountHolder ?? null,
            accountType: (accountType || 'PERSONAL').toUpperCase(),
          },
        ],
      });
    }
    return map;
  }, [session, receivingNumber, providerCode, accountHolder, accountType]);

  const activeTheme = PROVIDER_THEMES[selectedProvider];
  const activeOption = optionByKey.get(selectedProvider);
  const accounts = activeOption?.accounts ?? [];

  const availableSubTabs = useMemo(
    () => ({
      PERSONAL: accounts.some((a) => a.accountType?.toUpperCase() === 'PERSONAL'),
      MERCHANT: accounts.some((a) => a.accountType?.toUpperCase() === 'MERCHANT'),
      AGENT: accounts.some((a) => a.accountType?.toUpperCase() === 'AGENT'),
    }),
    [accounts],
  );

  useEffect(() => {
    if (!activeTheme.hasTabs || accounts.length === 0) return;
    if (availableSubTabs[subTab]) return;
    const first = (['PERSONAL', 'MERCHANT', 'AGENT'] as AccountSubTab[]).find((t) => availableSubTabs[t]);
    if (first) setSubTab(first);
  }, [accounts, activeTheme.hasTabs, availableSubTabs, subTab]);

  const activeAccount = useMemo(() => {
    if (accounts.length === 0) return null;
    if (!activeTheme.hasTabs) return accounts[0];
    return accounts.find((a) => a.accountType?.toUpperCase() === subTab) ?? accounts[0];
  }, [accounts, activeTheme.hasTabs, subTab]);

  if (!open) return null;

  const numericBdt =
    session?.invoice?.expectedAmountMinor !== undefined
      ? Number((session.invoice.expectedAmountMinor / 100).toFixed(2))
      : typeof amountBdt === 'number'
      ? amountBdt
      : null;

  const bdtHeaderText =
    numericBdt !== null
      ? `BDT ${numericBdt.toLocaleString('en-US', {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        })}`
      : typeof amountBdt === 'string' && amountBdt.trim()
      ? amountBdt
      : 'BDT 0.00';

  const bdtCompactText =
    numericBdt !== null
      ? `৳${numericBdt.toLocaleString('en-US', {
          minimumFractionDigits: 0,
          maximumFractionDigits: 2,
        })}`
      : typeof amountBdt === 'string' && amountBdt.trim()
      ? amountBdt
      : '৳0';

  const displayInvoice = session?.invoice?.invoiceRef || invoiceRef || orderNumber || '';
  const displayMerchant = session?.invoice?.businessName || 'Dhroon Digital Store';
  const displayOrder = session?.invoice?.businessRef || orderNumber || '';
  const isBank = selectedProvider === 'BANK_TRANSFER';
  const senderValid = isBank
    ? senderAccountInput.trim().length >= 6
    : /^01[3-9]\d{8}$/.test(senderAccountInput.trim());

  const handleCopyReceivingNumber = () => {
    if (!activeAccount?.accountNumber) return;
    navigator.clipboard
      ?.writeText(activeAccount.accountNumber)
      .then(() => {
        setCopiedNumber(true);
        setTimeout(() => setCopiedNumber(false), 2000);
      })
      .catch(() => {});
  };

  const handleConfirmAccountStep = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setInlineError(null);
    if (!senderValid) {
      setInlineError(
        isBank
          ? 'Enter your valid Bank Account / Mobile number (at least 6 characters).'
          : 'Enter a valid 11-digit mobile number (e.g. 017XXXXXXXX).',
      );
      return;
    }
    setStep('INSTRUCTIONS');
  };

  const handleVerifySubmission = async (e: React.FormEvent) => {
    e.preventDefault();
    setInlineError(null);
    setInlineInfo(null);
    if (!orderId || !authToken) {
      setInlineError('Please stay signed in to verify payment.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiRequest<{
        order: Order;
        licenses?: License[];
        licenseKey?: string | null;
        verificationOutcome?: string | null;
        paymentStatus?: string | null;
        reason?: string | null;
      }>(`/api/v1/orders/${encodeURIComponent(orderId)}/payledger-submit`, {
        method: 'POST',
        token: authToken,
        body: {
          providerCode: toSubmitProviderCode(selectedProvider),
          senderNumber: senderAccountInput.trim(),
          submittedTxId: trxIdInput.trim() || null,
        },
      });

      if (res.order.status === 'CONFIRMED') {
        if (onPaymentVerified) {
          onPaymentVerified({
            order: res.order,
            licenses: res.licenses ?? [],
            licenseKey: res.licenseKey ?? null,
          });
        }
        return;
      }

      if (res.order.status === 'FAILED') {
        setInlineError(
          res.reason ||
            res.order.payledgerRejectionReason ||
            'PayLedger marked this invoice as rejected or expired.',
        );
        return;
      }

      setInlineInfo(
        res.reason ||
          `Submitted (${res.verificationOutcome || res.paymentStatus || 'PENDING'}). Checking automatically for SMS match.`,
      );
      if (onCheckStatus) onCheckStatus();
    } catch (err) {
      setInlineError(err instanceof Error ? err.message : 'Unable to submit payment verification.');
    } finally {
      setSubmitting(false);
    }
  };

  const instructions = isBank
    ? [
        `${activeTheme.appLabel} লগইন করে Fund Transfer (NPSB / BEFTN) সিলেক্ট করুন`,
        `উপরে দেওয়া ব্যাংক অ্যাকাউন্ট নম্বরে ঠিক ${bdtCompactText} ট্রান্সফার করুন`,
        `ট্রান্সফার সম্পন্ন হলে রেফারেন্স / TrxID নম্বরটি নিচে দিয়ে Verify বাটনে চাপুন`,
      ]
    : [
        `${activeTheme.ussdDial} ডায়াল করুন অথবা আপনার ${activeTheme.appLabel} যান`,
        `“${SUB_TAB_META[subTab].actionName}” অপশনটি সিলেক্ট করুন`,
        `প্রাপক নম্বর হিসেবে ${activeAccount?.accountNumber || 'উপরের নম্বর'} দিন এবং ঠিক ${bdtCompactText} পাঠান`,
        `পেমেন্ট শেষে পাওয়া Transaction ID (TrxID) নিচে লিখে Verify করুন`,
      ];

  return (
    <div
      className="fixed inset-0 z-[70] bg-slate-950/75 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="PayLedger Live Payment Popup"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="w-full max-w-[400px] my-auto space-y-2.5">
        {/* ================= STEP 1: CHOOSE PAYMENT METHOD ================= */}
        {step === 'SELECTOR' && (
          <article
            className="w-full bg-white shadow-2xl overflow-hidden border border-[#D9D9D9] rounded-sm"
            aria-label="Select Payment Method"
          >
            <header className="bg-white px-4 py-4 border-b border-[#D9D9D9] flex items-center justify-between gap-3">
              <div className="flex flex-col min-w-0">
                <h3 className="text-[15px] font-semibold text-[#333333] leading-5">
                  Choose Payment Method
                </h3>
                <p className="text-[13px] text-[#757575] truncate tabular-nums">
                  {displayMerchant}
                  {displayOrder ? ` · Order: ${displayOrder}` : ''}
                </p>
              </div>
              <div className="shrink-0">
                <span className="text-[20px] sm:text-[22px] font-semibold text-[#333333] tabular-nums">
                  {bdtHeaderText}
                </span>
              </div>
            </header>

            <div
              className="h-1 w-full"
              style={{ backgroundColor: activeTheme.divider || '#E84B70' }}
              aria-hidden="true"
            />

            <section className="p-4 flex flex-col gap-3 bg-[#F7F7F7]">
              {loadingSession && (
                <div className="text-xs text-[#64748B] flex items-center gap-2 py-1">
                  <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#E2136E]" />
                  <span>Syncing live wallet channels...</span>
                </div>
              )}

              {PROVIDER_ORDER.map((key) => {
                const theme = PROVIDER_THEMES[key];
                const opt = optionByKey.get(key);
                const enabled = Boolean(opt && opt.accounts.length > 0);
                const isSelected = selectedProvider === key;
                const lockedLabel = session?.invoice?.lockedProviderCode
                  ? `Locked to ${session.invoice.lockedProviderName || session.invoice.lockedProviderCode}`
                  : 'Not configured by merchant';

                return (
                  <button
                    key={key}
                    type="button"
                    disabled={!enabled}
                    onClick={() => setSelectedProvider(key)}
                    aria-pressed={isSelected}
                    className={`w-full p-3 rounded-sm flex items-center justify-between gap-3 text-left transition-colors duration-150 ${
                      enabled
                        ? isSelected
                          ? 'bg-white border-2 cursor-pointer'
                          : 'bg-white border border-[#D9D9D9] hover:bg-[#FAFAFA] cursor-pointer'
                        : 'bg-white/60 border border-[#E5E5E5] opacity-55 cursor-not-allowed'
                    }`}
                    style={isSelected && enabled ? { borderColor: theme.ink } : undefined}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-11 h-11 shrink-0 rounded-sm bg-white border border-[#D9D9D9] flex items-center justify-center p-1">
                        <ProviderEmblem provider={key} />
                      </div>
                      <div className="flex flex-col min-w-0">
                        <span className="text-[15px] font-medium text-[#333333] leading-5">
                          {theme.name}
                        </span>
                        <span className="text-[12px] text-[#757575] truncate">
                          {enabled ? theme.subtitle : lockedLabel}
                        </span>
                      </div>
                    </div>

                    <span
                      aria-hidden="true"
                      className={`w-5 h-5 rounded-full border-2 shrink-0 flex items-center justify-center ${
                        isSelected && enabled ? '' : 'border-[#BDBDBD]'
                      }`}
                      style={isSelected && enabled ? { borderColor: theme.ink } : undefined}
                    >
                      {isSelected && enabled && (
                        <span
                          className="w-2.5 h-2.5 rounded-full"
                          style={{ backgroundColor: theme.ink }}
                        />
                      )}
                    </span>
                  </button>
                );
              })}
            </section>

            <footer className="grid grid-cols-2 divide-x divide-[#D9D9D9] border-t border-[#D9D9D9]">
              <button
                type="button"
                onClick={onClose}
                className="w-full py-3.5 bg-[#D4D4D4] text-[#333333] text-[13px] font-bold uppercase tracking-wider hover:bg-[#C4C4C4] transition-colors cursor-pointer whitespace-nowrap"
              >
                CLOSE
              </button>
              <button
                type="button"
                disabled={!activeOption || accounts.length === 0}
                onClick={() => {
                  setInlineError(null);
                  setStep('ACCOUNT');
                }}
                className="w-full py-3.5 text-white text-[13px] font-bold uppercase tracking-wider transition-opacity hover:opacity-95 disabled:opacity-45 cursor-pointer whitespace-nowrap"
                style={{ backgroundColor: activeTheme.ink }}
              >
                CONTINUE
              </button>
            </footer>
          </article>
        )}

        {/* ================= STEP 2: ACCOUNT NUMBER ENTRY (bKash / MFS Gateway Style) ================= */}
        {step === 'ACCOUNT' && (
          <article
            className="w-full bg-white shadow-2xl overflow-hidden border border-[#D9D9D9] rounded-sm"
            aria-label={`${activeTheme.name} Account Entry`}
          >
            <header className="bg-white px-4 py-3 border-b border-[#D9D9D9] flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  setInlineError(null);
                  setStep('SELECTOR');
                }}
                aria-label="Back to payment methods"
                className="w-8 h-8 inline-flex items-center justify-center rounded-full text-[#475569] hover:bg-slate-100 cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
              <ProviderEmblem provider={selectedProvider} wide />
              <div className="w-8 h-8 shrink-0" aria-hidden="true" />
            </header>

            <div
              className="h-1 w-full"
              style={{ backgroundColor: activeTheme.divider }}
              aria-hidden="true"
            />

            <section className="bg-white px-4 py-3.5 border-b border-[#D9D9D9] flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 shrink-0 rounded-full bg-[#F7F7F7] border border-[#D9D9D9] flex items-center justify-center">
                  <ShoppingCart className="w-4 h-4 text-[#A67C52]" />
                </div>
                <div className="min-w-0">
                  <div className="text-[14px] font-medium text-[#333333] truncate">
                    {displayMerchant}
                  </div>
                  <div className="text-[12px] text-[#757575] tabular-nums truncate">
                    Invoice: {displayInvoice}
                  </div>
                </div>
              </div>
              <span className="text-[22px] font-semibold text-[#333333] tabular-nums shrink-0">
                {bdtCompactText}
              </span>
            </section>

            <section
              className="relative px-5 py-7 overflow-hidden"
              style={{ backgroundColor: activeTheme.bg }}
            >
              <PolygonBackdrop bg={activeTheme.bg} poly={activeTheme.poly} />
              <form
                id="payledger-account-form"
                onSubmit={handleConfirmAccountStep}
                className="relative z-10 flex flex-col items-center gap-4"
              >
                <label
                  htmlFor="payledger-account-input"
                  className="w-full flex flex-col items-center gap-3"
                >
                  <span className="text-[14px] font-normal text-white text-center">
                    {isBank
                      ? 'Your Bank Account / Mobile number'
                      : `Your ${activeTheme.name} Account number`}
                  </span>
                  <input
                    id="payledger-account-input"
                    type={isBank ? 'text' : 'tel'}
                    inputMode={isBank ? 'text' : 'numeric'}
                    maxLength={isBank ? 32 : 11}
                    autoFocus
                    value={senderAccountInput}
                    onChange={(e) => {
                      setInlineError(null);
                      setSenderAccountInput(
                        isBank ? e.target.value : e.target.value.replace(/\D/g, '').slice(0, 11),
                      );
                    }}
                    placeholder={isBank ? 'e.g 01XXXXXXXXX or A/C' : 'e.g 01XXXXXXXXX'}
                    className="w-full bg-white text-[#333333] placeholder:text-[#8E8E8E] border border-[#D9D9D9] rounded-none px-3 py-2.5 text-[14px] text-center tabular-nums focus:outline-none focus:ring-2 focus:ring-white"
                  />
                </label>

                <p className="text-[12.5px] text-white text-center leading-snug">
                  By clicking on <strong className="font-bold">Confirm,</strong> you are agreeing to
                  the{' '}
                  <button
                    type="button"
                    onClick={() => setShowTermsNote((v) => !v)}
                    className="font-bold underline hover:opacity-90 cursor-pointer"
                  >
                    terms &amp; conditions
                  </button>
                </p>

                {showTermsNote && (
                  <div className="w-full bg-black/25 border border-white/30 px-3 py-2 text-[11px] text-white/95 text-center leading-relaxed">
                    পেমেন্টটি সরাসরি শপের ভেরিফায়েড অ্যাকাউন্টে পাঠানো হবে এবং প্রেরক নম্বর ও TrxID
                    দিয়ে স্বয়ংক্রিয়ভাবে যাচাই হয়ে আপনার সফটওয়্যার লাইসেন্স সক্রিয় হবে।
                  </div>
                )}

                {inlineError && (
                  <p
                    role="status"
                    className="w-full bg-black/35 border border-white/35 px-3 py-1.5 text-[12px] text-white text-center"
                  >
                    {inlineError}
                  </p>
                )}
              </form>
            </section>

            <footer className="grid grid-cols-2 divide-x divide-[#D9D9D9] border-t border-[#D9D9D9]">
              <button
                type="button"
                onClick={onClose}
                className="w-full py-3.5 bg-[#D4D4D4] text-[#333333] text-[13px] font-bold uppercase tracking-wider hover:bg-[#C4C4C4] transition-colors cursor-pointer whitespace-nowrap"
              >
                CLOSE
              </button>
              <button
                type="submit"
                form="payledger-account-form"
                className={`w-full py-3.5 text-[13px] font-bold uppercase tracking-wider transition-colors cursor-pointer whitespace-nowrap ${
                  senderValid
                    ? 'text-white hover:opacity-95'
                    : 'bg-[#C6C6C6] text-[#4A4A4A] hover:bg-[#BBBBBB]'
                }`}
                style={senderValid ? { backgroundColor: activeTheme.ink } : undefined}
              >
                CONFIRM
              </button>
            </footer>
          </article>
        )}

        {/* ================= STEP 3: RECEIVING NUMBER & TRXID VERIFICATION ================= */}
        {step === 'INSTRUCTIONS' && (
          <article
            className="w-full bg-white shadow-2xl overflow-hidden border border-[#D9D9D9] rounded-sm"
            aria-label="Payment Gateway Details"
          >
            <header className="bg-white px-4 py-3 border-b border-[#D9D9D9] flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  setInlineError(null);
                  setInlineInfo(null);
                  setStep('ACCOUNT');
                }}
                aria-label="Back to account number"
                className="inline-flex items-center justify-center w-8 h-8 rounded-full text-[#333333] hover:bg-[#F5F5F5] cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
              <ProviderEmblem provider={selectedProvider} wide />
              <div className="w-8 h-8 shrink-0" aria-hidden="true" />
            </header>

            {activeTheme.accentStrip && (
              <div
                className="h-1.5 w-full"
                style={{ backgroundColor: activeTheme.accentStrip }}
                aria-hidden="true"
              />
            )}

            <section className="bg-white px-4 py-3 flex items-center justify-between gap-2 border-b border-[#D9D9D9]">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 shrink-0 rounded-full bg-[#F7F7F7] border border-[#D9D9D9] flex items-center justify-center">
                  <ShoppingCart className="w-4 h-4 text-[#A67C52]" />
                </div>
                <div className="min-w-0">
                  <div className="text-[14px] font-medium text-[#333333] truncate">
                    {displayMerchant}
                  </div>
                  <div className="text-[12px] text-[#757575] tabular-nums truncate">
                    Invoice: {displayInvoice}
                  </div>
                </div>
              </div>
              <span className="text-[20px] font-semibold text-[#333333] tabular-nums shrink-0">
                {bdtCompactText}
              </span>
            </section>

            <form
              onSubmit={handleVerifySubmission}
              className="px-4 py-4 flex flex-col gap-3.5 text-white"
              style={{ backgroundColor: activeTheme.bg }}
            >
              {activeTheme.hasTabs && (
                <div
                  className="grid grid-cols-3 gap-1 p-1 rounded-md border border-white/25"
                  style={{ backgroundColor: activeTheme.deep }}
                >
                  {(['PERSONAL', 'MERCHANT', 'AGENT'] as AccountSubTab[]).map((tabKey) => {
                    const active = subTab === tabKey;
                    const enabled = availableSubTabs[tabKey];
                    return (
                      <button
                        key={tabKey}
                        type="button"
                        disabled={!enabled}
                        onClick={() => setSubTab(tabKey)}
                        className={`px-2 py-1.5 rounded-sm text-[12px] font-semibold text-center transition-colors whitespace-nowrap ${
                          active
                            ? 'bg-white shadow-xs cursor-pointer'
                            : enabled
                            ? 'text-white/95 hover:bg-white/10 cursor-pointer'
                            : 'text-white/40 cursor-not-allowed'
                        }`}
                        style={active ? { color: activeTheme.ink } : undefined}
                      >
                        {SUB_TAB_META[tabKey].label}
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="rounded-md border border-white/45 px-3.5 py-3 flex items-center justify-between gap-3">
                <div className="flex flex-col gap-0.5 min-w-0">
                  <span className="text-[11px] font-semibold text-white/90 uppercase tracking-wider">
                    {activeTheme.hasTabs
                      ? SUB_TAB_META[subTab].numberTitle
                      : `${activeAccount?.accountHolderName || 'VERIFIED'} · BANK ACCOUNT`}
                  </span>
                  <span className="text-[21px] font-semibold text-white tabular-nums tracking-wide font-mono">
                    {activeAccount?.accountNumber || 'Unavailable'}
                  </span>
                  {activeAccount?.accountHolderName && activeTheme.hasTabs && (
                    <span className="text-[11px] text-white/80 truncate">
                      Holder: {activeAccount.accountHolderName}
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={handleCopyReceivingNumber}
                  aria-label="Copy receiving number"
                  className="w-10 h-10 shrink-0 rounded-full text-white flex items-center justify-center hover:opacity-90 transition-opacity cursor-pointer"
                  style={{ backgroundColor: activeTheme.deep }}
                >
                  {copiedNumber ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                </button>
              </div>

              <ol className="flex flex-col gap-2 text-[12.5px] leading-relaxed text-white">
                {instructions.map((line, i) => (
                  <li key={line} className="flex items-start gap-2.5">
                    <span
                      className="w-5 h-5 shrink-0 rounded-full bg-white text-[11px] font-bold flex items-center justify-center mt-0.5 tabular-nums"
                      style={{ color: activeTheme.ink }}
                    >
                      {i + 1}
                    </span>
                    <span>{line}</span>
                  </li>
                ))}
              </ol>

              <div className="pt-1 space-y-2">
                <label htmlFor="payledger-popup-trxid" className="block text-[12px] font-semibold text-white">
                  Enter Transaction ID (TrxID)
                </label>
                <input
                  id="payledger-popup-trxid"
                  type="text"
                  value={trxIdInput}
                  onChange={(e) => {
                    setInlineError(null);
                    setTrxIdInput(e.target.value.toUpperCase());
                  }}
                  placeholder={`e.g. ${activeTheme.trxPlaceholder}`}
                  className="w-full px-3 py-2.5 bg-white text-[#0F172A] placeholder:text-[#94A3B8] font-mono text-sm uppercase border border-white/40 rounded-sm focus:outline-none focus:ring-2 focus:ring-white"
                />
              </div>

              {(inlineInfo || statusNote) && !inlineError && (
                <div
                  role="status"
                  className="px-3 py-2 rounded-sm bg-black/25 border border-white/25 text-[11.5px] text-white/95"
                >
                  {inlineInfo || statusNote}
                </div>
              )}

              {inlineError && (
                <div
                  role="alert"
                  className="px-3 py-2 rounded-sm bg-black/40 border border-white/35 text-[12px] text-white"
                >
                  {inlineError}
                </div>
              )}

              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  className="py-3 bg-white/15 border border-white/30 text-white text-[12px] font-bold uppercase tracking-wider rounded-sm hover:bg-white/25 cursor-pointer"
                >
                  CLOSE
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="py-3 bg-white text-[12px] font-bold uppercase tracking-wider rounded-sm hover:bg-slate-100 disabled:opacity-60 cursor-pointer"
                  style={{ color: activeTheme.ink }}
                >
                  {submitting ? 'VERIFYING...' : 'VERIFY'}
                </button>
              </div>
            </form>
          </article>
        )}

        {/* Footer Utility Bar (Check Status & Hosted Browser Tab fallback) */}
        <div className="flex items-center justify-between gap-3 px-2 text-xs text-slate-200">
          {onCheckStatus ? (
            <button
              type="button"
              onClick={onCheckStatus}
              disabled={checking}
              className="inline-flex items-center gap-1.5 hover:text-white cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${checking ? 'animate-spin' : ''}`} />
              <span>{checking ? 'Checking...' : 'Check Status'}</span>
            </button>
          ) : (
            <span />
          )}

          {safeUrl && (
            <a
              href={safeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-slate-200 hover:text-white underline"
            >
              <span>Open Hosted Page</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          )}
        </div>
      </div>
    </div>
  );
};
