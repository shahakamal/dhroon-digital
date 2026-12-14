import React, { Suspense, useCallback, useEffect, useState } from 'react';
import { HardDrive, ShoppingBag } from 'lucide-react';
import { apiRequest } from '../../api/client';
import type {
  KnowledgeArticle,
  MaintenanceConfig,
  PayledgerPaymentInstructions,
  PayledgerProviderCode,
  PayledgerPublicStatus,
  PaymentAccount,
  PaymentMethod,
  PublicUser,
  SoftwarePackage,
  SoftwareProduct,
  SoftwareRelease,
  TaxConfig,
} from '../../types';
import { formatMoney, SUPPORTED_CURRENCIES, type CurrencyCode } from '../../utils/currency';
import { lazyWithRetry } from '../../utils/lazyWithRetry';
import { BrandLogo } from '../common/BrandLogo';
import { OptimizedImage } from '../common/OptimizedImage';
import { PayledgerHostedModal } from '../common/PayledgerHostedModal';
import { ProductCatalog } from './ProductCatalog';

const AccountRecoveryModal = lazyWithRetry(() =>
  import('./AccountRecoveryModal').then((m) => ({ default: m.AccountRecoveryModal })),
);
const CheckoutDrawer = lazyWithRetry(() =>
  import('./CheckoutDrawer').then((m) => ({ default: m.CheckoutDrawer })),
);
const InstallerModal = lazyWithRetry(() =>
  import('./InstallerModal').then((m) => ({ default: m.InstallerModal })),
);

export interface CartItem {
  product: SoftwareProduct;
  pkg: SoftwarePackage;
}

interface PublicWebsiteProps {
  products: SoftwareProduct[];
  releases: SoftwareRelease[];
  maintenance: MaintenanceConfig;
  taxConfig: TaxConfig;
  paymentAccounts: PaymentAccount[];
  payledgerConfig: PayledgerPublicStatus;
  knowledgeBase: KnowledgeArticle[];
  user: PublicUser | null;
  authToken: string | null;
  cart: CartItem[];
  checkoutOpen: boolean;
  onSetCheckoutOpen: (open: boolean) => void;
  paymentMethod: PaymentMethod;
  onPaymentMethodChange: (method: PaymentMethod) => void;
  payledgerProvider: PayledgerProviderCode;
  onPayledgerProviderChange: (provider: PayledgerProviderCode) => void;
  appliedCoupon: { code: string; discountPercent: number } | null;
  onAppliedCouponChange: (coupon: { code: string; discountPercent: number } | null) => void;
  onAddToCart: (product: SoftwareProduct, pkg: SoftwarePackage) => void;
  onRemoveFromCart: (packageId: string) => void;
  onClearCart: () => void;
  onNavigatePortal: () => void;
  onNavigateLoginForCheckout: () => void;
  onNavigateLogin: () => void;
  onOrderSuccess: (message: string, issuedLicenseKeys?: string[], payledgerCheckoutUrl?: string | null) => void;
  superAdminDomain: string;
  currency: CurrencyCode;
  onCurrencyChange: (code: CurrencyCode) => void;
  onOpenSuperAdminSite: () => void;
  categoryFilter?: string;
  onCategoryFilterChange?: (category: string) => void;
}

