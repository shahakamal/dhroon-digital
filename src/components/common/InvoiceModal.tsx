import React, { useEffect } from 'react';
import { Printer, X } from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { formatMoney, type CurrencyCode } from '../../utils/currency';
import type { Order } from '../../types';

interface InvoiceModalProps {
  order: Order | null;
  currency: CurrencyCode;
  taxRegistrationNumber?: string;
  billedToLabel: string;
  billedToPrimary: string;
  billedToSecondary?: string;
  totalLabel?: string;
  showCheckoutQuote?: boolean;
  showTopCloseButton?: boolean;
  onClose: () => void;
}

export const InvoiceModal: React.FC<InvoiceModalProps> = ({
  order,
  currency,
  taxRegistrationNumber,
  billedToLabel,
  billedToPrimary,
  billedToSecondary,
  totalLabel = 'Total',
  showCheckoutQuote = false,
  showTopCloseButton = false,
  onClose,
}) => {
  useEffect(() => {
    if (!order) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [order, onClose]);

  if (!order) return null;

  const subVal =
    order.subtotalUsd ?? order.items.reduce((s, it) => s + it.commercialSnapshot.priceUsd, 0);

  return (
    <div
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 print:static print:bg-white print:p-0"
    >
      <div className="bg-white border border-[#E2E8F0] rounded-xl max-w-xl w-full p-6 space-y-5 print:border-0 print:max-w-none print:p-0">
        <div className="flex items-start justify-between gap-4 border-b border-[#E2E8F0] pb-4">
          <div>
            <BrandLogo variant="light" size="sm" label="Dhroon Digital" />
            <div className="text-xs text-[#64748B] mt-1">Commercial Software Tax Invoice</div>
            {taxRegistrationNumber && (
              <div className="text-[11px] font-mono text-[#64748B] mt-0.5">
                Tax/VAT Reg: {taxRegistrationNumber}
              </div>
            )}
          </div>
          <div className="flex items-start gap-3">
            <div className="text-right">
              <div className="font-mono text-sm font-semibold text-[#0F172A]">{order.orderNumber}</div>
              <div className="text-xs text-[#64748B]">{new Date(order.createdAt).toLocaleDateString()}</div>
              <div className="text-xs font-mono font-medium text-[#1E40AF] mt-0.5">{order.status}</div>
            </div>
            {showTopCloseButton && (
              <button
                type="button"
                onClick={onClose}
                className="p-1 text-[#64748B] print:hidden"
                aria-label="Close invoice"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div>
            <div className="text-[#64748B] mb-0.5">{billedToLabel}</div>
            <div className="font-medium text-[#0F172A]">{billedToPrimary}</div>
            {billedToSecondary && <div className="text-[#475569]">{billedToSecondary}</div>}
          </div>
          <div className="sm:text-right">
            <div className="text-[#64748B] mb-0.5">Payment Method</div>
            <div className="font-mono text-[#0F172A]">{order.paymentMethod}</div>
            {order.paymentAccountLabel && (
              <div className="text-[#475569]">{order.paymentAccountLabel}</div>
            )}
            {(order.payledgerInvoiceRef || order.payledgerInvoiceId) && (
              <div className="font-mono text-[#475569]">
                PayLedger: {order.payledgerInvoiceRef || order.payledgerInvoiceId}
              </div>
            )}
            {order.payledgerTxId && (
              <div className="font-mono text-[#475569]">TxID: {order.payledgerTxId}</div>
            )}
            {order.bankReference && (
              <div className="font-mono text-[#475569]">Ref: {order.bankReference}</div>
            )}
          </div>
        </div>

        <div className="border border-[#E2E8F0] rounded-lg overflow-hidden text-xs">
          <div className="bg-slate-50 px-4 py-2 border-b border-[#E2E8F0] grid grid-cols-12 font-medium text-[#475569]">
            <span className="col-span-6">Software & Plan</span>
            <span className="col-span-3 text-right">Limits</span>
            <span className="col-span-3 text-right">Amount</span>
          </div>
          <div className="divide-y divide-[#E2E8F0]">
            {order.items.map((item) => (
              <div key={item.id} className="px-4 py-2.5 grid grid-cols-12 items-center">
                <div className="col-span-6">
                  <div className="font-medium text-[#0F172A]">{item.commercialSnapshot.productName}</div>
                  <div className="text-[#64748B]">
                    {item.commercialSnapshot.packageName} · {item.commercialSnapshot.billingCycle}
                  </div>
                </div>
                <div className="col-span-3 text-right font-mono text-[#475569]">
                  {item.commercialSnapshot.deviceLimit} PCs
                </div>
                <div className="col-span-3 text-right font-mono font-medium tabular-nums">
                  {formatMoney(item.commercialSnapshot.priceUsd, currency)}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-1.5 text-xs border-t border-[#E2E8F0] pt-3">
          <div className="flex justify-between text-[#475569]">
            <span>Subtotal</span>
            <span className="font-mono tabular-nums">{formatMoney(subVal, currency)}</span>
          </div>
          {order.discountUsd && order.discountUsd > 0 && (
            <div className="flex justify-between text-[#16A34A]">
              <span>Discount ({order.discountCode})</span>
              <span className="font-mono tabular-nums">-{formatMoney(order.discountUsd, currency)}</span>
            </div>
          )}
          {order.taxUsd && order.taxUsd > 0 && (
            <div className="flex justify-between text-[#475569]">
              <span>
                {order.taxLabel ?? 'VAT'} ({order.taxPercent ?? 0}%)
              </span>
              <span className="font-mono tabular-nums">{formatMoney(order.taxUsd, currency)}</span>
            </div>
          )}
          <div className="flex justify-between text-sm font-semibold text-[#0F172A] pt-2 border-t border-[#E2E8F0]">
            <span>{totalLabel}</span>
            <span className="font-mono tabular-nums">
              {formatMoney(order.totalUsd, currency, { includeCode: currency !== 'USDT' })}
            </span>
          </div>
          {currency !== 'USDT' && (
            <div className="text-right font-mono text-[11px] text-[#64748B]">
              Base USDT settlement: {order.totalUsd.toFixed(2)} USDT
              {showCheckoutQuote &&
              order.displayCurrency &&
              order.displayCurrency !== 'USDT' &&
              order.displayCurrency !== 'USD' &&
              order.displayTotal !== undefined
                ? ` · Checkout quote: ${order.displayCurrencySymbol ?? ''}${order.displayTotal} ${order.displayCurrency}`
                : ''}
            </div>
          )}
        </div>

        <div className="flex justify-end gap-2 pt-2 print:hidden">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 text-xs border border-[#CBD5E1] rounded-lg"
          >
            Close
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#1E40AF] rounded-lg hover:bg-[#1E3A8A]"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print / Save PDF</span>
          </button>
        </div>
      </div>
    </div>
  );
};
