import React from 'react';
import { X } from 'lucide-react';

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
  if (!target) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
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
  if (!refundOrder) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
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
