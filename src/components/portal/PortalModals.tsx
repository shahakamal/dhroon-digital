import React, { useEffect } from 'react';
import { ExternalLink, X } from 'lucide-react';

interface ReplaceDeviceModalProps {
  target: { licenseId: string; oldDeviceId: string; oldName: string } | null;
  newName: string;
  error: string | null;
  onNewNameChange: (val: string) => void;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
}

export const ReplaceDeviceModal: React.FC<ReplaceDeviceModalProps> = ({
  target,
  newName,
  error,
  onNewNameChange,
  onClose,
  onSubmit,
}) => {
  useEffect(() => {
    if (!target) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [target, onClose]);

  if (!target) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
    >
      <div className="bg-white border border-[#E2E8F0] rounded-xl max-w-md w-full p-6">
        <div className="flex items-start justify-between gap-4 mb-3">
          <div>
            <h3 className="font-display text-base font-semibold text-[#0F172A]">Replace Computer</h3>
            <p className="text-xs text-[#64748B] mt-0.5">
              Deactivate <span className="font-mono font-medium">{target.oldName}</span> and activate your new PC.
            </p>
          </div>
          <button type="button" onClick={onClose} className="p-1 text-[#64748B]">
            <X className="w-4 h-4" />
          </button>
        </div>
        <form onSubmit={onSubmit} className="space-y-3">
          <input
            type="text"
            required
            placeholder="New computer name (e.g. WORKSTATION-02)"
            value={newName}
            onChange={(e) => onNewNameChange(e.target.value)}
            className="w-full px-3 py-2 text-xs border border-[#CBD5E1] rounded-lg"
          />
          {error && (
            <div className="p-2.5 bg-red-50 border border-red-200 rounded-lg text-xs text-[#DC2626]">
              {error}
            </div>
          )}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 text-xs border border-[#CBD5E1] rounded-lg"
            >
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 text-xs font-medium text-white bg-[#1E40AF] rounded-lg">
              Confirm Replace
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

interface RefundRequestModalProps {
  refundOrder: { orderId: string; subscriptionId: string; productName: string } | null;
  reason: string;
  error: string | null;
  onReasonChange: (val: string) => void;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
}

export const RefundRequestModal: React.FC<RefundRequestModalProps> = ({
  refundOrder,
  reason,
  error,
  onReasonChange,
  onClose,
  onSubmit,
}) => {
  useEffect(() => {
    if (!refundOrder) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [refundOrder, onClose]);

  if (!refundOrder) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
    >
      <div className="bg-white border border-[#E2E8F0] rounded-xl max-w-md w-full p-6">
        <div className="flex items-start justify-between gap-4 mb-3">
          <div>
            <h3 className="font-display text-base font-semibold text-[#0F172A]">Request Refund</h3>
            <p className="text-xs text-[#64748B] mt-0.5">
              For {refundOrder.productName}. Reviewed by Super Admin.
            </p>
          </div>
          <button type="button" onClick={onClose} className="p-1 text-[#64748B]">
            <X className="w-4 h-4" />
          </button>
        </div>
        <form onSubmit={onSubmit} className="space-y-3">
          <textarea
            rows={3}
            required
            placeholder="Explain your refund reason (at least 8 characters)..."
            value={reason}
            onChange={(e) => onReasonChange(e.target.value)}
            className="w-full px-3 py-2 text-xs border border-[#CBD5E1] rounded-lg"
          />
          {error && (
            <div className="p-2.5 bg-red-50 border border-red-200 rounded-lg text-xs text-[#DC2626]">
              {error}
            </div>
          )}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 text-xs border border-[#CBD5E1] rounded-lg"
            >
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 text-xs font-medium text-white bg-[#1E40AF] rounded-lg">
              Submit Request
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

interface PayledgerProofModalProps {
  order: {
    id: string;
    orderNumber: string;
    providerCode: string;
    invoiceRef?: string;
    receivingNumber?: string | null;
    amountBdtLabel: string;
    checkoutUrl?: string | null;
  } | null;
  senderNumber: string;
  txId: string;
  busy: boolean;
  error: string | null;
  onSenderNumberChange: (val: string) => void;
  onTxIdChange: (val: string) => void;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
  onOpenHostedPopup?: () => void;
}

export const PayledgerProofModal: React.FC<PayledgerProofModalProps> = ({
  order,
  senderNumber,
  txId,
  busy,
  error,
  onSenderNumberChange,
  onTxIdChange,
  onClose,
  onSubmit,
  onOpenHostedPopup,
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

  return (
    <div
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
    >
      <div className="bg-white border border-[#E2E8F0] rounded-xl max-w-md w-full p-6">
        <div className="flex items-start justify-between gap-4 mb-3">
          <div>
            <h3 className="font-display text-base font-semibold text-[#0F172A]">Submit Payment Proof</h3>
            <p className="text-xs text-[#64748B] mt-0.5">
              Order <span className="font-mono font-medium text-[#0F172A]">{order.orderNumber}</span> ·{' '}
              {order.providerCode}
            </p>
          </div>
          <button type="button" onClick={onClose} className="p-1 text-[#64748B]">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3 bg-slate-50 border border-[#E2E8F0] rounded-lg text-xs space-y-1.5 mb-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[#64748B]">Amount Due (BDT)</span>
            <span className="font-mono font-semibold text-[#0F172A]">{order.amountBdtLabel}</span>
          </div>
          {order.receivingNumber && (
            <div className="flex items-center justify-between gap-2">
              <span className="text-[#64748B]">Send Money To</span>
              <span className="font-mono font-semibold text-[#1E40AF]">{order.receivingNumber}</span>
            </div>
          )}
          {order.invoiceRef && (
            <div className="flex items-center justify-between gap-2">
              <span className="text-[#64748B]">Invoice Ref</span>
              <span className="font-mono text-[#334155]">{order.invoiceRef}</span>
            </div>
          )}
          {order.checkoutUrl && /^https:\/\//i.test(order.checkoutUrl) && (
            <div className="pt-2 border-t border-[#E2E8F0]">
              {onOpenHostedPopup ? (
                <button
                  type="button"
                  onClick={onOpenHostedPopup}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#D81167] hover:underline cursor-pointer"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Open Live PayLedger Payment Popup</span>
                </button>
              ) : (
                <a
                  href={order.checkoutUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#D81167] hover:underline"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Open PayLedger Hosted Page</span>
                </a>
              )}
            </div>
          )}
        </div>

        <form onSubmit={onSubmit} className="space-y-3 text-xs">
          <div>
            <label className="block font-medium text-[#334155] mb-1">Sender Mobile Number</label>
            <input
              type="text"
              required
              placeholder="e.g. 017XXXXXXXX"
              value={senderNumber}
              onChange={(e) => onSenderNumberChange(e.target.value)}
              className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg font-mono"
            />
          </div>
          <div>
            <label className="block font-medium text-[#334155] mb-1">Transaction ID (TrxID)</label>
            <input
              type="text"
              placeholder="e.g. BGD7X9K2M1 (optional if matching by sender)"
              value={txId}
              onChange={(e) => onTxIdChange(e.target.value.toUpperCase())}
              className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg font-mono uppercase"
            />
          </div>
          {error && (
            <div className="p-2.5 bg-red-50 border border-red-200 rounded-lg text-xs text-[#DC2626]">
              {error}
            </div>
          )}
          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 text-xs border border-[#CBD5E1] rounded-lg"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 text-xs font-medium text-white bg-[#1E40AF] rounded-lg hover:bg-[#1E3A8A] disabled:opacity-50"
            >
              {busy ? 'Verifying...' : 'Verify Payment'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

