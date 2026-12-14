import React, { useEffect, useState } from 'react';
import { Building2, Check, Copy, Download, FileText, Lock, Printer, Smartphone, Tag, Trash2 } from 'lucide-react';
import { formatMoney, type CurrencyCode } from '../../utils/currency';
import { ADMIN_UI } from './constants';
import type {
  AdminPermission,
  DiscountCoupon,
  Order,
  PayledgerPublicStatus,
  PaymentAccount,
  PaymentAccountType,
  RefundRequest,
  TaxConfig,
} from '../../types';

interface ApprovalsLicensesTabProps {
  orders: Order[];
  refundRequests: RefundRequest[];
  coupons: DiscountCoupon[];
  currency: CurrencyCode;
  hasPermission: (perm: AdminPermission) => boolean;
  onSelectInvoice: (order: Order) => void;
  onOrderDecision: (orderId: string, decision: 'APPROVE' | 'REJECT') => void;
  onRefundDecision: (refundId: string, decision: 'APPROVE' | 'REJECT') => void;
  reportMonth: string;
  availableMonths: string[];
  onReportMonthChange: (month: string) => void;
  onExportReconciliationCsv: () => void;
  onOpenReconciliationModal: () => void;
  reportGrossSubtotal: number;
  reportDiscounts: number;
  reportTaxCollected: number;
  reportRefundedTotal: number;
  reportNetRevenue: number;
  methodBreakdown: Array<{ method: string; count: number; total: number }>;
  couponForm: { code: string; discountPercent: number; maxUses: string };
  onCouponFormChange: React.Dispatch<
    React.SetStateAction<{ code: string; discountPercent: number; maxUses: string }>
  >;
  onCreateCoupon: (e: React.FormEvent) => void;
  onToggleCoupon: (couponId: string, active: boolean) => void;
  onDeleteCoupon: (couponId: string) => void;
  taxForm: TaxConfig;
  onTaxFormChange: React.Dispatch<React.SetStateAction<TaxConfig>>;
  onSaveTaxConfig: (e: React.FormEvent) => void;
  paymentAccounts: PaymentAccount[];
  payledgerStatus?: PayledgerPublicStatus;
  primaryDomain?: string;
  paymentAccountForm: {
    accountType: PaymentAccountType;
    providerName: string;
    accountTitle: string;
    accountNumber: string;
    branchName: string;
    routingNumber: string;
    instructions: string;
  };
  onPaymentAccountFormChange: React.Dispatch<
    React.SetStateAction<{
      accountType: PaymentAccountType;
      providerName: string;
      accountTitle: string;
      accountNumber: string;
      branchName: string;
      routingNumber: string;
      instructions: string;
    }>
  >;
  onCreatePaymentAccount: (e: React.FormEvent) => void;
  onTogglePaymentAccount: (accountId: string, active: boolean) => void;
  onDeletePaymentAccount: (accountId: string) => void;
  preferredSubTab?: 'APPROVALS' | 'BANK_ACCOUNTS' | 'REVENUE' | 'PROMOS_TAX';
}

type CommerceSubTab = 'APPROVALS' | 'BANK_ACCOUNTS' | 'REVENUE' | 'PROMOS_TAX';

