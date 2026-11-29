import React from 'react';
import { X } from 'lucide-react';

interface AccountRecoveryModalProps {
  open: boolean;
  onClose: () => void;
  form: {
    applicantName: string;
    emailOrMobile: string;
    handwrittenApplicationSummary: string;
    identityDocRef: string;
  };
  onChange: (updater: (prev: {
    applicantName: string;
    emailOrMobile: string;
    handwrittenApplicationSummary: string;
    identityDocRef: string;
  }) => {
    applicantName: string;
    emailOrMobile: string;
    handwrittenApplicationSummary: string;
    identityDocRef: string;
  }) => void;
  statusMessage: string | null;
  onSubmit: (e: React.FormEvent) => void;
}

export const AccountRecoveryModal: React.FC<AccountRecoveryModalProps> = ({
  open,
  onClose,
  form,
  onChange,
  statusMessage,
  onSubmit,
}) => {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
      <div className="bg-white border border-[#E2E8F0] rounded-xl max-w-md w-full p-6">
        <div className="flex items-start justify-between gap-4 mb-3">
          <div>
            <h3 className="font-display text-base font-semibold text-[#0F172A]">
              Account Recovery Request
            </h3>
            <p className="text-xs text-[#64748B] mt-0.5">
              Submit your handwritten application reference and ID for manual verification.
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
            placeholder="Your Full Name"
            value={form.applicantName}
            onChange={(e) => onChange((p) => ({ ...p, applicantName: e.target.value }))}
            className="w-full px-3 py-2 text-xs border border-[#CBD5E1] rounded-lg"
          />
          <input
            type="text"
            required
            placeholder="Registered Email or Mobile"
            value={form.emailOrMobile}
            onChange={(e) => onChange((p) => ({ ...p, emailOrMobile: e.target.value }))}
            className="w-full px-3 py-2 text-xs border border-[#CBD5E1] rounded-lg"
          />
          <input
            type="text"
            required
            placeholder="NID / Passport Number"
            value={form.identityDocRef}
            onChange={(e) => onChange((p) => ({ ...p, identityDocRef: e.target.value }))}
            className="w-full px-3 py-2 text-xs border border-[#CBD5E1] rounded-lg"
          />
          <textarea
            rows={3}
            required
            placeholder="Handwritten application summary..."
            value={form.handwrittenApplicationSummary}
            onChange={(e) =>
              onChange((p) => ({ ...p, handwrittenApplicationSummary: e.target.value }))
            }
            className="w-full px-3 py-2 text-xs border border-[#CBD5E1] rounded-lg"
          />
          {statusMessage && (
            <div className="p-2.5 bg-slate-50 border border-[#E2E8F0] rounded-lg text-xs">{statusMessage}</div>
          )}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={onClose} className="px-3 py-1.5 text-xs border border-[#CBD5E1] rounded-lg">
              Close
            </button>
            <button type="submit" className="px-4 py-1.5 text-xs font-medium text-white bg-[#1E40AF] rounded-lg">
              Submit Request
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
