import React, { useEffect, useState } from 'react';
import { CheckCircle2, FileText, Image as ImageIcon, Paperclip, Trash2, X } from 'lucide-react';
import { apiRequest } from '../../api/client';

const MAX_FILES = 5;
const MAX_FILE_BYTES = 10 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set(['image/png', 'image/jpeg', 'application/pdf']);
const ALLOWED_EXTENSIONS = ['.png', '.jpg', '.jpeg', '.pdf'];

interface RecoveryFormState {
  applicantName: string;
  emailOrMobile: string;
  handwrittenApplicationSummary: string;
  identityDocRef: string;
  mobileVerificationToken: string;
}

interface OtpSendResponse {
  sent: boolean;
  normalizedMobile: string;
  maskedMobile: string;
  expiresInSeconds: number;
  resendCooldownSeconds: number;
  deliveryMode: 'SMS_GATEWAY' | 'SANDBOX_PREVIEW';
  previewCode?: string;
}

interface AccountRecoveryModalProps {
  open: boolean;
  onClose: () => void;
  form: RecoveryFormState;
  onChange: (updater: (prev: RecoveryFormState) => RecoveryFormState) => void;
  files: File[];
  onFilesChange: (updater: (prev: File[]) => File[]) => void;
  statusMessage: string | null;
  submitting?: boolean;
  onSubmit: (e: React.FormEvent) => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function isAllowedFile(file: File): boolean {
  const lower = file.name.toLowerCase();
  const hasAllowedExt = ALLOWED_EXTENSIONS.some((ext) => lower.endsWith(ext));
  if (!hasAllowedExt) return false;
  if (file.type && !ALLOWED_MIME_TYPES.has(file.type.toLowerCase())) {
    return false;
  }
  return true;
}

export const AccountRecoveryModal: React.FC<AccountRecoveryModalProps> = ({
  open,
  onClose,
  form,
  onChange,
  files,
  onFilesChange,
  statusMessage,
  submitting = false,
  onSubmit,
}) => {
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [otpBusy, setOtpBusy] = useState(false);
  const [verifyBusy, setVerifyBusy] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [previewCode, setPreviewCode] = useState<string | null>(null);
  const [otpError, setOtpError] = useState<string | null>(null);
  const [otpInfo, setOtpInfo] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  useEffect(() => {
    if (!form.emailOrMobile && !form.mobileVerificationToken) {
      setOtpSent(false);
      setOtpCode('');
      setPreviewCode(null);
      setOtpError(null);
      setOtpInfo(null);
      setCooldown(0);
      setFileError(null);
    }
  }, [form.emailOrMobile, form.mobileVerificationToken]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const isMobileVerified = Boolean(form.mobileVerificationToken);

  const handleSendOtp = async () => {
    setOtpError(null);
    setOtpInfo(null);
    if (!form.emailOrMobile.trim()) {
      setOtpError('Enter your registered mobile number first.');
      return;
    }
    setOtpBusy(true);
    try {
      const res = await apiRequest<OtpSendResponse>('/api/v1/auth/mobile-otp/send', {
        method: 'POST',
        body: { mobile: form.emailOrMobile, purpose: 'ACCOUNT_RECOVERY' },
      });
      onChange((prev) => ({
        ...prev,
        emailOrMobile: res.normalizedMobile,
        mobileVerificationToken: '',
      }));
      setOtpSent(true);
      setOtpCode('');
      setCooldown(res.resendCooldownSeconds || 30);
      setPreviewCode(res.deliveryMode === 'SANDBOX_PREVIEW' && res.previewCode ? res.previewCode : null);
      setOtpInfo(
        res.deliveryMode === 'SMS_GATEWAY'
          ? `6-digit SMS code sent to ${res.maskedMobile}.`
          : `Verification code ready for ${res.maskedMobile}.`,
      );
    } catch (err) {
      setOtpError(err instanceof Error ? err.message : 'Unable to send OTP code.');
    } finally {
      setOtpBusy(false);
    }
  };

  const handleVerifyOtp = async () => {
    setOtpError(null);
    setOtpInfo(null);
    if (otpCode.trim().length !== 6) {
      setOtpError('Enter the 6-digit OTP code.');
      return;
    }
    setVerifyBusy(true);
    try {
      const res = await apiRequest<{
        verified: boolean;
        normalizedMobile: string;
        mobileVerificationToken: string;
      }>('/api/v1/auth/mobile-otp/verify', {
        method: 'POST',
        body: {
          mobile: form.emailOrMobile,
          code: otpCode,
          purpose: 'ACCOUNT_RECOVERY',
        },
      });
      onChange((prev) => ({
        ...prev,
        emailOrMobile: res.normalizedMobile,
        mobileVerificationToken: res.mobileVerificationToken,
      }));
      setOtpSent(false);
      setOtpCode('');
      setPreviewCode(null);
      setOtpInfo('Mobile number verified. You can now submit your recovery request.');
    } catch (err) {
      setOtpError(err instanceof Error ? err.message : 'Invalid or expired OTP code.');
    } finally {
      setVerifyBusy(false);
    }
  };

  const handleResetMobile = () => {
    onChange((prev) => ({ ...prev, mobileVerificationToken: '' }));
    setOtpSent(false);
    setOtpCode('');
    setPreviewCode(null);
    setOtpError(null);
    setOtpInfo(null);
  };

  const handlePickFiles = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFileError(null);
    const picked = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (picked.length === 0) return;

    const errors: string[] = [];
    const validToAdd: File[] = [];

    for (const file of picked) {
      if (!isAllowedFile(file)) {
        errors.push(`"${file.name}" skipped: only PNG, JPG, or PDF files are allowed.`);
        continue;
      }
      if (file.size === 0) {
        errors.push(`"${file.name}" is empty.`);
        continue;
      }
      if (file.size > MAX_FILE_BYTES) {
        errors.push(`"${file.name}" exceeds the 10 MB size limit.`);
        continue;
      }
      validToAdd.push(file);
    }

    onFilesChange((prev) => {
      const remainingSlots = MAX_FILES - prev.length;
      if (remainingSlots <= 0) {
        errors.push(`Maximum ${MAX_FILES} files can be attached.`);
        return prev;
      }
      const existingKeys = new Set(prev.map((f) => `${f.name}:${f.size}:${f.lastModified}`));
      const uniqueNew = validToAdd.filter(
        (f) => !existingKeys.has(`${f.name}:${f.size}:${f.lastModified}`),
      );
      if (uniqueNew.length > remainingSlots) {
        errors.push(`Only ${remainingSlots} more file(s) could be added (max ${MAX_FILES}).`);
      }
      return [...prev, ...uniqueNew.slice(0, remainingSlots)];
    });

    if (errors.length > 0) {
      setFileError(errors.join(' '));
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
    >
      <div className="bg-white border border-[#E2E8F0] rounded-xl max-w-md w-full p-6 max-h-[92vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-4 mb-3">
          <div>
            <h3 className="font-display text-base font-semibold text-[#0F172A]">
              Account Recovery Request
            </h3>
            <p className="text-xs text-[#64748B] mt-0.5">
              Verify your mobile number via OTP, then submit your handwritten application, ID, and supporting files.
            </p>
          </div>
          <button type="button" onClick={onClose} className="p-1 text-[#64748B] cursor-pointer">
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

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium text-[#334155]">
                Mobile Number <span className="font-normal text-[#64748B]">(OTP required)</span>
              </span>
              {isMobileVerified && (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#16A34A]">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Verified</span>
                </span>
              )}
            </div>

            <div className="flex gap-2">
              <input
                type="tel"
                inputMode="tel"
                required
                disabled={isMobileVerified}
                pattern="[+0-9\s\-\(\)]{6,24}"
                title="Enter your registered mobile number (e.g. +8801711004821 or 01711004821)"
                placeholder="Mobile Number (e.g. 017... or +88017...)"
                value={form.emailOrMobile}
                onChange={(e) => {
                  const next = e.target.value;
                  onChange((p) => ({ ...p, emailOrMobile: next, mobileVerificationToken: '' }));
                  if (otpSent || previewCode || otpError || otpInfo) {
                    setOtpSent(false);
                    setOtpCode('');
                    setPreviewCode(null);
                    setOtpError(null);
                    setOtpInfo(null);
                  }
                }}
                className="flex-1 px-3 py-2 text-xs border border-[#CBD5E1] rounded-lg disabled:bg-slate-50 disabled:text-[#475569]"
              />
              {isMobileVerified ? (
                <button
                  type="button"
                  onClick={handleResetMobile}
                  className="px-3 py-2 text-xs font-medium text-[#475569] border border-[#CBD5E1] rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Change
                </button>
              ) : (
                <button
                  type="button"
                  disabled={otpBusy || cooldown > 0 || !form.emailOrMobile.trim()}
                  onClick={handleSendOtp}
                  className="px-3 py-2 text-xs font-medium text-white bg-[#0F172A] rounded-lg hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {otpBusy
                    ? 'Sending...'
                    : cooldown > 0
                    ? `Resend (${cooldown}s)`
                    : otpSent
                    ? 'Resend OTP'
                    : 'Send OTP'}
                </button>
              )}
            </div>

            {otpSent && !isMobileVerified && (
              <div className="p-2.5 bg-slate-50 border border-[#E2E8F0] rounded-lg space-y-2">
                <div className="flex gap-2">
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="Enter 6-digit OTP"
                    className="flex-1 px-3 py-1.5 bg-white border border-[#CBD5E1] rounded-lg font-mono text-xs tracking-[0.2em] text-center tabular-nums"
                  />
                  <button
                    type="button"
                    disabled={verifyBusy || otpCode.length !== 6}
                    onClick={handleVerifyOtp}
                    className="px-3 py-1.5 text-xs font-medium text-white bg-[#1E40AF] rounded-lg hover:bg-[#1E3A8A] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {verifyBusy ? 'Checking...' : 'Verify OTP'}
                  </button>
                </div>
                {previewCode && (
                  <div className="text-[11px] text-[#1E40AF] flex items-center justify-between gap-2">
                    <span>
                      Preview SMS code: <strong className="font-mono tracking-wider">{previewCode}</strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => setOtpCode(previewCode)}
                      className="font-medium underline cursor-pointer"
                    >
                      Fill code
                    </button>
                  </div>
                )}
              </div>
            )}

            {otpError && (
              <div className="p-2 bg-red-50 border border-red-200 rounded-lg text-[11px] text-[#DC2626]">
                {otpError}
              </div>
            )}
            {otpInfo && !otpError && (
              <div className="p-2 bg-emerald-50 border border-emerald-200 rounded-lg text-[11px] text-emerald-800">
                {otpInfo}
              </div>
            )}
          </div>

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

          {/* Supporting Document Upload (PNG, JPG, PDF) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium text-[#334155]">
                Attach Documents{' '}
                <span className="font-normal text-[#64748B]">(PNG, JPG, PDF · max {MAX_FILES})</span>
              </span>
              <span className="text-[11px] font-mono text-[#64748B] tabular-nums">
                {files.length}/{MAX_FILES}
              </span>
            </div>

            <label
              className={`flex items-center justify-center gap-2 px-3 py-2.5 border border-dashed rounded-lg text-xs transition-colors ${
                files.length >= MAX_FILES
                  ? 'border-[#E2E8F0] bg-slate-50 text-[#94A3B8] cursor-not-allowed'
                  : 'border-[#CBD5E1] hover:border-[#1E40AF] hover:bg-blue-50/40 text-[#334155] cursor-pointer'
              }`}
            >
              <Paperclip className="w-3.5 h-3.5 text-[#1E40AF] shrink-0" />
              <span>
                {files.length >= MAX_FILES
                  ? `Maximum ${MAX_FILES} files attached`
                  : 'Choose PNG, JPG, or PDF files (max 10 MB each)'}
              </span>
              <input
                type="file"
                accept=".png,.jpg,.jpeg,.pdf,image/png,image/jpeg,application/pdf"
                multiple
                disabled={files.length >= MAX_FILES || submitting}
                onChange={handlePickFiles}
                className="sr-only"
              />
            </label>

            {files.length > 0 && (
              <div className="space-y-1.5">
                {files.map((file, idx) => {
                  const isPdf = file.name.toLowerCase().endsWith('.pdf');
                  return (
                    <div
                      key={`${file.name}-${file.size}-${file.lastModified}-${idx}`}
                      className="flex items-center justify-between gap-2 px-2.5 py-1.5 bg-slate-50 border border-[#E2E8F0] rounded-lg text-[11px]"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        {isPdf ? (
                          <FileText className="w-3.5 h-3.5 text-red-600 shrink-0" />
                        ) : (
                          <ImageIcon className="w-3.5 h-3.5 text-[#1E40AF] shrink-0" />
                        )}
                        <span className="truncate font-medium text-[#0F172A]" title={file.name}>
                          {file.name}
                        </span>
                        <span className="font-mono text-[#64748B] shrink-0 tabular-nums">
                          {formatBytes(file.size)}
                        </span>
                      </div>
                      <button
                        type="button"
                        disabled={submitting}
                        aria-label={`Remove ${file.name}`}
                        onClick={() => {
                          setFileError(null);
                          onFilesChange((prev) => prev.filter((_, i) => i !== idx));
                        }}
                        className="p-1 text-[#64748B] hover:text-[#DC2626] disabled:opacity-40 cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            {fileError && (
              <div className="p-2 bg-red-50 border border-red-200 rounded-lg text-[11px] text-[#DC2626]">
                {fileError}
              </div>
            )}
          </div>

          {statusMessage && (
            <div className="p-2.5 bg-slate-50 border border-[#E2E8F0] rounded-lg text-xs">
              {statusMessage}
            </div>
          )}
          <div className="flex items-center justify-between gap-2 pt-1">
            {!isMobileVerified ? (
              <span className="text-[11px] text-[#64748B]">Verify mobile OTP to submit</span>
            ) : (
              <span />
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-3 py-1.5 text-xs border border-[#CBD5E1] rounded-lg cursor-pointer"
              >
                Close
              </button>
              <button
                type="submit"
                disabled={submitting || !isMobileVerified}
                className="px-4 py-1.5 text-xs font-medium text-white bg-[#1E40AF] rounded-lg hover:bg-[#1E3A8A] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                {submitting
                  ? files.length > 0
                    ? 'Uploading & Submitting...'
                    : 'Submitting...'
                  : 'Submit Request'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
