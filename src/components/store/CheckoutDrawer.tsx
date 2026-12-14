import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Building2,
  Check,
  Copy,
  ExternalLink,
  Lock,
  RefreshCw,
  ShoppingBag,
  Smartphone,
  Trash2,
  X,
} from 'lucide-react';
import type {
  PayledgerPaymentInstructions,
  PayledgerProviderCode,
  PayledgerPublicStatus,
  PaymentAccount,
  PaymentMethod,
  PublicUser,
  TaxConfig,
} from '../../types';
import { convertUsdAmount, formatMoney, type CurrencyCode } from '../../utils/currency';
import { CurrencySelector } from '../common/CurrencySelector';
import type { CartItem } from './PublicWebsite';

interface CheckoutDrawerProps {
  open: boolean;
  onClose: () => void;
  cart: CartItem[];
  onRemoveFromCart: (packageId: string) => void;
  currency: CurrencyCode;
  onCurrencyChange: (code: CurrencyCode) => void;
  paymentAccounts: PaymentAccount[];
  payledgerConfig: PayledgerPublicStatus;
  payledgerProvider: PayledgerProviderCode;
  onPayledgerProviderChange: (provider: PayledgerProviderCode) => void;
  selectedPaymentAccountId: string;
  onSelectPaymentAccountId: (id: string) => void;
  paymentMethod: PaymentMethod;
  onPaymentMethodChange: (method: PaymentMethod) => void;
  bankReference: string;
  onBankReferenceChange: (ref: string) => void;
  promoInput: string;
  onPromoInputChange: (val: string) => void;
  appliedCoupon: { code: string; discountPercent: number } | null;
  onClearCoupon: () => void;
  promoError: string | null;
  promoBusy: boolean;
  onApplyPromo: () => void;
  taxConfig: TaxConfig;
  cartTotal: number;
  discountUsd: number;
  taxUsd: number;
  finalTotal: number;
  checkoutError: string | null;
  checkoutBusy: boolean;
  user: PublicUser | null;
  onCheckoutSubmit: (e: React.FormEvent) => void;
  onNavigateLoginForCheckout: () => void;
  pendingPayledger: PayledgerPaymentInstructions | null;
  senderNumber: string;
  onSenderNumberChange: (val: string) => void;
  submittedTxId: string;
  onSubmittedTxIdChange: (val: string) => void;
  payledgerProofBusy: boolean;
  payledgerStatusNote: string | null;
  payledgerTerminalFailed?: boolean;
  onPayledgerProofSubmit: (e: React.FormEvent) => void;
  onCheckPayledgerStatus: () => void;
  onOpenHostedPopup?: () => void;
  onResetPendingPayledger?: () => void;
}

const PAYLEDGER_PROVIDER_LABELS: Record<PayledgerProviderCode, string> = {
  BKASH: 'bKash',
  NAGAD: 'Nagad',
  ROCKET: 'Rocket',
  UPAY: 'Upay',
  BANK: 'Bank Transfer',
};

const BILLING_CYCLE_LABELS: Record<string, string> = {
  MONTHLY: 'Monthly',
  ANNUAL: 'Annual',
  ONCE: 'Lifetime',
};

