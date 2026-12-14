import React from 'react';
import { Download, ExternalLink, FileText, RefreshCw } from 'lucide-react';
import { formatMoney, type CurrencyCode } from '../../utils/currency';
import type { Order, RefundRequest, SoftwareProduct, SoftwareSubscription } from '../../types';

interface SubscriptionsOrdersTabProps {
  products: SoftwareProduct[];
  subscriptions: SoftwareSubscription[];
  orders: Order[];
  refunds: RefundRequest[];
  currency: CurrencyCode;
  onToggleAutoRenew: (subId: string) => void;
  onPlanChange: (subId: string, targetPackageId: string) => void;
  onCheckOrderStatus: (orderId: string) => void;
  onOpenPayledgerModal: (order: Order) => void;
  onOpenPayledgerPopup: (order: Order) => void;
  onSelectInvoice: (order: Order) => void;
  onOpenRefundModal: (order: Order) => void;
}

export const SubscriptionsOrdersTab: React.FC<SubscriptionsOrdersTabProps> = ({
  products,
  subscriptions,
  orders,
  refunds,
  currency,
  onToggleAutoRenew,
  onPlanChange,
  onCheckOrderStatus,
  onOpenPayledgerModal,
  onOpenPayledgerPopup,
  onSelectInvoice,
  onOpenRefundModal,
}) => {
  return (
    <div className="space-y-6">
      {subscriptions.length === 0 ? (
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-8 text-center text-xs text-[#64748B]">
          You do not have an active software plan yet. Visit the store catalog to choose a software plan.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {subscriptions.map((sub) => {
            const prod = products.find((p) => p.id === sub.productId);
            return (
              <div key={sub.id} className="bg-white border border-[#E2E8F0] rounded-xl p-5 flex flex-col justify-between gap-4">
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="text-sm font-semibold text-[#0F172A]">{sub.productName}</div>
                      <div className="text-xs text-[#64748B] mt-0.5">
                        {sub.packageName} · {sub.billingType}
                      </div>
                    </div>
                    <span
                      className={`font-mono text-xs font-semibold ${
                        sub.status === 'ACTIVE'
                          ? 'text-[#16A34A]'
                          : sub.status === 'REFUNDED' || sub.status === 'SUSPENDED'
                          ? 'text-[#DC2626]'
                          : 'text-[#D97706]'
                      }`}
                    >
                      {sub.status}
                    </span>
                  </div>

                  <div className="mt-3 p-3 bg-slate-50 border border-[#E2E8F0] rounded-lg text-xs text-[#334155] font-mono tabular-nums">
                    {formatMoney(sub.purchasedSnapshot.priceUsd, currency, { compactDecimals: true })} ·{' '}
                    {sub.purchasedSnapshot.deviceLimit} PCs ·{' '}
                    {sub.purchasedSnapshot.offlineGraceDays}d offline grace
                  </div>

                  {sub.scheduledDowngradePackageName && (
                    <div className="mt-2 text-xs text-[#D97706]">
                      Next cycle downgrade scheduled: {sub.scheduledDowngradePackageName}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#E2E8F0] text-xs">
                  {sub.billingType === 'LIFETIME' ? (
                    <span className="text-[#64748B]">
                      Perpetual license · Free updates until{' '}
                      {sub.updateEntitlementUntil
                        ? new Date(sub.updateEntitlementUntil).toLocaleDateString()
                        : '—'}
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onToggleAutoRenew(sub.id)}
                      className="text-[#1E40AF] font-medium hover:underline"
                    >
                      Auto-Renew: {sub.autoRenew ? 'On' : 'Off'}
                    </button>
                  )}

                  <div className="flex flex-wrap items-center gap-2">
                    {prod?.installerFileName && (
                      <a
                        href={`/api/v1/public/products/${prod.id}/download`}
                        download={prod.installerFileName}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 font-medium text-white bg-[#1E40AF] rounded-lg hover:bg-[#1E3A8A]"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Download App</span>
                      </a>
                    )}
                    {prod && sub.status === 'ACTIVE' && (
                      <select
                        aria-label={`Change plan for ${sub.productName}`}
                        value=""
                        onChange={(e) => {
                          if (e.target.value) onPlanChange(sub.id, e.target.value);
                        }}
                        className="px-2.5 py-1.5 text-xs border border-[#CBD5E1] rounded-lg bg-white"
                      >
                        <option value="">Change Plan...</option>
                        {prod.packages
                          .filter((pk) => pk.id !== sub.packageId)
                          .map((pk) => (
                            <option key={pk.id} value={pk.id}>
                              {pk.priceUsd >= sub.purchasedSnapshot.priceUsd ? 'Upgrade' : 'Downgrade'} →{' '}
                              {pk.name} ({formatMoney(pk.priceUsd, currency, { compactDecimals: true })})
                            </option>
                          ))}
                      </select>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Orders List */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E2E8F0] flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[#0F172A]">Order History</h2>
          <span className="text-xs text-[#64748B] font-mono tabular-nums">{orders.length} orders</span>
        </div>
        {orders.length === 0 ? (
          <div className="p-6 text-xs text-[#64748B]">No orders placed yet.</div>
        ) : (
          <div className="divide-y divide-[#E2E8F0] text-xs">
            {orders.map((ord) => (
              <div key={ord.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-semibold text-[#0F172A]">{ord.orderNumber}</span>
                    <span
                      className={`font-mono font-medium ${
                        ord.status === 'CONFIRMED'
                          ? 'text-[#16A34A]'
                          : ord.status === 'PENDING_VERIFICATION'
                          ? 'text-[#D97706]'
                          : 'text-[#DC2626]'
                      }`}
                    >
                      {ord.status}
                    </span>
                  </div>
                  <div className="text-[#475569] mt-0.5">
                    {ord.items
                      .map((it) => `${it.commercialSnapshot.productName} (${it.commercialSnapshot.packageName})`)
                      .join(', ')}
                  </div>
                  <div className="text-[#64748B] mt-0.5">
                    {ord.paymentMethod}
                    {ord.paymentAccountLabel ? ` · ${ord.paymentAccountLabel}` : ''}
                    {ord.payledgerInvoiceRef || ord.payledgerInvoiceId
                      ? ` · Invoice: ${ord.payledgerInvoiceRef || ord.payledgerInvoiceId}`
                      : ''}
                    {ord.status === 'PENDING_VERIFICATION' && ord.payledgerReceivingNumber
                      ? ` · Send to: ${ord.payledgerReceivingNumber}`
                      : ''}
                    {ord.payledgerTxId ? ` · Tx: ${ord.payledgerTxId}` : ''}
                    {ord.bankReference ? ` · Ref: ${ord.bankReference}` : ''}
                    {ord.discountCode ? ` · Promo: ${ord.discountCode}` : ''}
                    {ord.taxUsd && ord.taxUsd > 0
                      ? ` · ${ord.taxLabel ?? 'Tax'}: ${formatMoney(ord.taxUsd, currency)}`
                      : ''}
                  </div>
                  {ord.payledgerRejectionReason && (
                    <div className="text-[#DC2626] mt-0.5">{ord.payledgerRejectionReason}</div>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <div className="text-right">
                    <span className="font-mono text-sm font-semibold tabular-nums">
                      {formatMoney(ord.totalUsd, currency)}
                    </span>
                    {ord.displayTotal !== undefined &&
                      ord.displayCurrency &&
                      ord.displayCurrency !== currency && (
                        <div className="font-mono text-[11px] text-[#64748B] tabular-nums">
                          Charged: {ord.displayCurrencySymbol ?? ''}
                          {ord.displayTotal.toLocaleString('en-US', {
                            minimumFractionDigits: 0,
                            maximumFractionDigits: 2,
                          })}{' '}
                          {ord.displayCurrency}
                        </div>
                      )}
                  </div>
                  {ord.status === 'PENDING_VERIFICATION' &&
                    (ord.paymentMethod === 'PAYLEDGER' || ord.paymentMethod === 'DIRECT_MERCHANT') &&
                    ((ord.payledgerCheckoutUrl && /^https:\/\//i.test(ord.payledgerCheckoutUrl)) ||
                      Boolean(ord.payledgerInvoiceRef || ord.payledgerInvoiceId)) && (
                      <button
                        type="button"
                        onClick={() => onOpenPayledgerPopup(ord)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-white bg-[#D81167] rounded-md font-medium hover:bg-[#B90D56] cursor-pointer"
                      >
                        <ExternalLink className="w-3 h-3" />
                        <span>Pay Now</span>
                      </button>
                    )}
                  {ord.status === 'PENDING_VERIFICATION' &&
                    (ord.paymentMethod === 'PAYLEDGER' || ord.paymentMethod === 'DIRECT_MERCHANT') && (
                      <button
                        type="button"
                        onClick={() => onOpenPayledgerModal(ord)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-white bg-[#0F172A] rounded-md font-medium hover:bg-slate-800 cursor-pointer"
                      >
                        <span>Submit TrxID</span>
                      </button>
                    )}
                  {ord.status === 'PENDING_VERIFICATION' && (
                    <button
                      type="button"
                      onClick={() => onCheckOrderStatus(ord.id)}
                      className="inline-flex items-center gap-1 text-[#1E40AF] font-medium hover:underline cursor-pointer"
                    >
                      <RefreshCw className="w-3 h-3" />
                      <span>Check Status</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onSelectInvoice(ord)}
                    className="inline-flex items-center gap-1 text-[#0F172A] font-medium hover:underline"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>Invoice</span>
                  </button>
                  {ord.status === 'CONFIRMED' &&
                    (() => {
                      const orderSubs = subscriptions.filter((s) =>
                        s.id.startsWith('sub_ord_')
                          ? s.id.startsWith(`sub_${ord.id}_`)
                          : s.accountId === ord.accountId &&
                            ord.items.some(
                              (it) =>
                                it.productId === s.productId &&
                                it.packageId === s.packageId &&
                                it.commercialSnapshot.capturedAt === s.purchasedSnapshot.capturedAt,
                            ),
                      );
                      const hasRefundableSub = orderSubs.some(
                        (s) =>
                          s.status !== 'REFUNDED' &&
                          !refunds.some(
                            (r) => r.orderId === ord.id && r.subscriptionId === s.id && r.status !== 'REJECTED',
                          ),
                      );
                      return hasRefundableSub ? (
                        <button
                          type="button"
                          onClick={() => onOpenRefundModal(ord)}
                          className="text-[#1E40AF] font-medium hover:underline"
                        >
                          Request Refund
                        </button>
                      ) : null;
                    })()}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {refunds.length > 0 && (
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-5">
          <h3 className="text-sm font-semibold text-[#0F172A] mb-3">Refund Requests</h3>
          <div className="divide-y divide-[#E2E8F0] text-xs">
            {refunds.map((r) => (
              <div key={r.id} className="py-2.5 flex items-center justify-between gap-4">
                <div>
                  <span className="font-mono font-medium">{r.orderNumber}</span> · {r.productName} ·{' '}
                  <span className="text-[#64748B]">{r.reason}</span>
                </div>
                <span className="font-mono font-semibold">{r.status}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