export const PublicWebsite: React.FC<PublicWebsiteProps> = ({
  products,
  releases,
  maintenance,
  taxConfig,
  paymentAccounts,
  payledgerConfig,
  knowledgeBase,
  user,
  authToken,
  cart,
  checkoutOpen,
  onSetCheckoutOpen,
  paymentMethod,
  onPaymentMethodChange,
  payledgerProvider,
  onPayledgerProviderChange,
  appliedCoupon,
  onAppliedCouponChange,
  onAddToCart,
  onRemoveFromCart,
  onClearCart,
  onNavigatePortal,
  onNavigateLoginForCheckout,
  onNavigateLogin,
  onOrderSuccess,
  superAdminDomain,
  currency,
  onCurrencyChange,
  onOpenSuperAdminSite,
  categoryFilter: controlledCategoryFilter,
  onCategoryFilterChange,
}) => {
  const [internalCategoryFilter, setInternalCategoryFilter] = useState<string>('ALL');
  const categoryFilter = controlledCategoryFilter ?? internalCategoryFilter;
  const setCategoryFilter = onCategoryFilterChange ?? setInternalCategoryFilter;
  const [selectedPackages, setSelectedPackages] = useState<Record<string, string>>({});
  const [installerModalProduct, setInstallerModalProduct] = useState<SoftwareProduct | null>(null);
  const [selectedPaymentAccountId, setSelectedPaymentAccountId] = useState<string>('');
  const [bankReference, setBankReference] = useState('');
  const [promoInput, setPromoInput] = useState('');
  const [promoError, setPromoError] = useState<string | null>(null);
  const [promoBusy, setPromoBusy] = useState(false);
  const [checkoutNonce, setCheckoutNonce] = useState<number>(() => Date.now());
  const [checkoutBusy, setCheckoutBusy] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [pendingPayledger, setPendingPayledger] = useState<PayledgerPaymentInstructions | null>(null);
  const [senderNumber, setSenderNumber] = useState('');
  const [submittedTxId, setSubmittedTxId] = useState('');
  const [payledgerProofBusy, setPayledgerProofBusy] = useState(false);
  const [payledgerStatusNote, setPayledgerStatusNote] = useState<string | null>(null);
  const [payledgerTerminalFailed, setPayledgerTerminalFailed] = useState(false);
  const [hostedPopupOpen, setHostedPopupOpen] = useState(false);
  const [recoveryOpen, setRecoveryOpen] = useState(false);
  const [recoveryForm, setRecoveryForm] = useState({
    applicantName: '',
    emailOrMobile: '',
    handwrittenApplicationSummary: '',
    identityDocRef: '',
    mobileVerificationToken: '',
  });
  const [recoveryFiles, setRecoveryFiles] = useState<File[]>([]);
  const [recoveryBusy, setRecoveryBusy] = useState(false);
  const [recoveryStatus, setRecoveryStatus] = useState<string | null>(null);
  const [imageErrors, setImageErrors] = useState<Record<string, boolean>>({});

  const categories = ['ALL', ...Array.from(new Set(products.map((p) => p.category)))];
  const filteredProducts =
    categoryFilter === 'ALL' ? products : products.filter((p) => p.category === categoryFilter);

  const cartTotal = cart.reduce((sum, item) => sum + item.pkg.priceUsd, 0);
  const discountUsd = appliedCoupon
    ? Number(((cartTotal * appliedCoupon.discountPercent) / 100).toFixed(2))
    : 0;
  const taxableTotal = Math.max(0, Number((cartTotal - discountUsd).toFixed(2)));
  const taxUsd =
    taxConfig.enabled && taxConfig.ratePercent > 0
      ? Number(((taxableTotal * taxConfig.ratePercent) / 100).toFixed(2))
      : 0;
  const finalTotal = Number((taxableTotal + taxUsd).toFixed(2));

  const handleApplyPromo = async () => {
    setPromoError(null);
    if (!promoInput.trim()) {
      setPromoError('Enter a promo code.');
      return;
    }
    setPromoBusy(true);
    try {
      const res = await apiRequest<{ valid: boolean; code: string; discountPercent: number }>(
        '/api/v1/coupons/validate',
        {
          method: 'POST',
          body: { code: promoInput.trim() },
        },
      );
      onAppliedCouponChange({ code: res.code, discountPercent: res.discountPercent });
      setPromoInput('');
      setCheckoutNonce(Date.now());
    } catch (err) {
      onAppliedCouponChange(null);
      setPromoError(err instanceof Error ? err.message : 'Invalid promo code.');
    } finally {
      setPromoBusy(false);
    }
  };

  const handleBuyPackage = (product: SoftwareProduct, pkg: SoftwarePackage) => {
    if (payledgerTerminalFailed) {
      setHostedPopupOpen(false);
      setPendingPayledger(null);
      setPayledgerTerminalFailed(false);
      setPayledgerStatusNote(null);
      setSenderNumber('');
      setSubmittedTxId('');
    }
    onAddToCart(product, pkg);
    setCheckoutError(null);
    setCheckoutNonce(Date.now());
    onSetCheckoutOpen(true);
  };

  const handleResetPendingPayledger = () => {
    setHostedPopupOpen(false);
    setPendingPayledger(null);
    setPayledgerTerminalFailed(false);
    setPayledgerStatusNote(null);
    setSenderNumber('');
    setSubmittedTxId('');
    setCheckoutError(null);
    setCheckoutNonce(Date.now());
  };

  const handleRemoveCartItem = (packageId: string) => {
    onRemoveFromCart(packageId);
    setCheckoutError(null);
    setCheckoutNonce(Date.now());
  };

  const handlePaymentMethodSelect = (method: PaymentMethod) => {
    onPaymentMethodChange(method);
    setCheckoutError(null);
    setCheckoutNonce(Date.now());
  };

  const handlePayledgerProviderSelect = (provider: PayledgerProviderCode) => {
    onPayledgerProviderChange(provider);
    setCheckoutError(null);
    setCheckoutNonce(Date.now());
  };

  const effectivePaymentMethod: 'PAYLEDGER' | 'MANUAL_BANK' =
    paymentMethod === 'PAYLEDGER' && payledgerConfig.enabled
      ? 'PAYLEDGER'
      : paymentAccounts.length > 0
      ? 'MANUAL_BANK'
      : payledgerConfig.enabled
      ? 'PAYLEDGER'
      : 'MANUAL_BANK';

  const completePayledgerConfirmation = useCallback(
    (orderNumber: string, issuedKeys: string[], checkoutUrl?: string | null) => {
      setHostedPopupOpen(false);
      setPendingPayledger(null);
      setPayledgerTerminalFailed(false);
      setSenderNumber('');
      setSubmittedTxId('');
      setPayledgerStatusNote(null);
      setCheckoutError(null);
      onSetCheckoutOpen(false);
      onOrderSuccess(
        `Order ${orderNumber} payment verified! Your software license is now active.`,
        issuedKeys,
        checkoutUrl ?? null,
      );
    },
    [onOrderSuccess, onSetCheckoutOpen],
  );

  const checkPayledgerOrderStatus = useCallback(
    async (silent = false) => {
      if (!pendingPayledger || !authToken) return;
      if (!silent) {
        setCheckoutError(null);
        setPayledgerProofBusy(true);
      }
      try {
        const res = await apiRequest<{
          order: { id: string; orderNumber: string; status: string; payledgerCheckoutUrl?: string };
          licenses?: Array<{ readableLicenseId: string }>;
          licenseKey?: string | null;
          payledgerStatus?: string;
          paymentStatus?: string | null;
        }>(`/api/v1/orders/${pendingPayledger.orderId}/payledger-status`, {
          token: authToken,
        });

        const issuedKeys =
          res.licenses && res.licenses.length > 0
            ? res.licenses.map((l) => l.readableLicenseId)
            : res.licenseKey
            ? [res.licenseKey]
            : [];

        if (res.order.status === 'CONFIRMED') {
          completePayledgerConfirmation(
            res.order.orderNumber,
            issuedKeys,
            pendingPayledger.checkoutUrl || res.order.payledgerCheckoutUrl || null,
          );
          return;
        }
        if (res.order.status === 'FAILED') {
          setHostedPopupOpen(false);
          setPayledgerTerminalFailed(true);
          setCheckoutNonce(Date.now());
          setCheckoutError('PayLedger marked this invoice as rejected or expired. Please create a new order.');
          return;
        }
        if (!silent) {
          setPayledgerStatusNote(
            `Current status: ${res.paymentStatus || res.payledgerStatus || 'PENDING_VERIFICATION'}. Waiting for SMS settlement match.`,
          );
        }
      } catch (err) {
        if (!silent) {
          setCheckoutError(err instanceof Error ? err.message : 'Unable to check payment status.');
        }
      } finally {
        if (!silent) {
          setPayledgerProofBusy(false);
        }
      }
    },
    [authToken, completePayledgerConfirmation, pendingPayledger],
  );

  useEffect(() => {
    if (!checkoutOpen || !pendingPayledger || !authToken || payledgerTerminalFailed) return;
    const timer = window.setInterval(() => {
      checkPayledgerOrderStatus(true);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [authToken, checkPayledgerOrderStatus, checkoutOpen, payledgerTerminalFailed, pendingPayledger]);

  const handlePayledgerProofSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingPayledger || !authToken) return;
    setCheckoutError(null);
    setPayledgerStatusNote(null);
    if (senderNumber.trim().length < 6) {
      setCheckoutError('Enter the mobile number you sent money from.');
      return;
    }
    setPayledgerProofBusy(true);
    try {
      const res = await apiRequest<{
        order: { id: string; orderNumber: string; status: string; payledgerRejectionReason?: string };
        licenses?: Array<{ readableLicenseId: string }>;
        licenseKey?: string | null;
        verificationOutcome?: string | null;
        paymentStatus?: string | null;
        reason?: string | null;
      }>(`/api/v1/orders/${pendingPayledger.orderId}/payledger-submit`, {
        method: 'POST',
        token: authToken,
        body: {
          providerCode: pendingPayledger.providerCode,
          senderNumber: senderNumber.trim(),
          submittedTxId: submittedTxId.trim() || null,
        },
      });

      const issuedKeys =
        res.licenses && res.licenses.length > 0
          ? res.licenses.map((l) => l.readableLicenseId)
          : res.licenseKey
          ? [res.licenseKey]
          : [];

      if (res.order.status === 'CONFIRMED') {
        completePayledgerConfirmation(
          res.order.orderNumber,
          issuedKeys,
          pendingPayledger.checkoutUrl || null,
        );
        return;
      }

      if (res.order.status === 'FAILED') {
        setPayledgerTerminalFailed(true);
        setCheckoutNonce(Date.now());
        setCheckoutError(
          res.reason ||
            res.order.payledgerRejectionReason ||
            'PayLedger marked this invoice as rejected or expired. Please create a new order.',
        );
        return;
      }

      setPayledgerStatusNote(
        res.reason ||
          `Proof submitted (${res.verificationOutcome || res.paymentStatus || 'PENDING'}). Checking automatically every 5s for SMS settlement.`,
      );
    } catch (err) {
      setCheckoutError(err instanceof Error ? err.message : 'Verification submission failed.');
    } finally {
      setPayledgerProofBusy(false);
    }
  };

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    setCheckoutError(null);
    if (!authToken || !user) {
      onSetCheckoutOpen(false);
      onNavigateLoginForCheckout();
      return;
    }

    const effectiveAccountId =
      paymentAccounts.some((a) => a.id === selectedPaymentAccountId)
        ? selectedPaymentAccountId
        : paymentAccounts[0]?.id ?? '';

    if (effectivePaymentMethod === 'MANUAL_BANK') {
      if (!effectiveAccountId) {
        setCheckoutError('No active Bank or Mobile Banking account is available yet. Contact administrator.');
        return;
      }
      if (bankReference.trim().length < 4) {
        setCheckoutError('Please enter your Transaction ID or Bank transfer reference (at least 4 characters).');
        return;
      }
    } else if (!payledgerConfig.enabled) {
      setCheckoutError('PayLedger gateway is not configured on the server yet.');
      return;
    }

    setCheckoutBusy(true);
    try {
      const idempotencyKey = `web_${user.id}_${checkoutNonce}`;
      const res = await apiRequest<{
        order: { id: string; orderNumber: string; status: string; payledgerInvoiceRef?: string; payledgerCheckoutUrl?: string };
        licenses?: Array<{ readableLicenseId: string }>;
        licenseKey?: string | null;
        payledgerCheckoutUrl?: string | null;
        payledger?: PayledgerPaymentInstructions | null;
      }>('/api/v1/orders', {
        method: 'POST',
        token: authToken,
        body:
          effectivePaymentMethod === 'PAYLEDGER'
            ? {
                items: cart.map((c) => ({ productId: c.product.id, packageId: c.pkg.id })),
                paymentMethod: 'PAYLEDGER',
                payledgerProviderCode: payledgerProvider,
                couponCode: appliedCoupon?.code,
                displayCurrency: currency,
                idempotencyKey,
              }
            : {
                items: cart.map((c) => ({ productId: c.product.id, packageId: c.pkg.id })),
                paymentMethod: 'MANUAL_BANK',
                paymentAccountId: effectiveAccountId,
                bankReference: bankReference.trim(),
                couponCode: appliedCoupon?.code,
                displayCurrency: currency,
                idempotencyKey,
              },
      });
      const issuedKeys =
        res.licenses && res.licenses.length > 0
          ? res.licenses.map((l) => l.readableLicenseId)
          : res.licenseKey
          ? [res.licenseKey]
          : [];
      const payledgerUrl = res.payledgerCheckoutUrl || res.order.payledgerCheckoutUrl || null;
      onClearCart();
      setCheckoutNonce(Date.now());
      onAppliedCouponChange(null);
      setPromoInput('');
      setPromoError(null);
      setBankReference('');

      if (effectivePaymentMethod === 'PAYLEDGER' && res.payledger && res.order.status !== 'CONFIRMED') {
        setPayledgerTerminalFailed(false);
        setSenderNumber('');
        setSubmittedTxId('');
        setPendingPayledger(res.payledger);
        setPayledgerStatusNote(null);
        setHostedPopupOpen(true);
        return;
      }

      onSetCheckoutOpen(false);
      onOrderSuccess(
        effectivePaymentMethod === 'PAYLEDGER'
          ? `Order ${res.order.orderNumber} created via PayLedger${res.order.payledgerInvoiceRef ? ` (${res.order.payledgerInvoiceRef})` : ''}. Complete payment to activate your license automatically.`
          : res.order.status === 'PENDING_VERIFICATION'
          ? `Order ${res.order.orderNumber} submitted! Your license will activate as soon as Super Admin verifies your bank transfer.`
          : `Order ${res.order.orderNumber} confirmed!`,
        issuedKeys,
        payledgerUrl,
      );
    } catch (err) {
      setCheckoutError(err instanceof Error ? err.message : 'Checkout failed.');
    } finally {
      setCheckoutBusy(false);
    }
  };

  const handleRecoverySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setRecoveryStatus(null);
    if (!recoveryForm.mobileVerificationToken) {
      setRecoveryStatus('Please verify your mobile number with the 6-digit OTP before submitting.');
      return;
    }
    setRecoveryBusy(true);
    try {
      const attachmentTokens: string[] = [];
      for (const file of recoveryFiles) {
        const buf = await file.arrayBuffer();
        const uploadRes = await fetch('/api/v1/public/account-recovery/attachments', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/octet-stream',
            'X-File-Name': encodeURIComponent(file.name),
            'X-Mobile': recoveryForm.emailOrMobile,
            'X-Mobile-Verification-Token': recoveryForm.mobileVerificationToken,
          },
          body: buf,
        });
        if (!uploadRes.ok) {
          const parsed = (await uploadRes.json().catch(() => ({}))) as { error?: string };
          throw new Error(parsed.error || `Failed to upload "${file.name}".`);
        }
        const uploadedData = (await uploadRes.json()) as { attachmentToken?: string };
        if (uploadedData.attachmentToken) {
          attachmentTokens.push(uploadedData.attachmentToken);
        }
      }

      await apiRequest('/api/v1/public/account-recovery', {
        method: 'POST',
        body: {
          ...recoveryForm,
          ...(attachmentTokens.length > 0 ? { attachmentTokens } : {}),
        },
      });
      setRecoveryStatus('Application received. An administrator will verify your identity and follow up.');
      setRecoveryForm({
        applicantName: '',
        emailOrMobile: '',
        handwrittenApplicationSummary: '',
        identityDocRef: '',
        mobileVerificationToken: '',
      });
      setRecoveryFiles([]);
    } catch (err) {
      setRecoveryStatus(err instanceof Error ? err.message : 'Submission failed.');
    } finally {
      setRecoveryBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A]">
      {maintenance.website && (
        <div className="bg-amber-50 border-b border-amber-200 px-6 py-2.5 text-xs text-amber-900">
          <div className="max-w-[1140px] mx-auto">Notice: {maintenance.noticeMessage}</div>
        </div>
      )}

      {/* Hero Section */}
      <section className="max-w-[1140px] mx-auto px-6 pt-12 pb-14">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center">
            <p className="text-xs font-medium text-[#64748B] mb-3">
              Windows Desktop Software · Offline-Ready Licensing
            </p>
            <h1
              className="font-display font-semibold tracking-tight text-[#0F172A] text-balance mb-4"
              style={{ fontSize: 'clamp(2rem, 3.6vw, 3rem)', lineHeight: 1.1 }}
            >
              Reliable Windows software that works offline when you need it.
            </h1>
            <p className="text-base text-[#475569] leading-relaxed mb-7 max-w-[54ch]">
              Buy licenses for yourself or your organization, manage devices in one portal,
              and keep your local business data safe even without internet.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <a
                href="#catalog"
                className="px-5 py-2.5 text-sm font-medium text-white bg-[#1E40AF] rounded-lg hover:bg-[#1E3A8A] transition-colors whitespace-nowrap shrink-0"
              >
                Browse Software
              </a>
              <button
                type="button"
                onClick={
                  user
                    ? user.role === 'SUPER_ADMIN'
                      ? onOpenSuperAdminSite
                      : onNavigatePortal
                    : onNavigateLogin
                }
                className="px-5 py-2.5 text-sm font-medium text-[#0F172A] bg-white border border-[#CBD5E1] rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {user
                  ? user.role === 'SUPER_ADMIN'
                    ? 'Open Super Admin'
                    : 'Go to My Portal'
                  : 'Sign In / Register'}
              </button>
            </div>
          </div>

          <div className="lg:col-span-6">
            {!imageErrors['hero'] ? (
              <OptimizedImage
                src="/src/assets/images/hero_desktop_suite_1795764160085.jpg"
                alt="Desktop workstations running Dhroon Digital software"
                width={1080}
                height={603}
                priority
                aspectClassName="aspect-[16/9] h-full min-h-[280px] rounded-xl border border-[#E2E8F0]"
                onError={() => setImageErrors((p) => ({ ...p, hero: true }))}
              />
            ) : (
              <div className="aspect-[16/9] h-full min-h-[280px] rounded-xl overflow-hidden border border-[#E2E8F0] flex flex-col items-center justify-center bg-slate-100 p-8">
                <HardDrive className="w-10 h-10 text-slate-400 mb-2" />
                <span className="text-sm font-medium text-slate-600">Windows Desktop Suite</span>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Catalog */}
      <ProductCatalog
        products={filteredProducts}
        categories={categories}
        categoryFilter={categoryFilter}
        onCategoryFilterChange={setCategoryFilter}
        selectedPackages={selectedPackages}
        onSelectPackage={(productId, packageId) =>
          setSelectedPackages((prev) => ({ ...prev, [productId]: packageId }))
        }
        currency={currency}
        onCurrencyChange={onCurrencyChange}
        imageErrors={imageErrors}
        onImageError={(key) => setImageErrors((p) => ({ ...p, [key]: true }))}
        onBuyPackage={handleBuyPackage}
        onOpenInstallerModal={setInstallerModalProduct}
      />

      {/* How Licensing Works, Releases & FAQ */}
      <section id="licensing" className="max-w-[1140px] mx-auto px-6 py-12 border-t border-[#E2E8F0]">
        <h2 className="font-display text-xl font-semibold text-[#0F172A] mb-6">
          How Licensing & Organization Accounts Work
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-xs">
          <div className="bg-white border border-[#E2E8F0] rounded-xl p-5">
            <div className="font-semibold text-sm text-[#0F172A] mb-1.5">01. Verified Payment to License</div>
            <p className="text-[#475569] leading-relaxed">
              Pay online or submit a manual bank transfer. Once verified on the server, your readable License ID appears in your portal immediately.
            </p>
          </div>
          <div className="bg-white border border-[#E2E8F0] rounded-xl p-5">
            <div className="font-semibold text-sm text-[#0F172A] mb-1.5">02. Safe Offline Work</div>
            <p className="text-[#475569] leading-relaxed">
              Activate on your Windows computer and keep working offline within your plan's grace days. Your local data is never deleted if a plan expires.
            </p>
          </div>
          <div id="organizations" className="bg-white border border-[#E2E8F0] rounded-xl p-5">
            <div className="font-semibold text-sm text-[#0F172A] mb-1.5">03. Team & CEO Governance</div>
            <p className="text-[#475569] leading-relaxed">
              Organizations have one CEO who manages branches, staff seats, permissions, and exports—keeping company data under organization ownership.
            </p>
          </div>
        </div>

        {releases.length > 0 && (
          <div id="releases" className="mt-10 bg-white border border-[#E2E8F0] rounded-xl p-5">
            <h3 className="text-sm font-semibold text-[#0F172A] mb-3">Latest Windows Releases</h3>
            <div className="divide-y divide-[#E2E8F0] text-xs">
              {releases.map((rel) => (
                <div key={rel.id} className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <span className="font-medium text-[#0F172A]">{rel.productName}</span>{' '}
                    <span className="font-mono text-[#1E40AF]">v{rel.version}</span> —{' '}
                    <span className="text-[#475569]">{rel.releaseNotes}</span>
                  </div>
                  <span className="font-mono text-[#64748B] shrink-0">
                    {rel.stage} · {rel.installPolicy}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {knowledgeBase.length > 0 && (
          <div id="faq" className="mt-6 bg-white border border-[#E2E8F0] rounded-xl p-5">
            <h3 className="text-sm font-semibold text-[#0F172A] mb-3">Help & Knowledge Base</h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              {knowledgeBase.slice(0, 6).map((kb) => (
                <div key={kb.id} className="p-3.5 bg-slate-50 border border-[#E2E8F0] rounded-lg space-y-1.5">
                  <div className="font-mono text-[11px] text-[#1E40AF]">{kb.category}</div>
                  <div className="font-semibold text-[#0F172A]">{kb.title}</div>
                  <p className="text-[#475569] leading-relaxed">{kb.summary}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Footer */}
      <footer className="border-t border-[#E2E8F0] bg-white">
        <div className="max-w-[1140px] mx-auto px-6 py-7 space-y-5 text-xs text-[#64748B]">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <BrandLogo variant="light" size="sm" label="Dhroon Digital" />
              <span>· Desktop Software & Central Licensing</span>
            </div>
            <div className="flex flex-wrap items-center gap-5">
              <button
                type="button"
                onClick={() => {
                  setRecoveryStatus(null);
                  setRecoveryOpen(true);
                }}
                className="hover:text-[#0F172A] underline"
              >
                Account Recovery
              </button>
              <button
                type="button"
                onClick={user && user.role !== 'SUPER_ADMIN' ? onNavigatePortal : onNavigateLogin}
                className="hover:text-[#0F172A] cursor-pointer"
              >
                Customer Portal
              </button>
              <button type="button" onClick={onOpenSuperAdminSite} className="hover:text-[#0F172A] cursor-pointer">
                Super Admin
              </button>
            </div>
          </div>

          <div className="pt-4 border-t border-[#E2E8F0] flex flex-wrap items-center gap-2">
            <span className="font-medium text-[#334155] mr-1">Supported Currencies:</span>
            {SUPPORTED_CURRENCIES.map((cur) => (
              <button
                key={cur.code}
                type="button"
                onClick={() => onCurrencyChange(cur.code)}
                title={`${cur.name} (${cur.country})`}
                className={`px-2 py-1 rounded border font-mono text-[11px] transition-colors ${
                  currency === cur.code
                    ? 'bg-[#0F172A] text-white border-[#0F172A]'
                    : 'bg-slate-50 text-[#334155] border-[#E2E8F0] hover:border-[#CBD5E1]'
                }`}
              >
                {cur.symbol === cur.code ? cur.code : `${cur.symbol} ${cur.code}`}
              </button>
            ))}
          </div>
        </div>
      </footer>

      {/* Floating Cart Bar */}
      {cart.length > 0 && !checkoutOpen && (
        <div className="fixed bottom-5 right-5 z-40">
          <button
            type="button"
            onClick={() => onSetCheckoutOpen(true)}
            className="flex items-center gap-2.5 px-4 py-3 text-xs font-medium text-white bg-[#0F172A] rounded-xl shadow-lg hover:bg-slate-800 transition-colors"
          >
            <ShoppingBag className="w-4 h-4" />
            <span className="tabular-nums">
              Checkout ({cart.length}) · {formatMoney(cartTotal, currency)}
            </span>
          </button>
        </div>
      )}

      <Suspense fallback={null}>
        {installerModalProduct && (
          <InstallerModal product={installerModalProduct} onClose={() => setInstallerModalProduct(null)} />
        )}

        {checkoutOpen && (
          <CheckoutDrawer
            open={checkoutOpen}
            onClose={() => {
              if (pendingPayledger) {
                const pendingRef = pendingPayledger;
                const wasTerminalFailed = payledgerTerminalFailed;
                setHostedPopupOpen(false);
                setPendingPayledger(null);
                setPayledgerTerminalFailed(false);
                setPayledgerStatusNote(null);
                setCheckoutError(null);
                onSetCheckoutOpen(false);
                if (!wasTerminalFailed) {
                  onOrderSuccess(
                    `Order ${pendingRef.orderNumber} (${pendingRef.invoiceRef}) is awaiting PayLedger settlement. Your license will unlock automatically once SMS matches.`,
                    [],
                    pendingRef.checkoutUrl || null,
                  );
                }
                return;
              }
              onSetCheckoutOpen(false);
            }}
            cart={cart}
            onRemoveFromCart={handleRemoveCartItem}
            currency={currency}
            onCurrencyChange={onCurrencyChange}
            paymentAccounts={paymentAccounts}
            payledgerConfig={payledgerConfig}
            payledgerProvider={payledgerProvider}
            onPayledgerProviderChange={handlePayledgerProviderSelect}
            selectedPaymentAccountId={
              paymentAccounts.some((a) => a.id === selectedPaymentAccountId)
                ? selectedPaymentAccountId
                : paymentAccounts[0]?.id ?? ''
            }
            onSelectPaymentAccountId={setSelectedPaymentAccountId}
            paymentMethod={effectivePaymentMethod}
            onPaymentMethodChange={handlePaymentMethodSelect}
            bankReference={bankReference}
            onBankReferenceChange={setBankReference}
            promoInput={promoInput}
            onPromoInputChange={setPromoInput}
            appliedCoupon={appliedCoupon}
            onClearCoupon={() => {
              onAppliedCouponChange(null);
              setPromoError(null);
              setCheckoutNonce(Date.now());
            }}
            promoError={promoError}
            promoBusy={promoBusy}
            onApplyPromo={handleApplyPromo}
            taxConfig={taxConfig}
            cartTotal={cartTotal}
            discountUsd={discountUsd}
            taxUsd={taxUsd}
            finalTotal={finalTotal}
            checkoutError={checkoutError}
            checkoutBusy={checkoutBusy}
            user={user}
            onCheckoutSubmit={handleCheckout}
            onNavigateLoginForCheckout={onNavigateLoginForCheckout}
            pendingPayledger={pendingPayledger}
            senderNumber={senderNumber}
            onSenderNumberChange={setSenderNumber}
            submittedTxId={submittedTxId}
            onSubmittedTxIdChange={setSubmittedTxId}
            payledgerProofBusy={payledgerProofBusy}
            payledgerStatusNote={payledgerStatusNote}
            payledgerTerminalFailed={payledgerTerminalFailed}
            onPayledgerProofSubmit={handlePayledgerProofSubmit}
            onCheckPayledgerStatus={() => checkPayledgerOrderStatus(false)}
            onOpenHostedPopup={() => setHostedPopupOpen(true)}
            onResetPendingPayledger={handleResetPendingPayledger}
          />
        )}

        <PayledgerHostedModal
          open={Boolean(checkoutOpen && pendingPayledger && hostedPopupOpen)}
          authToken={authToken}
          orderId={pendingPayledger?.orderId}
          checkoutUrl={pendingPayledger?.checkoutUrl}
          allowedBaseUrl={payledgerConfig.baseUrl}
          orderNumber={pendingPayledger?.orderNumber}
          invoiceRef={pendingPayledger?.invoiceRef}
          providerCode={pendingPayledger?.providerCode}
          amountBdt={pendingPayledger?.amountBdt}
          receivingNumber={pendingPayledger?.receivingNumber}
          accountHolder={pendingPayledger?.accountHolder}
          accountType={pendingPayledger?.accountType}
          statusNote={payledgerStatusNote}
          checking={payledgerProofBusy}
          onCheckStatus={() => checkPayledgerOrderStatus(false)}
          onPaymentVerified={(payload) => {
            const keys =
              payload.licenses && payload.licenses.length > 0
                ? payload.licenses.map((l) => l.readableLicenseId)
                : payload.licenseKey
                ? [payload.licenseKey]
                : [];
            completePayledgerConfirmation(
              payload.order.orderNumber,
              keys,
              pendingPayledger?.checkoutUrl || payload.order.payledgerCheckoutUrl || null,
            );
          }}
          onClose={() => setHostedPopupOpen(false)}
        />

        {recoveryOpen && (
          <AccountRecoveryModal
            open={recoveryOpen}
            onClose={() => {
              setRecoveryOpen(false);
              setRecoveryFiles([]);
            }}
            form={recoveryForm}
            onChange={setRecoveryForm}
            files={recoveryFiles}
            onFilesChange={setRecoveryFiles}
            statusMessage={recoveryStatus}
            submitting={recoveryBusy}
            onSubmit={handleRecoverySubmit}
          />
        )}
      </Suspense>
    </div>
  );
};