export const CheckoutDrawer: React.FC<CheckoutDrawerProps> = ({
  open,
  onClose,
  cart,
  onRemoveFromCart,
  currency,
  onCurrencyChange,
  paymentAccounts,
  payledgerConfig,
  payledgerProvider,
  onPayledgerProviderChange,
  selectedPaymentAccountId,
  onSelectPaymentAccountId,
  paymentMethod,
  onPaymentMethodChange,
  bankReference,
  onBankReferenceChange,
  promoInput,
  onPromoInputChange,
  appliedCoupon,
  onClearCoupon,
  promoError,
  promoBusy,
  onApplyPromo,
  taxConfig,
  cartTotal,
  discountUsd,
  taxUsd,
  finalTotal,
  checkoutError,
  checkoutBusy,
  user,
  onCheckoutSubmit,
  onNavigateLoginForCheckout,
  pendingPayledger,
  senderNumber,
  onSenderNumberChange,
  submittedTxId,
  onSubmittedTxIdChange,
  payledgerProofBusy,
  payledgerStatusNote,
  payledgerTerminalFailed = false,
  onPayledgerProofSubmit,
  onCheckPayledgerStatus,
  onOpenHostedPopup,
  onResetPendingPayledger,
}) => {
  const [copiedId, setCopiedId] = useState<string | null>(null);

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

  if (!open) return null;

  const copyValue = (key: string, value: string) => {
    navigator.clipboard
      ?.writeText(value)
      .then(() => {
        setCopiedId(key);
        setTimeout(() => setCopiedId((curr) => (curr === key ? null : curr)), 2000);
      })
      .catch(() => {});
  };

  const bdtTotal = convertUsdAmount(finalTotal, 'BDT');
  const hasAnyPaymentOption = payledgerConfig.enabled || paymentAccounts.length > 0;
  const activeStep = pendingPayledger ? 2 : 1;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex justify-end"
      onClick={(e) => {
        if (e.target === e.currentTarget && (!pendingPayledger || payledgerTerminalFailed)) {
          onClose();
        }
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="checkout-drawer-title"
    >
      <div className="bg-white w-full max-w-xl h-full border-l border-slate-200 flex flex-col justify-between shadow-2xl">
        {/* Sticky Top Header */}
        <div className="px-6 py-4 border-b border-slate-200 bg-white shrink-0">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2
                id="checkout-drawer-title"
                className="font-display text-lg font-semibold text-slate-900 tracking-tight"
              >
                {pendingPayledger ? 'Verify PayLedger Transfer' : 'Order Checkout'}
              </h2>
              <div className="mt-1 flex items-center gap-3 text-xs">
                <span
                  className={
                    activeStep === 1 ? 'font-semibold text-[#1E40AF]' : 'text-slate-500'
                  }
                >
                  01. Plan &amp; Payment Method
                </span>
                <span className="text-slate-300" aria-hidden="true">
                  /
                </span>
                <span
                  className={
                    activeStep === 2 ? 'font-semibold text-[#1E40AF]' : 'text-slate-400'
                  }
                >
                  02. Payment Verification
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {!pendingPayledger && (
                <CurrencySelector
                  compact
                  value={currency}
                  onChange={onCurrencyChange}
                  ariaLabel="Checkout currency selector"
                />
              )}
              <button
                type="button"
                onClick={onClose}
                aria-label="Close checkout"
                className="w-9 h-9 inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {user && (
            <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
              <span className="truncate">
                Ordering as <span className="font-medium text-slate-800">{user.fullName}</span>
                <span aria-hidden="true"> · </span>
                <span className="font-mono text-[11px]">{user.email}</span>
              </span>
              <span className="inline-flex items-center gap-1 text-slate-500 shrink-0 ml-2">
                <Lock className="w-3 h-3 text-emerald-600" />
                <span>Verified Account</span>
              </span>
            </div>
          )}
        </div>

        {/* Scrollable Content Body */}
        <div className="flex-1 overflow-y-auto px-6 py-6 space-y-6">
          {pendingPayledger ? (
            <form id="payledger-proof-form" onSubmit={onPayledgerProofSubmit} className="space-y-6">
              {/* Transfer Instructions Surface */}
              <section aria-label="PayLedger transfer instructions" className="border border-slate-200 rounded-xl bg-slate-50/80 overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-2 bg-white">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">
                      {PAYLEDGER_PROVIDER_LABELS[pendingPayledger.providerCode]} Transfer Instructions
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Order {pendingPayledger.orderNumber}
                      {pendingPayledger.expiresAt
                        ? ` · Expires ${new Date(pendingPayledger.expiresAt).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}`
                        : ''}
                    </p>
                  </div>
                  <span className="font-mono text-xs font-medium text-[#1E40AF] tabular-nums shrink-0">
                    {pendingPayledger.invoiceRef}
                  </span>
                </div>

                <div className="p-5 space-y-4">
                  {/* Payable BDT Row */}
                  <div className="flex items-center justify-between gap-3 pb-4 border-b border-slate-200">
                    <div>
                      <div className="text-xs text-slate-500">Exact Amount to Send</div>
                      <div className="font-mono text-2xl font-bold text-slate-900 tabular-nums mt-0.5">
                        ৳
                        {pendingPayledger.amountBdt.toLocaleString('en-US', {
                          minimumFractionDigits: 0,
                          maximumFractionDigits: 2,
                        })}{' '}
                        BDT
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => copyValue('pl_amt', String(pendingPayledger.amountBdt))}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {copiedId === 'pl_amt' ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copy Amount</span>
                        </>
                      )}
                    </button>
                  </div>

                  {/* Primary Hosted PayLedger Checkout Popup Button */}
                  {pendingPayledger.checkoutUrl && /^https:\/\//i.test(pendingPayledger.checkoutUrl) && (
                    <div className="pb-4 border-b border-slate-200 space-y-2">
                      {onOpenHostedPopup ? (
                        <button
                          type="button"
                          onClick={onOpenHostedPopup}
                          className="w-full min-h-[44px] py-2.5 px-4 text-sm font-semibold text-white bg-[#D81167] rounded-lg hover:bg-[#B90D56] inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                        >
                          <span>Open Live PayLedger Checkout</span>
                          <ExternalLink className="w-4 h-4" />
                        </button>
                      ) : (
                        <a
                          href={pendingPayledger.checkoutUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="w-full min-h-[44px] py-2.5 px-4 text-sm font-semibold text-white bg-[#D81167] rounded-lg hover:bg-[#B90D56] inline-flex items-center justify-center gap-2 transition-colors"
                        >
                          <span>Pay on PayLedger Hosted Page</span>
                          <ExternalLink className="w-4 h-4" />
                        </a>
                      )}
                      <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                        <span>Auto-checking every 5 seconds for instant activation.</span>
                        <a
                          href={pendingPayledger.checkoutUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[#1E40AF] hover:underline whitespace-nowrap shrink-0"
                        >
                          Open in new tab
                        </a>
                      </div>
                    </div>
                  )}

                  {/* Receiving Number Row */}
                  {pendingPayledger.receivingNumber && (
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <div className="text-xs text-slate-500">
                          Receiving Number
                          {pendingPayledger.accountType ? ` (${pendingPayledger.accountType})` : ''}
                        </div>
                        <div className="font-mono text-lg font-bold text-slate-900 tabular-nums mt-0.5">
                          {pendingPayledger.receivingNumber}
                        </div>
                        {pendingPayledger.accountHolder && (
                          <div className="text-xs text-slate-600 mt-0.5">
                            {pendingPayledger.accountHolder}
                          </div>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => copyValue('pl_recv', pendingPayledger.receivingNumber!)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#1E40AF] bg-white border border-blue-200 rounded-lg hover:bg-blue-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        {copiedId === 'pl_recv' ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>Copy Number</span>
                          </>
                        )}
                      </button>
                    </div>
                  )}
                </div>
              </section>

              {/* Proof Form */}
              <section aria-label="Submit transaction proof" className="space-y-4">
                <h3 className="text-sm font-semibold text-slate-900">02. Submit Payment Proof</h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="payledger-sender-mobile"
                      className="block text-xs font-medium text-slate-700 mb-1.5"
                    >
                      Sender Mobile Number
                    </label>
                    <input
                      id="payledger-sender-mobile"
                      type="tel"
                      required
                      value={senderNumber}
                      onChange={(e) => onSenderNumberChange(e.target.value)}
                      placeholder="e.g. 017XXXXXXXX"
                      className="w-full px-3.5 py-2.5 text-xs font-mono border border-slate-300 rounded-lg bg-white text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]/25 focus-visible:border-[#1E40AF]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="payledger-trx-id"
                      className="block text-xs font-medium text-slate-700 mb-1.5"
                    >
                      Transaction ID (TrxID)
                    </label>
                    <input
                      id="payledger-trx-id"
                      type="text"
                      value={submittedTxId}
                      onChange={(e) => onSubmittedTxIdChange(e.target.value.toUpperCase())}
                      placeholder="e.g. 8N2A3B4C5D (optional if matching by sender)"
                      className="w-full px-3.5 py-2.5 text-xs font-mono uppercase border border-slate-300 rounded-lg bg-white text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]/25 focus-visible:border-[#1E40AF]"
                    />
                  </div>
                </div>

                <p className="text-xs text-slate-500 leading-relaxed">
                  Already sent the exact Taka amount? Submit your sender number (and TrxID if available) here, or complete checkout directly on the hosted PayLedger page above.
                </p>

                {payledgerStatusNote && (
                  <div
                    role="status"
                    className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700"
                  >
                    {payledgerStatusNote}
                  </div>
                )}

                {checkoutError && (
                  <div
                    role="alert"
                    className="p-3.5 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700 flex items-start gap-2"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{checkoutError}</span>
                  </div>
                )}

                <div className="pt-2 space-y-2.5">
                  {payledgerTerminalFailed && onResetPendingPayledger ? (
                    <button
                      type="button"
                      onClick={onResetPendingPayledger}
                      className="w-full min-h-[44px] py-2.5 px-4 text-sm font-medium text-white bg-[#1E40AF] rounded-lg hover:bg-[#1E3A8A] transition-colors cursor-pointer"
                    >
                      Return to Cart &amp; Retry Order
                    </button>
                  ) : (
                    <>
                      <button
                        type="submit"
                        disabled={payledgerProofBusy || payledgerTerminalFailed}
                        className="w-full min-h-[44px] py-2.5 px-4 text-sm font-medium text-white bg-[#1E40AF] rounded-lg hover:bg-[#1E3A8A] disabled:opacity-50 transition-colors cursor-pointer"
                      >
                        {payledgerProofBusy ? 'Verifying Payment...' : 'Verify & Activate License'}
                      </button>
                      <button
                        type="button"
                        onClick={onCheckPayledgerStatus}
                        disabled={payledgerProofBusy || payledgerTerminalFailed}
                        className="w-full min-h-[40px] py-2 px-4 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50 inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>Check Payment Status Now</span>
                      </button>
                    </>
                  )}
                </div>
              </section>
            </form>
          ) : cart.length === 0 ? (
            <div className="py-14 px-6 border border-slate-200 rounded-xl bg-slate-50/60 text-center space-y-3">
              <div className="w-11 h-11 rounded-full bg-white border border-slate-200 mx-auto flex items-center justify-center text-slate-500">
                <ShoppingBag className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Your cart is empty</h3>
                <p className="text-xs text-slate-500 mt-1">
                  Select a software license package from the catalog to start checkout.
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center justify-center px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
              >
                Browse Software Catalog
              </button>
            </div>
          ) : (
            <form id="checkout-form" onSubmit={onCheckoutSubmit} className="space-y-6">
              {/* Selected Software Packages */}
              <section aria-label="Selected software plans">
                <div className="flex items-center justify-between mb-2.5">
                  <h3 className="text-xs font-semibold text-slate-900">Selected Licenses</h3>
                  <span className="font-mono text-xs text-slate-500 tabular-nums">
                    {cart.length} {cart.length === 1 ? 'item' : 'items'}
                  </span>
                </div>

                <div className="border border-slate-200 rounded-xl bg-white divide-y divide-slate-100">
                  {cart.map((item) => {
                    const cycleLabel = BILLING_CYCLE_LABELS[item.pkg.billingCycle] ?? item.pkg.billingCycle;
                    return (
                      <div
                        key={item.pkg.id}
                        className="px-4 py-3.5 flex items-center justify-between gap-4"
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-slate-900 truncate">
                            {item.product.name}
                          </div>
                          <div className="text-xs text-slate-500 mt-0.5 flex flex-wrap items-center gap-1.5">
                            <span>{item.pkg.name}</span>
                            <span aria-hidden="true">·</span>
                            <span>{cycleLabel}</span>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">{item.pkg.deviceLimit} PCs</span>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">{item.pkg.offlineGraceDays}d offline grace</span>
                          </div>
                        </div>

                        <div className="flex items-center gap-3 shrink-0">
                          <span className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
                            {formatMoney(item.pkg.priceUsd, currency)}
                          </span>
                          <button
                            type="button"
                            onClick={() => onRemoveFromCart(item.pkg.id)}
                            aria-label={`Remove ${item.product.name} ${item.pkg.name}`}
                            className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* Discount Code */}
              <section aria-label="Discount code">
                <label
                  htmlFor="checkout-promo-input"
                  className="block text-xs font-medium text-slate-600 mb-2"
                >
                  Discount Code
                </label>

                {appliedCoupon ? (
                  <div className="flex items-center justify-between px-4 py-2.5 bg-emerald-50/70 border border-emerald-200 rounded-lg text-xs">
                    <span className="font-mono font-semibold text-emerald-900">
                      {appliedCoupon.code} · {appliedCoupon.discountPercent}% discount applied
                    </span>
                    <button
                      type="button"
                      onClick={onClearCoupon}
                      className="text-xs font-medium text-emerald-800 hover:underline cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-2">
                    <input
                      id="checkout-promo-input"
                      type="text"
                      value={promoInput}
                      onChange={(e) => onPromoInputChange(e.target.value.toUpperCase())}
                      placeholder="Enter promo code (optional)"
                      className="flex-1 px-3.5 py-2.5 text-xs font-mono uppercase border border-slate-300 rounded-lg bg-white text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F172A]/20 focus-visible:border-[#0F172A]"
                    />
                    <button
                      type="button"
                      disabled={promoBusy}
                      onClick={onApplyPromo}
                      className="min-h-[40px] px-4 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {promoBusy ? 'Applying...' : 'Apply Code'}
                    </button>
                  </div>
                )}

                {promoError && (
                  <div role="alert" className="text-xs text-red-600 mt-1.5">
                    {promoError}
                  </div>
                )}
              </section>

              {/* Subtotal / Discount / Tax breakdown + Order Total Row */}
              <section aria-label="Order total summary" className="pt-2 border-t border-slate-200 space-y-2">
                {(discountUsd > 0 || (taxConfig.enabled && taxConfig.ratePercent > 0)) && (
                  <div className="space-y-1 text-xs pb-2 border-b border-slate-100">
                    <div className="flex items-center justify-between text-slate-500">
                      <span>Subtotal</span>
                      <span className="font-mono tabular-nums">{formatMoney(cartTotal, currency)}</span>
                    </div>
                    {discountUsd > 0 && appliedCoupon && (
                      <div className="flex items-center justify-between text-emerald-700 font-medium">
                        <span>
                          Discount ({appliedCoupon.code} · {appliedCoupon.discountPercent}%)
                        </span>
                        <span className="font-mono tabular-nums">-{formatMoney(discountUsd, currency)}</span>
                      </div>
                    )}
                    {taxConfig.enabled && taxConfig.ratePercent > 0 && (
                      <div className="flex items-center justify-between text-slate-500">
                        <span>
                          {taxConfig.label} ({taxConfig.ratePercent}%)
                        </span>
                        <span className="font-mono tabular-nums">{formatMoney(taxUsd, currency)}</span>
                      </div>
                    )}
                  </div>
                )}

                <div className="flex items-baseline justify-between pt-1 pb-3 border-b border-slate-200">
                  <span className="text-sm font-medium text-slate-700">Order Total</span>
                  <div className="text-right">
                    <span className="font-mono text-2xl font-bold text-[#0F172A] tabular-nums tracking-tight">
                      {currency === 'BDT'
                        ? `BDT ${bdtTotal.toLocaleString('en-US', {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })}`
                        : `${finalTotal.toLocaleString('en-US', {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })} USDT`}
                    </span>
                  </div>
                </div>
              </section>

              {/* Payment Method */}
              <section aria-label="Payment method" className="space-y-3">
                <h3 className="text-sm font-medium text-slate-700">Payment Method</h3>

                {!hasAnyPaymentOption && (
                  <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 leading-relaxed">
                    No payment gateway or bank/MFS account is configured yet. Add an account or configure PayLedger in Super Admin billing settings.
                  </div>
                )}

                {payledgerConfig.enabled && (
                  <div
                    role="radio"
                    aria-checked={paymentMethod === 'PAYLEDGER'}
                    tabIndex={0}
                    onClick={() => onPaymentMethodChange('PAYLEDGER')}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onPaymentMethodChange('PAYLEDGER');
                      }
                    }}
                    className={`rounded-xl p-4 transition-colors cursor-pointer bg-white ${
                      paymentMethod === 'PAYLEDGER'
                        ? 'border-2 border-[#0F172A]'
                        : 'border border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-4">
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-[#0F172A]">
                          Mobile Money &amp; Bank Transfer
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Pay via bKash, Nagad, Rocket, Upay or Bank
                          {paymentMethod === 'PAYLEDGER' && (
                            <span className="font-medium text-slate-700">
                              {' '}· Selected: {PAYLEDGER_PROVIDER_LABELS[payledgerProvider]}
                            </span>
                          )}
                        </p>

                        {/* Provider Brand Logos Row (clickable channel selection) */}
                        <div className="mt-3 flex items-center gap-3 flex-wrap">
                          {payledgerConfig.providers.includes('BKASH') && (
                            <button
                              type="button"
                              title="Select bKash"
                              aria-label="Pay via bKash"
                              aria-pressed={paymentMethod === 'PAYLEDGER' && payledgerProvider === 'BKASH'}
                              onClick={(e) => {
                                e.stopPropagation();
                                onPaymentMethodChange('PAYLEDGER');
                                onPayledgerProviderChange('BKASH');
                              }}
                              className={`inline-flex items-center justify-center pb-0.5 border-b-2 transition-colors cursor-pointer ${
                                paymentMethod === 'PAYLEDGER' && payledgerProvider === 'BKASH'
                                  ? 'border-[#0F172A]'
                                  : 'border-transparent hover:border-slate-300'
                              }`}
                            >
                              <svg viewBox="0 0 32 30" className="w-[24px] h-[22px]" aria-hidden="true">
                                <polygon points="3,3 17,12 11,18" fill="#E2136E" />
                                <polygon points="3,3 12,9 8.5,14" fill="#F04D92" />
                                <polygon points="11,18 17,12 22,15 14,22" fill="#CF105D" />
                                <polygon points="11,18 14,22 7,28" fill="#E2136E" />
                                <polygon points="7,28 14,22 12,25" fill="#9E0B46" />
                                <polygon points="17,12 23.5,11.5 22,15" fill="#E2136E" />
                                <polygon points="23.5,11.5 28.5,13 22.3,14.2" fill="#B50C4E" />
                                <polygon points="23.5,11.5 25.2,9.8 24.4,11.9" fill="#8E083C" />
                              </svg>
                            </button>
                          )}

                          {payledgerConfig.providers.includes('NAGAD') && (
                            <button
                              type="button"
                              title="Select Nagad"
                              aria-label="Pay via Nagad"
                              aria-pressed={paymentMethod === 'PAYLEDGER' && payledgerProvider === 'NAGAD'}
                              onClick={(e) => {
                                e.stopPropagation();
                                onPaymentMethodChange('PAYLEDGER');
                                onPayledgerProviderChange('NAGAD');
                              }}
                              className={`inline-flex items-center justify-center pb-0.5 border-b-2 transition-colors cursor-pointer ${
                                paymentMethod === 'PAYLEDGER' && payledgerProvider === 'NAGAD'
                                  ? 'border-[#0F172A]'
                                  : 'border-transparent hover:border-slate-300'
                              }`}
                            >
                              <svg viewBox="0 0 32 32" className="w-[22px] h-[22px]" aria-hidden="true">
                                <path
                                  d="M25.6 8.8A12.5 12.5 0 1 0 27.5 19a11 11 0 0 1-14.2 5.4A10.5 10.5 0 0 1 18.2 5.2c2.9.2 5.6 1.5 7.4 3.6z"
                                  fill="#F37021"
                                />
                                <path
                                  d="M23.5 11.2A9 9 0 1 0 24.8 18a7.6 7.6 0 0 1-10.2 3.1A7.4 7.4 0 0 1 17.8 8.3c2.2.1 4.2 1.2 5.7 2.9z"
                                  fill="#ED1C24"
                                />
                                <path
                                  d="M15.6 11.2c3-.8 6 .7 6.8 3.3.5 1.8-.3 3.7-1.9 4.7 1.1-1.3 1.2-3.1.2-4.3-1.1-1.3-3.1-1.6-4.7-.7-1.4.8-2.1 2.4-1.7 3.9-.9-1.2-1.1-2.9-.3-4.3.4-.8 1-1.4 1.6-1.6z"
                                  fill="#FDB913"
                                />
                                <circle cx="16.3" cy="15.7" r="2.2" fill="#F37021" />
                              </svg>
                            </button>
                          )}

                          {payledgerConfig.providers.includes('ROCKET') && (
                            <button
                              type="button"
                              title="Select Rocket"
                              aria-label="Pay via Rocket"
                              aria-pressed={paymentMethod === 'PAYLEDGER' && payledgerProvider === 'ROCKET'}
                              onClick={(e) => {
                                e.stopPropagation();
                                onPaymentMethodChange('PAYLEDGER');
                                onPayledgerProviderChange('ROCKET');
                              }}
                              className={`inline-flex items-center justify-center pb-0.5 border-b-2 transition-colors cursor-pointer ${
                                paymentMethod === 'PAYLEDGER' && payledgerProvider === 'ROCKET'
                                  ? 'border-[#0F172A]'
                                  : 'border-transparent hover:border-slate-300'
                              }`}
                            >
                              <svg viewBox="0 0 46 28" className="w-[34px] h-[21px]" aria-hidden="true">
                                <rect width="46" height="28" rx="2.5" fill="#8C3494" />
                                <path d="M27.5 4.2 39.5 4.2 34.5 10.8 32.5 8.5 28.8 10.6Z" fill="#FFFFFF" />
                                <text
                                  x="21"
                                  y="19.2"
                                  textAnchor="middle"
                                  fill="#FFFFFF"
                                  fontSize="11.5"
                                  fontWeight="700"
                                  fontFamily="'Noto Sans Bengali', 'Hind Siliguri', sans-serif"
                                >
                                  রকেট
                                </text>
                                <rect x="6" y="22.8" width="34" height="1.1" rx="0.55" fill="#FFFFFF" fillOpacity="0.85" />
                              </svg>
                            </button>
                          )}

                          {payledgerConfig.providers.includes('UPAY') && (
                            <button
                              type="button"
                              title="Select Upay"
                              aria-label="Pay via Upay"
                              aria-pressed={paymentMethod === 'PAYLEDGER' && payledgerProvider === 'UPAY'}
                              onClick={(e) => {
                                e.stopPropagation();
                                onPaymentMethodChange('PAYLEDGER');
                                onPayledgerProviderChange('UPAY');
                              }}
                              className={`inline-flex items-center justify-center pb-0.5 border-b-2 transition-colors cursor-pointer ${
                                paymentMethod === 'PAYLEDGER' && payledgerProvider === 'UPAY'
                                  ? 'border-[#0F172A]'
                                  : 'border-transparent hover:border-slate-300'
                              }`}
                            >
                              <svg viewBox="0 0 28 28" className="w-[22px] h-[22px]" aria-hidden="true">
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
                            </button>
                          )}

                          {(payledgerConfig.providers.includes('BANK') || paymentAccounts.length > 0) && (
                            <button
                              type="button"
                              title="Select Bank Transfer"
                              aria-pressed={
                                (paymentMethod === 'PAYLEDGER' && payledgerProvider === 'BANK') ||
                                (paymentAccounts.length > 0 && paymentMethod === 'MANUAL_BANK')
                              }
                              onClick={(e) => {
                                e.stopPropagation();
                                if (paymentAccounts.length > 0) {
                                  onPaymentMethodChange('MANUAL_BANK');
                                } else {
                                  onPaymentMethodChange('PAYLEDGER');
                                  onPayledgerProviderChange('BANK');
                                }
                              }}
                              className={`text-xs font-medium pb-0.5 border-b-2 transition-colors cursor-pointer ${
                                (paymentMethod === 'PAYLEDGER' && payledgerProvider === 'BANK') ||
                                (paymentAccounts.length > 0 && paymentMethod === 'MANUAL_BANK')
                                  ? 'text-[#0F172A] border-[#0F172A] font-semibold'
                                  : 'text-slate-500 border-transparent hover:text-slate-800 hover:border-slate-300'
                              }`}
                            >
                              + Bank
                            </button>
                          )}
                        </div>
                      </div>

                      <span
                        aria-hidden="true"
                        className={`w-5 h-5 rounded-full shrink-0 bg-white ${
                          paymentMethod === 'PAYLEDGER'
                            ? 'border-[5px] border-[#0F172A]'
                            : 'border-2 border-slate-300'
                        }`}
                      />
                    </div>
                  </div>
                )}

                {paymentAccounts.length > 0 && (
                  <div
                    role="radio"
                    aria-checked={paymentMethod === 'MANUAL_BANK'}
                    tabIndex={0}
                    onClick={() => onPaymentMethodChange('MANUAL_BANK')}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onPaymentMethodChange('MANUAL_BANK');
                      }
                    }}
                    className={`rounded-xl p-4 transition-colors cursor-pointer bg-white ${
                      paymentMethod === 'MANUAL_BANK'
                        ? 'border-2 border-[#0F172A]'
                        : 'border border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-4">
                      <div>
                        <div className="text-sm font-bold text-[#0F172A]">Direct Bank / Account Transfer</div>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Send to an official Dhroon account and enter your reference ID
                        </p>
                      </div>
                      <span
                        aria-hidden="true"
                        className={`w-5 h-5 rounded-full shrink-0 bg-white ${
                          paymentMethod === 'MANUAL_BANK'
                            ? 'border-[5px] border-[#0F172A]'
                            : 'border-2 border-slate-300'
                        }`}
                      />
                    </div>
                  </div>
                )}

                {paymentMethod === 'MANUAL_BANK' && paymentAccounts.length > 0 && (
                  <div className="space-y-4 pt-1">
                    <div className="space-y-2.5">
                      {paymentAccounts.map((acct) => {
                        const selected = selectedPaymentAccountId === acct.id;
                        return (
                          <div
                            key={acct.id}
                            onClick={() => onSelectPaymentAccountId(acct.id)}
                            className={`p-3.5 border rounded-xl cursor-pointer transition-colors ${
                              selected
                                ? 'border-[#0F172A] bg-slate-50/70'
                                : 'border-slate-200 bg-white hover:border-slate-300'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <input
                                  type="radio"
                                  name="paymentAccountId"
                                  checked={selected}
                                  onChange={() => onSelectPaymentAccountId(acct.id)}
                                  className="accent-[#0F172A]"
                                />
                                {acct.accountType === 'MOBILE_BANKING' ? (
                                  <Smartphone className="w-4 h-4 text-[#0F172A] shrink-0" />
                                ) : (
                                  <Building2 className="w-4 h-4 text-[#0F172A] shrink-0" />
                                )}
                                <span className="text-xs font-semibold text-slate-900 truncate">
                                  {acct.providerName}
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  copyValue(acct.id, acct.accountNumber);
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-[#0F172A] bg-white border border-slate-300 rounded-md hover:bg-slate-50 shrink-0 cursor-pointer"
                              >
                                {copiedId === acct.id ? (
                                  <>
                                    <Check className="w-3 h-3 text-emerald-600" />
                                    <span>Copied</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="w-3 h-3" />
                                    <span>Copy</span>
                                  </>
                                )}
                              </button>
                            </div>

                            <div className="mt-2 pl-6 space-y-1 text-xs">
                              <div className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
                                {acct.accountNumber}
                              </div>
                              <div className="text-slate-600">
                                Account Name: {acct.accountTitle}
                              </div>
                              {(acct.branchName || acct.routingNumber) && (
                                <div className="text-slate-500">
                                  {[
                                    acct.branchName ? `Branch: ${acct.branchName}` : null,
                                    acct.routingNumber ? `Routing: ${acct.routingNumber}` : null,
                                  ]
                                    .filter(Boolean)
                                    .join(' · ')}
                                </div>
                              )}
                              {acct.instructions && (
                                <div className="text-slate-700 pt-0.5">{acct.instructions}</div>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    <div>
                      <label
                        htmlFor="checkout-bank-ref"
                        className="block text-xs font-medium text-slate-700 mb-1.5"
                      >
                        Transaction ID / Bank Reference Number
                      </label>
                      <input
                        id="checkout-bank-ref"
                        type="text"
                        required
                        value={bankReference}
                        onChange={(e) => onBankReferenceChange(e.target.value)}
                        placeholder="e.g. BKASH-9X42K1 or EFT-DBBL-9041"
                        className="w-full px-3.5 py-2.5 text-xs font-mono border border-slate-300 rounded-lg bg-white text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F172A]/20 focus-visible:border-[#0F172A]"
                      />
                      <p className="text-xs text-slate-500 mt-1.5">
                        Once you submit, Super Admin verifies your reference and activates your license immediately.
                      </p>
                    </div>
                  </div>
                )}
              </section>

              {checkoutError && (
                <div
                  role="alert"
                  className="p-3.5 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 flex items-start gap-2"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{checkoutError}</span>
                </div>
              )}

              {/* Primary Pay Now CTA (exact reference style) */}
              <div className="pt-1">
                {!user ? (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onNavigateLoginForCheckout();
                    }}
                    className="w-full min-h-[48px] py-3 px-5 text-sm font-bold tracking-wide uppercase text-white bg-[#D81167] rounded-lg hover:bg-[#B90D56] transition-colors cursor-pointer"
                  >
                    Sign In to Pay{' '}
                    {currency === 'BDT'
                      ? `BDT ${bdtTotal.toLocaleString('en-US', {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}`
                      : `${finalTotal.toLocaleString('en-US', {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })} USDT`}
                  </button>
                ) : (
                  <button
                    type="submit"
                    disabled={checkoutBusy || !hasAnyPaymentOption}
                    className="w-full min-h-[48px] py-3 px-5 text-sm font-bold tracking-wide uppercase text-white bg-[#D81167] rounded-lg hover:bg-[#B90D56] disabled:opacity-50 transition-colors cursor-pointer"
                  >
                    {checkoutBusy
                      ? 'Processing Payment...'
                      : `PAY ${
                          currency === 'BDT'
                            ? `BDT ${bdtTotal.toLocaleString('en-US', {
                                minimumFractionDigits: 2,
                                maximumFractionDigits: 2,
                              })}`
                            : `${finalTotal.toLocaleString('en-US', {
                                minimumFractionDigits: 2,
                                maximumFractionDigits: 2,
                              })} USDT`
                        } NOW`}
                  </button>
                )}
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
