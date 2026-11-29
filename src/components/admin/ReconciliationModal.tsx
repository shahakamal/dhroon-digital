import React from 'react';
import { Printer, X } from 'lucide-react';
import { BrandLogo } from '../common/BrandLogo';
import { formatMoney, type CurrencyCode } from '../../utils/currency';
import type { Order } from '../../types';

interface ReconciliationModalProps {
  open: boolean;
  reportMonth: string;
  currency: CurrencyCode;
  reportGrossSubtotal: number;
  reportDiscounts: number;
  reportTaxCollected: number;
  reportRefundedTotal: number;
  reportNetRevenue: number;
  filteredReportOrders: Order[];
  onClose: () => void;
}

export const ReconciliationModal: React.FC<ReconciliationModalProps> = ({
  open,
  reportMonth,
  currency,
  reportGrossSubtotal,
  reportDiscounts,
  reportTaxCollected,
  reportRefundedTotal,
  reportNetRevenue,
  filteredReportOrders,
  onClose,
}) => {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 print:static print:bg-white print:p-0">
      <div className="bg-white border border-slate-200 rounded-xl max-w-2xl w-full p-6 space-y-5 max-h-[90vh] overflow-y-auto print:max-h-none print:border-0 print:max-w-none print:p-0">
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <BrandLogo variant="light" size="sm" label="Vektor Systems" />
            <div className="font-display text-sm font-semibold text-slate-900 mt-1.5">
              Revenue & Payment Reconciliation
            </div>
            <div className="text-xs text-slate-500 mt-0.5 tabular-nums">
              Period: {reportMonth === 'ALL' ? 'All Recorded Months' : reportMonth} · Currency: {currency} · Generated{' '}
              {new Date().toLocaleDateString()}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100 transition-colors print:hidden cursor-pointer"
            aria-label="Close report"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 border border-slate-200 rounded-lg divide-y sm:divide-y-0 sm:divide-x divide-slate-200 bg-slate-50/50 text-xs overflow-hidden">
          <div className="p-3">
            <div className="text-slate-500">Gross</div>
            <div className="font-mono font-semibold text-slate-900 mt-0.5 tabular-nums">{formatMoney(reportGrossSubtotal, currency)}</div>
          </div>
          <div className="p-3">
            <div className="text-slate-500">Discounts</div>
            <div className="font-mono font-semibold text-emerald-700 mt-0.5 tabular-nums">-{formatMoney(reportDiscounts, currency)}</div>
          </div>
          <div className="p-3">
            <div className="text-slate-500">Tax / VAT</div>
            <div className="font-mono font-semibold text-slate-900 mt-0.5 tabular-nums">{formatMoney(reportTaxCollected, currency)}</div>
          </div>
          <div className="p-3">
            <div className="text-slate-500">Refunded</div>
            <div className="font-mono font-semibold text-red-700 mt-0.5 tabular-nums">-{formatMoney(reportRefundedTotal, currency)}</div>
          </div>
          <div className="p-3 bg-white">
            <div className="text-slate-900 font-medium">Net Revenue</div>
            <div className="font-mono font-semibold text-slate-900 mt-0.5 tabular-nums">{formatMoney(reportNetRevenue, currency)}</div>
          </div>
        </div>

        <div className="border border-slate-200 rounded-lg overflow-hidden text-xs">
          <div className="bg-slate-50 px-4 py-2.5 border-b border-slate-200 grid grid-cols-12 font-medium text-slate-600">
            <span className="col-span-3">Order</span>
            <span className="col-span-3">Method</span>
            <span className="col-span-2">Status</span>
            <span className="col-span-2 text-right">Tax</span>
            <span className="col-span-2 text-right">Total</span>
          </div>
          <div className="divide-y divide-slate-200">
            {filteredReportOrders.map((o) => (
              <div key={o.id} className="px-4 py-2.5 grid grid-cols-12 items-center">
                <span className="col-span-3 font-mono text-slate-900">{o.orderNumber}</span>
                <span className="col-span-3 font-mono text-slate-600">{o.paymentMethod}</span>
                <span className="col-span-2 font-mono text-[11px] text-slate-700">{o.status}</span>
                <span className="col-span-2 text-right font-mono text-slate-600 tabular-nums">{formatMoney(o.taxUsd ?? 0, currency)}</span>
                <span className="col-span-2 text-right font-mono font-medium text-slate-900 tabular-nums">{formatMoney(o.totalUsd, currency)}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2 print:hidden">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
          >
            Close
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print / Save PDF</span>
          </button>
        </div>
      </div>
    </div>
  );
};