export const ApprovalsLicensesTab: React.FC<ApprovalsLicensesTabProps> = ({
  orders,
  refundRequests,
  coupons,
  currency,
  hasPermission,
  onSelectInvoice,
  onOrderDecision,
  onRefundDecision,
  reportMonth,
  availableMonths,
  onReportMonthChange,
  onExportReconciliationCsv,
  onOpenReconciliationModal,
  reportGrossSubtotal,
  reportDiscounts,
  reportTaxCollected,
  reportRefundedTotal,
  reportNetRevenue,
  methodBreakdown,
  couponForm,
  onCouponFormChange,
  onCreateCoupon,
  onToggleCoupon,
  onDeleteCoupon,
  taxForm,
  onTaxFormChange,
  onSaveTaxConfig,
  paymentAccounts,
  payledgerStatus,
  primaryDomain,
  paymentAccountForm,
  onPaymentAccountFormChange,
  onCreatePaymentAccount,
  onTogglePaymentAccount,
  onDeletePaymentAccount,
  preferredSubTab,
}) => {
  const [subTab, setSubTab] = useState<CommerceSubTab>(() =>
    preferredSubTab ??
    (!hasPermission('orders:verify') && !hasPermission('refunds:decide') && hasPermission('catalog:manage')
      ? 'PROMOS_TAX'
      : 'APPROVALS'),
  );
  const [orderFilter, setOrderFilter] = useState<'ALL' | 'PENDING_VERIFICATION'>('ALL');
  const [copiedWebhook, setCopiedWebhook] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<{ type: 'account' | 'coupon'; id: string } | null>(null);

  useEffect(() => {
    if (preferredSubTab) {
      setSubTab(preferredSubTab);
    }
  }, [preferredSubTab]);

  const canVerifyOrders = hasPermission('orders:verify');
  const canDecideRefunds = hasPermission('refunds:decide');
  const canManagePromos = canVerifyOrders || hasPermission('catalog:manage');
  const canEditTax = canVerifyOrders || hasPermission('system:settings');
  const canManagePaymentAccounts = canVerifyOrders || canEditTax;

  const pendingOrdersCount = orders.filter((o) => o.status === 'PENDING_VERIFICATION').length;
  const pendingRefundsCount = refundRequests.filter((r) => r.status === 'PENDING').length;
  const visibleOrders =
    orderFilter === 'PENDING_VERIFICATION'
      ? orders.filter((o) => o.status === 'PENDING_VERIFICATION')
      : orders;

  return (
    <div className="space-y-5">
      <div className={ADMIN_UI.subTabTrack}>
        <button
          type="button"
          onClick={() => setSubTab('APPROVALS')}
          className={ADMIN_UI.subTabBtn(subTab === 'APPROVALS')}
        >
          Approvals & Refunds{pendingOrdersCount + pendingRefundsCount > 0 ? ` (${pendingOrdersCount + pendingRefundsCount})` : ''}
        </button>
        <button
          type="button"
          onClick={() => setSubTab('BANK_ACCOUNTS')}
          className={ADMIN_UI.subTabBtn(subTab === 'BANK_ACCOUNTS')}
        >
          Bank & MFS Accounts ({paymentAccounts.filter((a) => a.active).length})
        </button>
        <button
          type="button"
          onClick={() => setSubTab('REVENUE')}
          className={ADMIN_UI.subTabBtn(subTab === 'REVENUE')}
        >
          Revenue & Reconciliation
        </button>
        <button
          type="button"
          onClick={() => setSubTab('PROMOS_TAX')}
          className={ADMIN_UI.subTabBtn(subTab === 'PROMOS_TAX')}
        >
          Promo Codes & VAT ({coupons.length})
        </button>
      </div>

      {subTab === 'APPROVALS' && (
        <div className="space-y-6">
          {!canVerifyOrders && !canDecideRefunds && (
            <div className={ADMIN_UI.readOnlyBanner}>
              <Lock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <span>Read-only access: your role does not include bank transfer verification or refund approval permissions.</span>
            </div>
          )}

          <div className={`${ADMIN_UI.card} overflow-hidden`}>
            <div className={ADMIN_UI.cardHeader}>
              <div>
                <h2 className={ADMIN_UI.sectionTitle}>Orders & Bank Transfer Verification</h2>
                <p className={ADMIN_UI.sectionDesc}>
                  Verify manual bank references before issuing licenses or inspect completed invoices.
                </p>
              </div>
              <div className={ADMIN_UI.subTabTrack}>
                <button
                  type="button"
                  onClick={() => setOrderFilter('ALL')}
                  className={ADMIN_UI.subTabBtn(orderFilter === 'ALL')}
                >
                  All ({orders.length})
                </button>
                <button
                  type="button"
                  onClick={() => setOrderFilter('PENDING_VERIFICATION')}
                  className={ADMIN_UI.subTabBtn(orderFilter === 'PENDING_VERIFICATION')}
                >
                  Pending ({pendingOrdersCount})
                </button>
              </div>
            </div>
            <div className={ADMIN_UI.dividerList}>
              {visibleOrders.length === 0 ? (
                <div className="p-8 text-center text-slate-500">No orders match the current filter.</div>
              ) : (
                visibleOrders.map((ord) => (
                  <div key={ord.id} className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/60 transition-colors">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-semibold text-slate-900">{ord.orderNumber}</span>
                        <span className="text-slate-300" aria-hidden="true">·</span>
                        <span
                          className={`font-mono font-medium ${
                            ord.status === 'CONFIRMED'
                              ? 'text-emerald-700'
                              : ord.status === 'PENDING_VERIFICATION'
                              ? 'text-amber-700'
                              : 'text-red-700'
                          }`}
                        >
                          {ord.status}
                        </span>
                      </div>
                      <div className="text-slate-500 mt-0.5">
                        {ord.items.map((it) => it.commercialSnapshot.productName).join(', ')} · {ord.paymentMethod}
                        {ord.paymentAccountLabel ? ` · Paid to: ${ord.paymentAccountLabel}` : ''}
                        {ord.payledgerInvoiceRef || ord.payledgerInvoiceId
                          ? ` · Invoice: ${ord.payledgerInvoiceRef || ord.payledgerInvoiceId}`
                          : ''}
                        {ord.payledgerTxId ? ` · Tx: ${ord.payledgerTxId}` : ''}
                        {ord.bankReference ? ` · Ref: ${ord.bankReference}` : ''}
                        {ord.discountCode ? ` · Promo: ${ord.discountCode}` : ''}
                        {ord.taxUsd && ord.taxUsd > 0 ? ` · ${ord.taxLabel ?? 'Tax'}: ${formatMoney(ord.taxUsd, currency)}` : ''}
                      </div>
                      {ord.payledgerRejectionReason && (
                        <div className="text-red-700 mt-0.5">{ord.payledgerRejectionReason}</div>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="font-mono font-semibold text-slate-900 tabular-nums mr-1">
                        {formatMoney(ord.totalUsd, currency)}
                      </span>
                      <button
                        type="button"
                        onClick={() => onSelectInvoice(ord)}
                        className={ADMIN_UI.btnSecondary}
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>Invoice</span>
                      </button>
                      {ord.status === 'PENDING_VERIFICATION' && canVerifyOrders && (
                        <>
                          <button
                            type="button"
                            onClick={() => onOrderDecision(ord.id, 'APPROVE')}
                            className={ADMIN_UI.btnPositive}
                          >
                            Verify & Issue License
                          </button>
                          <button
                            type="button"
                            onClick={() => onOrderDecision(ord.id, 'REJECT')}
                            className={ADMIN_UI.btnDangerOutline}
                          >
                            Reject
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {refundRequests.length > 0 && (
            <div className={`${ADMIN_UI.card} overflow-hidden`}>
              <div className={ADMIN_UI.cardHeader}>
                <h2 className={ADMIN_UI.sectionTitle}>Refund Requests</h2>
                <span className="font-mono text-xs text-slate-500 tabular-nums">{refundRequests.length} total</span>
              </div>
              <div className={ADMIN_UI.dividerList}>
                {refundRequests.map((r) => (
                  <div key={r.id} className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <span className="font-mono font-medium text-slate-900">{r.orderNumber}</span> · {r.productName} (
                      <span className="font-mono tabular-nums">{formatMoney(r.amountUsd, currency)}</span>) —{' '}
                      <span className="text-slate-600">{r.reason}</span>
                    </div>
                    <div className="flex items-center gap-2.5 shrink-0">
                      <span className="font-mono text-slate-600">{r.status}</span>
                      {r.status === 'PENDING' && canDecideRefunds && (
                        <>
                          <button
                            type="button"
                            onClick={() => onRefundDecision(r.id, 'APPROVE')}
                            className={ADMIN_UI.btnPrimary}
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => onRefundDecision(r.id, 'REJECT')}
                            className={ADMIN_UI.btnDangerOutline}
                          >
                            Reject
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {subTab === 'BANK_ACCOUNTS' && (
        <div className="space-y-6">
          <div className={`${ADMIN_UI.card} p-5 flex flex-col md:flex-row md:items-center justify-between gap-4`}>
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className={ADMIN_UI.sectionTitle}>PayLedger Automated Gateway</h2>
                <span
                  className={`font-mono text-[11px] font-medium px-2 py-0.5 rounded ${
                    payledgerStatus?.enabled ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'
                  }`}
                >
                  API Key: {payledgerStatus?.enabled ? 'Configured' : 'Not Set'}
                </span>
                <span
                  className={`font-mono text-[11px] font-medium px-2 py-0.5 rounded ${
                    payledgerStatus?.webhookConfigured ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'
                  }`}
                >
                  Webhook Secret: {payledgerStatus?.webhookConfigured ? 'Configured' : 'Not Set'}
                </span>
              </div>
              <p className={ADMIN_UI.sectionDesc}>
                Configure <span className="font-mono">PAYLEDGER_API_KEY</span> and{' '}
                <span className="font-mono">PAYLEDGER_WEBHOOK_SECRET</span> in your server{' '}
                <span className="font-mono">.env</span>, and register this Webhook URL in{' '}
                <span className="font-mono">{payledgerStatus?.baseUrl || 'https://payment.dhroon.xyz'}</span>:
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <code className="px-3 py-1.5 text-[11px] font-mono bg-slate-50 border border-slate-200 rounded-lg text-slate-800 max-w-full overflow-x-auto">
                {`https://${(primaryDomain || 'dhroon.digital').replace(/^https?:\/\//i, '').replace(/\/+$/, '')}${payledgerStatus?.webhookPath || '/api/v1/webhooks/payledger'}`}
              </code>
              <button
                type="button"
                onClick={() => {
                  const url = `https://${(primaryDomain || 'dhroon.digital').replace(/^https?:\/\//i, '').replace(/\/+$/, '')}${payledgerStatus?.webhookPath || '/api/v1/webhooks/payledger'}`;
                  if (navigator.clipboard?.writeText) {
                    navigator.clipboard
                      .writeText(url)
                      .then(() => {
                        setCopiedWebhook(true);
                        setTimeout(() => setCopiedWebhook(false), 2000);
                      })
                      .catch(() => {});
                  }
                }}
                className={ADMIN_UI.btnSecondary}
              >
                {copiedWebhook ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedWebhook ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className={`${ADMIN_UI.card} p-6 lg:col-span-5 space-y-4`}>
            <div>
              <h2 className={ADMIN_UI.sectionTitle}>Add Bank or Mobile Banking Account</h2>
              <p className={ADMIN_UI.sectionDesc}>
                Active accounts added here appear directly on dhroon.digital checkout for DhroonPOS & software payments.
              </p>
            </div>

            {canManagePaymentAccounts ? (
              <form onSubmit={onCreatePaymentAccount} className="space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => onPaymentAccountFormChange((p) => ({ ...p, accountType: 'BANK' }))}
                    className={`py-2 px-3 rounded-lg border font-medium flex items-center justify-center gap-1.5 cursor-pointer ${
                      paymentAccountForm.accountType === 'BANK'
                        ? 'border-slate-900 bg-slate-900 text-white'
                        : 'border-slate-300 text-slate-700 bg-white'
                    }`}
                  >
                    <Building2 className="w-3.5 h-3.5" />
                    <span>Bank Account</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onPaymentAccountFormChange((p) => ({ ...p, accountType: 'MOBILE_BANKING' }))}
                    className={`py-2 px-3 rounded-lg border font-medium flex items-center justify-center gap-1.5 cursor-pointer ${
                      paymentAccountForm.accountType === 'MOBILE_BANKING'
                        ? 'border-slate-900 bg-slate-900 text-white'
                        : 'border-slate-300 text-slate-700 bg-white'
                    }`}
                  >
                    <Smartphone className="w-3.5 h-3.5" />
                    <span>bKash / Nagad / Rocket</span>
                  </button>
                </div>

                <div>
                  <label className="block font-medium text-slate-600 mb-1">
                    {paymentAccountForm.accountType === 'BANK' ? 'Bank Name' : 'Mobile Wallet Provider'}
                  </label>
                  <input
                    type="text"
                    required
                    value={paymentAccountForm.providerName}
                    onChange={(e) => onPaymentAccountFormChange((p) => ({ ...p, providerName: e.target.value }))}
                    placeholder={paymentAccountForm.accountType === 'BANK' ? 'e.g. Dutch-Bangla Bank PLC' : 'e.g. bKash Merchant / Nagad'}
                    className={ADMIN_UI.input}
                  />
                </div>

                <div>
                  <label className="block font-medium text-slate-600 mb-1">Account Holder / Merchant Name</label>
                  <input
                    type="text"
                    required
                    value={paymentAccountForm.accountTitle}
                    onChange={(e) => onPaymentAccountFormChange((p) => ({ ...p, accountTitle: e.target.value }))}
                    placeholder="e.g. Dhroon Digital Ltd"
                    className={ADMIN_UI.input}
                  />
                </div>

                <div>
                  <label className="block font-medium text-slate-600 mb-1">
                    {paymentAccountForm.accountType === 'BANK' ? 'Bank Account Number' : 'MFS / Wallet Number'}
                  </label>
                  <input
                    type="text"
                    required
                    value={paymentAccountForm.accountNumber}
                    onChange={(e) => onPaymentAccountFormChange((p) => ({ ...p, accountNumber: e.target.value }))}
                    placeholder={paymentAccountForm.accountType === 'BANK' ? 'e.g. 1011100023456' : 'e.g. 017XXXXXXXX'}
                    className={`${ADMIN_UI.input} font-mono`}
                  />
                </div>

                {paymentAccountForm.accountType === 'BANK' && (
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block font-medium text-slate-600 mb-1">Branch (Optional)</label>
                      <input
                        type="text"
                        value={paymentAccountForm.branchName}
                        onChange={(e) => onPaymentAccountFormChange((p) => ({ ...p, branchName: e.target.value }))}
                        placeholder="e.g. Gulshan Branch"
                        className={ADMIN_UI.input}
                      />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-600 mb-1">Routing No. (Optional)</label>
                      <input
                        type="text"
                        value={paymentAccountForm.routingNumber}
                        onChange={(e) => onPaymentAccountFormChange((p) => ({ ...p, routingNumber: e.target.value }))}
                        placeholder="e.g. 090261725"
                        className={`${ADMIN_UI.input} font-mono`}
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label className="block font-medium text-slate-600 mb-1">Checkout Instructions (Optional)</label>
                  <input
                    type="text"
                    value={paymentAccountForm.instructions}
                    onChange={(e) => onPaymentAccountFormChange((p) => ({ ...p, instructions: e.target.value }))}
                    placeholder="e.g. Send Money / Payment and submit Transaction ID"
                    className={ADMIN_UI.input}
                  />
                </div>

                <button type="submit" className={`${ADMIN_UI.btnPrimary} w-full`}>
                  Add Payment Account to Checkout
                </button>
              </form>
            ) : (
              <div className={ADMIN_UI.readOnlyBanner}>
                <Lock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                <span>Read-only: requires order verification or system settings permission.</span>
              </div>
            )}
          </div>

          <div className={`${ADMIN_UI.card} lg:col-span-7 overflow-hidden`}>
            <div className={ADMIN_UI.cardHeader}>
              <div>
                <h2 className={ADMIN_UI.sectionTitle}>Configured Payment Accounts</h2>
                <p className={ADMIN_UI.sectionDesc}>
                  Only ACTIVE accounts are displayed to customers at dhroon.digital checkout.
                </p>
              </div>
              <span className="font-mono text-xs text-slate-500 tabular-nums">
                {paymentAccounts.filter((a) => a.active).length} active / {paymentAccounts.length} total
              </span>
            </div>
            <div className={ADMIN_UI.dividerList}>
              {paymentAccounts.length === 0 ? (
                <div className="p-8 text-center text-slate-500">
                  No bank or mobile banking accounts added yet. Add one on the left to start accepting payments on dhroon.digital.
                </div>
              ) : (
                paymentAccounts.map((acct) => (
                  <div key={acct.id} className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-slate-900">{acct.providerName}</span>
                        <span className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">
                          {acct.accountType === 'MOBILE_BANKING' ? 'MFS' : 'BANK'}
                        </span>
                        <span className={`font-mono text-[11px] font-medium ${acct.active ? 'text-emerald-700' : 'text-amber-700'}`}>
                          {acct.active ? 'ACTIVE' : 'PAUSED'}
                        </span>
                      </div>
                      <div className="font-mono text-xs text-slate-900">
                        {acct.accountNumber} · <span className="font-sans text-slate-600">{acct.accountTitle}</span>
                      </div>
                      {(acct.branchName || acct.routingNumber || acct.instructions) && (
                        <div className="text-[11px] text-slate-500">
                          {[acct.branchName ? `Branch: ${acct.branchName}` : null, acct.routingNumber ? `Routing: ${acct.routingNumber}` : null, acct.instructions]
                            .filter(Boolean)
                            .join(' · ')}
                        </div>
                      )}
                    </div>
                    {canManagePaymentAccounts && (
                      <div className="flex items-center gap-3 shrink-0">
                        <button
                          type="button"
                          onClick={() => onTogglePaymentAccount(acct.id, !acct.active)}
                          className="text-slate-700 font-medium hover:text-slate-900 underline cursor-pointer"
                        >
                          {acct.active ? 'Pause' : 'Activate'}
                        </button>
                        {confirmDelete?.type === 'account' && confirmDelete.id === acct.id ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setConfirmDelete(null);
                                onDeletePaymentAccount(acct.id);
                              }}
                              className="px-2 py-0.5 text-[11px] font-medium text-white bg-red-600 rounded hover:bg-red-700 cursor-pointer"
                            >
                              Confirm
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDelete(null)}
                              className="text-slate-600 hover:underline cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDelete({ type: 'account', id: acct.id })}
                            className="text-red-700 hover:text-red-800 cursor-pointer"
                            aria-label={`Delete ${acct.providerName}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
          </div>
        </div>
      )}

      {subTab === 'REVENUE' && (
        <div className={`${ADMIN_UI.card} p-6 space-y-5`}>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className={ADMIN_UI.sectionTitle}>Monthly Revenue & Payment Reconciliation</h2>
              <p className={ADMIN_UI.sectionDesc}>
                Reconcile confirmed orders, promo discounts, collected Tax/VAT, and refunds by month.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <select
                aria-label="Filter report month"
                value={reportMonth}
                onChange={(e) => onReportMonthChange(e.target.value)}
                className={`${ADMIN_UI.select} font-mono`}
              >
                <option value="ALL">All Months</option>
                {availableMonths.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={onExportReconciliationCsv}
                className={ADMIN_UI.btnSecondary}
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export CSV</span>
              </button>
              <button
                type="button"
                onClick={onOpenReconciliationModal}
                className={ADMIN_UI.btnPrimary}
              >
                <Printer className="w-3.5 h-3.5" />
                <span>PDF Report</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-5 border border-slate-200 rounded-lg divide-y sm:divide-y-0 sm:divide-x divide-slate-200 bg-slate-50/50 text-xs overflow-hidden">
            <div className="p-4">
              <div className="text-slate-500">Gross Sales</div>
              <div className="font-mono text-base font-semibold text-slate-900 mt-1 tabular-nums">
                {formatMoney(reportGrossSubtotal, currency)}
              </div>
            </div>
            <div className="p-4">
              <div className="text-slate-500">Discounts</div>
              <div className="font-mono text-base font-semibold text-emerald-700 mt-1 tabular-nums">
                -{formatMoney(reportDiscounts, currency)}
              </div>
            </div>
            <div className="p-4">
              <div className="text-slate-500">Tax / VAT</div>
              <div className="font-mono text-base font-semibold text-slate-900 mt-1 tabular-nums">
                {formatMoney(reportTaxCollected, currency)}
              </div>
            </div>
            <div className="p-4">
              <div className="text-slate-500">Refunded</div>
              <div className="font-mono text-base font-semibold text-red-700 mt-1 tabular-nums">
                -{formatMoney(reportRefundedTotal, currency)}
              </div>
            </div>
            <div className="p-4 bg-white col-span-2 lg:col-span-1">
              <div className="text-slate-900 font-medium">Net Settled</div>
              <div className="font-mono text-base font-semibold text-slate-900 mt-1 tabular-nums">
                {formatMoney(reportNetRevenue, currency)}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border border-slate-200 rounded-lg divide-y sm:divide-y-0 sm:divide-x divide-slate-200 text-xs overflow-hidden">
            {methodBreakdown.map((mb) => (
              <div key={mb.method} className="px-4 py-3 flex items-center justify-between">
                <div>
                  <div className="font-mono font-medium text-slate-900">{mb.method}</div>
                  <div className="text-slate-500 mt-0.5 tabular-nums">{mb.count} confirmed order{mb.count === 1 ? '' : 's'}</div>
                </div>
                <div className="font-mono font-semibold text-slate-900 tabular-nums">{formatMoney(mb.total, currency)}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {subTab === 'PROMOS_TAX' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className={`${ADMIN_UI.card} p-6 space-y-5`}>
            <div className="flex items-center gap-2">
              <Tag className="w-4 h-4 text-slate-700" />
              <h2 className={ADMIN_UI.sectionTitle}>Discount Promo Codes</h2>
            </div>

            {canManagePromos ? (
              <form onSubmit={onCreateCoupon} className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 text-xs">
                <input
                  type="text"
                  required
                  placeholder="Code (e.g. SAVE20)"
                  value={couponForm.code}
                  onChange={(e) => onCouponFormChange((p) => ({ ...p, code: e.target.value.toUpperCase() }))}
                  className={`${ADMIN_UI.input} sm:col-span-2 font-mono uppercase`}
                />
                <input
                  type="number"
                  min={1}
                  max={90}
                  required
                  placeholder="% Off"
                  value={couponForm.discountPercent}
                  onChange={(e) => onCouponFormChange((p) => ({ ...p, discountPercent: Number(e.target.value) }))}
                  className={`${ADMIN_UI.input} font-mono`}
                />
                <input
                  type="number"
                  min={1}
                  placeholder="Max uses"
                  value={couponForm.maxUses}
                  onChange={(e) => onCouponFormChange((p) => ({ ...p, maxUses: e.target.value }))}
                  className={`${ADMIN_UI.input} font-mono`}
                />
                <button
                  type="submit"
                  className={`${ADMIN_UI.btnPrimary} sm:col-span-4`}
                >
                  Create Promo Code
                </button>
              </form>
            ) : (
              <div className={ADMIN_UI.readOnlyBanner}>
                <Lock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                <span>Read-only: requires order verification or catalog management access.</span>
              </div>
            )}

            <div className={ADMIN_UI.dividerList}>
              {coupons.length === 0 ? (
                <div className="py-3 text-slate-500">No promo codes created yet.</div>
              ) : (
                coupons.map((c) => (
                  <div key={c.id} className="py-3 flex items-center justify-between gap-2">
                    <div>
                      <span className="font-mono font-semibold text-slate-900">{c.code}</span>{' '}
                      <span className="text-emerald-700 font-mono">-{c.discountPercent}%</span>
                      <div className="text-slate-500 mt-0.5 tabular-nums">
                        Used {c.usedCount}
                        {c.maxUses ? ` / ${c.maxUses}` : ' times'} ·{' '}
                        <span className={c.active ? 'text-emerald-700' : 'text-amber-700'}>
                          {c.active ? 'ACTIVE' : 'PAUSED'}
                        </span>
                      </div>
                    </div>
                    {canManagePromos && (
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => onToggleCoupon(c.id, !c.active)}
                          className="text-slate-700 font-medium hover:text-slate-900 underline cursor-pointer"
                        >
                          {c.active ? 'Pause' : 'Activate'}
                        </button>
                        {confirmDelete?.type === 'coupon' && confirmDelete.id === c.id ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setConfirmDelete(null);
                                onDeleteCoupon(c.id);
                              }}
                              className="px-2 py-0.5 text-[11px] font-medium text-white bg-red-600 rounded hover:bg-red-700 cursor-pointer"
                            >
                              Confirm
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDelete(null)}
                              className="text-slate-600 hover:underline cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDelete({ type: 'coupon', id: c.id })}
                            className="text-red-700 hover:text-red-800 cursor-pointer"
                            aria-label={`Delete ${c.code}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>

          <div className={`${ADMIN_UI.card} p-6 space-y-5`}>
            <div>
              <h2 className={ADMIN_UI.sectionTitle}>Tax / VAT Checkout Settings</h2>
              <p className={ADMIN_UI.sectionDesc}>
                Applied automatically at checkout and printed on customer tax invoices.
              </p>
            </div>

            <form onSubmit={onSaveTaxConfig} className="space-y-3.5 text-xs">
              <label className="flex items-center justify-between py-2.5 px-3.5 bg-slate-50 border border-slate-200 rounded-lg cursor-pointer">
                <span className="font-medium text-slate-900">Enable Tax / VAT on Checkout</span>
                <input
                  type="checkbox"
                  disabled={!canEditTax}
                  checked={taxForm.enabled}
                  onChange={(e) => onTaxFormChange((p) => ({ ...p, enabled: e.target.checked }))}
                />
              </label>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-600 mb-1.5">Tax Label</label>
                  <input
                    type="text"
                    required
                    disabled={!canEditTax}
                    value={taxForm.label}
                    onChange={(e) => onTaxFormChange((p) => ({ ...p, label: e.target.value }))}
                    placeholder="VAT / GST / Tax"
                    className={ADMIN_UI.input}
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-600 mb-1.5">Rate (%)</label>
                  <input
                    type="number"
                    min={0}
                    max={50}
                    step="0.1"
                    required
                    disabled={!canEditTax}
                    value={taxForm.ratePercent}
                    onChange={(e) => onTaxFormChange((p) => ({ ...p, ratePercent: Number(e.target.value) }))}
                    className={`${ADMIN_UI.input} font-mono`}
                  />
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-600 mb-1.5">Tax / VAT Registration Number (Optional)</label>
                <input
                  type="text"
                  disabled={!canEditTax}
                  value={taxForm.registrationNumber ?? ''}
                  onChange={(e) => onTaxFormChange((p) => ({ ...p, registrationNumber: e.target.value }))}
                  placeholder="e.g. BIN-004819201-0102"
                  className={`${ADMIN_UI.input} font-mono`}
                />
              </div>

              {canEditTax && (
                <button
                  type="submit"
                  className={`${ADMIN_UI.btnPrimary} w-full`}
                >
                  Save Tax / VAT Settings
                </button>
              )}
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
