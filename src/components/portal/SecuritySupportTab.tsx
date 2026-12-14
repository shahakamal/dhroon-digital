import React, { useEffect, useState } from 'react';
import { BookOpen, CheckCircle2, Smartphone } from 'lucide-react';
import { apiRequest } from '../../api/client';
import type { KnowledgeArticle, PublicUser, SoftwareProduct, SupportTicket, UserSessionRecord } from '../../types';
import { InternationalPhoneInput } from '../common/InternationalPhoneInput';

interface SecuritySupportTabProps {
  authToken: string;
  user: PublicUser;
  products: SoftwareProduct[];
  sessions: UserSessionRecord[];
  tickets: SupportTicket[];
  knowledgeBase: KnowledgeArticle[];
  ticketForm: {
    productName: string;
    subject: string;
    category: 'TECHNICAL';
    priority: 'MEDIUM';
    message: string;
  };
  onTicketFormChange: React.Dispatch<
    React.SetStateAction<{
      productName: string;
      subject: string;
      category: 'TECHNICAL';
      priority: 'MEDIUM';
      message: string;
    }>
  >;
  kbQuery: string;
  onKbQueryChange: (q: string) => void;
  kbCategory: string;
  onKbCategoryChange: (cat: string) => void;
  onTerminateSession: (sessionId: string) => void;
  onUpdateNotifPref: (key: keyof PublicUser['notificationPreferences'], value: boolean) => void;
  onCreateTicket: (e: React.FormEvent) => void;
  onMobileVerified: (updatedUser: PublicUser) => void;
}

export const SecuritySupportTab: React.FC<SecuritySupportTabProps> = ({
  authToken,
  user,
  products,
  sessions,
  tickets,
  knowledgeBase,
  ticketForm,
  onTicketFormChange,
  kbQuery,
  onKbQueryChange,
  kbCategory,
  onKbCategoryChange,
  onTerminateSession,
  onUpdateNotifPref,
  onCreateTicket,
  onMobileVerified,
}) => {
  const [mobileInput, setMobileInput] = useState(user.mobile || '');
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [cooldown, setCooldown] = useState(0);
  const [previewCode, setPreviewCode] = useState<string | null>(null);
  const [otpBusy, setOtpBusy] = useState(false);
  const [otpMsg, setOtpMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    setMobileInput(user.mobile || '');
  }, [user.mobile]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const id = window.setInterval(() => {
      setCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [cooldown]);

  const handleSendPortalOtp = async () => {
    setOtpMsg(null);
    if (!mobileInput.trim()) {
      setOtpMsg({ type: 'error', text: 'Enter a valid mobile number first.' });
      return;
    }
    setOtpBusy(true);
    try {
      const res = await apiRequest<{
        normalizedMobile: string;
        maskedMobile: string;
        resendCooldownSeconds: number;
        deliveryMode: 'SMS_GATEWAY' | 'SANDBOX_PREVIEW';
        previewCode?: string;
      }>('/api/v1/auth/mobile-otp/send', {
        method: 'POST',
        body: { mobile: mobileInput, purpose: 'PORTAL_VERIFY' },
      });
      setMobileInput(res.normalizedMobile);
      setOtpSent(true);
      setCooldown(res.resendCooldownSeconds || 30);
      setPreviewCode(res.deliveryMode === 'SANDBOX_PREVIEW' && res.previewCode ? res.previewCode : null);
      setOtpMsg({
        type: 'success',
        text:
          res.deliveryMode === 'SMS_GATEWAY'
            ? `6-digit SMS code sent to ${res.maskedMobile}.`
            : `Verification code generated for ${res.maskedMobile}.`,
      });
    } catch (err) {
      setOtpMsg({ type: 'error', text: err instanceof Error ? err.message : 'Failed to send code.' });
    } finally {
      setOtpBusy(false);
    }
  };

  const handleVerifyPortalOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setOtpMsg(null);
    setOtpBusy(true);
    try {
      const res = await apiRequest<{ user: PublicUser }>('/api/v1/portal/mobile/verify', {
        method: 'POST',
        token: authToken,
        body: { mobile: mobileInput, code: otpCode.trim() },
      });
      setOtpSent(false);
      setOtpCode('');
      setPreviewCode(null);
      setOtpMsg({ type: 'success', text: 'Mobile number verified and saved.' });
      onMobileVerified(res.user);
    } catch (err) {
      setOtpMsg({ type: 'error', text: err instanceof Error ? err.message : 'Verification failed.' });
    } finally {
      setOtpBusy(false);
    }
  };

  const articles = knowledgeBase.filter((kb) => {
    if (kbCategory !== 'ALL' && kb.category !== kbCategory) return false;
    if (kbQuery.trim()) {
      const q = kbQuery.trim().toLowerCase();
      return (
        kb.title.toLowerCase().includes(q) ||
        kb.summary.toLowerCase().includes(q) ||
        kb.steps.some((s) => s.toLowerCase().includes(q))
      );
    }
    return true;
  });

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <div className="lg:col-span-5 space-y-6">
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-3 text-xs">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Smartphone className="w-4 h-4 text-[#1E40AF]" />
              <h2 className="text-sm font-semibold text-[#0F172A]">Mobile Verification</h2>
            </div>
            {user.mobileVerified ? (
              <span className="inline-flex items-center gap-1 font-medium text-[#16A34A]">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Verified</span>
              </span>
            ) : (
              <span className="font-medium text-[#D97706]">Not Verified</span>
            )}
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <InternationalPhoneInput
              compact
              value={mobileInput}
              onChange={(next) => {
                setMobileInput(next);
                setOtpSent(false);
                setOtpCode('');
                setPreviewCode(null);
              }}
            />
            <button
              type="button"
              disabled={otpBusy || cooldown > 0}
              onClick={handleSendPortalOtp}
              className="h-9 px-3 font-medium text-white bg-[#0F172A] rounded-lg hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {otpBusy ? 'Sending...' : cooldown > 0 ? `${cooldown}s` : 'Send Code'}
            </button>
          </div>

          {otpSent && (
            <form onSubmit={handleVerifyPortalOtp} className="space-y-2 pt-1">
              <div className="flex gap-2">
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="6-digit code"
                  className="flex-1 h-9 px-3 border border-[#CBD5E1] rounded-lg font-mono tracking-widest text-center tabular-nums"
                />
                <button
                  type="submit"
                  disabled={otpBusy || otpCode.length !== 6}
                  className="h-9 px-3.5 font-medium text-white bg-[#1E40AF] rounded-lg hover:bg-[#1E3A8A] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Verify
                </button>
              </div>
              {previewCode && (
                <div className="p-2.5 bg-blue-50 border border-blue-200 rounded-lg text-[#1E40AF] flex items-center justify-between gap-2">
                  <span>
                    Preview code: <strong className="font-mono">{previewCode}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => setOtpCode(previewCode)}
                    className="underline font-medium cursor-pointer"
                  >
                    Fill
                  </button>
                </div>
              )}
            </form>
          )}

          {otpMsg && (
            <div
              className={`p-2.5 rounded-lg border ${
                otpMsg.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-red-50 border-red-200 text-[#DC2626]'
              }`}
            >
              {otpMsg.text}
            </div>
          )}
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-3">
          <h2 className="text-sm font-semibold text-[#0F172A]">Active Sessions</h2>
          <div className="divide-y divide-[#E2E8F0] text-xs">
            {sessions.map((s) => (
              <div key={s.id} className="py-2.5 flex items-center justify-between gap-3">
                <div>
                  <div className="font-medium text-[#0F172A]">{s.deviceLabel}</div>
                  <div className="text-[#64748B]">{s.ipApprox}</div>
                </div>
                {!s.isCurrent ? (
                  <button
                    type="button"
                    onClick={() => onTerminateSession(s.id)}
                    className="text-[#DC2626] hover:underline"
                  >
                    Sign Out
                  </button>
                ) : (
                  <span className="font-mono text-[#16A34A]">Current</span>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-2.5 text-xs">
          <h2 className="text-sm font-semibold text-[#0F172A]">Notification Preferences</h2>
          {(
            [
              { key: 'payment', label: 'Payment & Invoice Alerts' },
              { key: 'license', label: 'License & Device Warnings' },
              { key: 'update', label: 'New Release Announcements' },
              { key: 'support', label: 'Support Ticket Updates' },
              { key: 'marketing', label: 'Product News' },
            ] as const
          ).map((item) => (
            <label key={item.key} className="flex items-center justify-between py-1 cursor-pointer">
              <span className="text-[#334155]">{item.label}</span>
              <input
                type="checkbox"
                checked={user.notificationPreferences[item.key]}
                onChange={(e) => onUpdateNotifPref(item.key, e.target.checked)}
              />
            </label>
          ))}
          <div className="pt-2 border-t border-[#E2E8F0] text-[#64748B]">
            Security alerts stay enabled automatically for account protection.
          </div>
        </div>
      </div>

      <div className="lg:col-span-7 bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-4">
        <h2 className="text-sm font-semibold text-[#0F172A]">Support Tickets</h2>
        <form onSubmit={onCreateTicket} className="space-y-2.5 text-xs p-3.5 bg-slate-50 border border-[#E2E8F0] rounded-lg">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <select
              value={ticketForm.productName}
              onChange={(e) => onTicketFormChange((p) => ({ ...p, productName: e.target.value }))}
              className="px-2.5 py-2 border border-[#CBD5E1] rounded-lg bg-white"
            >
              {products.map((prod) => (
                <option key={prod.id} value={prod.name}>
                  {prod.name}
                </option>
              ))}
              <option value="Platform Account">Platform Account</option>
            </select>
            <input
              type="text"
              required
              placeholder="Subject"
              value={ticketForm.subject}
              onChange={(e) => onTicketFormChange((p) => ({ ...p, subject: e.target.value }))}
              className="px-2.5 py-2 border border-[#CBD5E1] rounded-lg bg-white"
            />
          </div>
          <textarea
            rows={2}
            required
            placeholder="Describe what you need help with..."
            value={ticketForm.message}
            onChange={(e) => onTicketFormChange((p) => ({ ...p, message: e.target.value }))}
            className="w-full px-2.5 py-2 border border-[#CBD5E1] rounded-lg bg-white"
          />
          <button type="submit" className="px-4 py-2 font-medium text-white bg-[#1E40AF] rounded-lg">
            Submit Ticket
          </button>
        </form>

        <div className="divide-y divide-[#E2E8F0] text-xs">
          {tickets.length === 0 ? (
            <div className="py-4 text-[#64748B]">No support tickets opened yet.</div>
          ) : (
            tickets.map((t) => (
              <div key={t.id} className="py-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[#0F172A]">
                    <span className="font-mono text-[#1E40AF]">{t.ticketNumber}</span> · {t.subject}
                  </span>
                  <span className="font-mono font-medium text-[#334155]">{t.status}</span>
                </div>
                <p className="text-[#475569] mt-1">{t.lastMessage}</p>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Knowledge Base / Self-Help FAQ */}
      <div className="lg:col-span-12 bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-[#1E40AF]" />
            <div>
              <h2 className="text-sm font-semibold text-[#0F172A]">Knowledge Base & FAQ</h2>
              <p className="text-xs text-[#64748B]">Step-by-step guides for licensing, offline grace recovery, and billing.</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <input
              type="text"
              placeholder="Search guides..."
              value={kbQuery}
              onChange={(e) => onKbQueryChange(e.target.value)}
              className="px-3 py-1.5 border border-[#CBD5E1] rounded-lg bg-white"
            />
            <select
              value={kbCategory}
              onChange={(e) => onKbCategoryChange(e.target.value)}
              className="px-3 py-1.5 border border-[#CBD5E1] rounded-lg bg-white"
            >
              <option value="ALL">All Topics</option>
              <option value="LICENSING">LICENSING</option>
              <option value="OFFLINE">OFFLINE</option>
              <option value="BILLING">BILLING</option>
              <option value="UPDATES">UPDATES</option>
              <option value="ORGANIZATION">ORGANIZATION</option>
            </select>
          </div>
        </div>

        {articles.length === 0 ? (
          <div className="text-xs text-[#64748B] py-2">No matching knowledge base articles found.</div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            {articles.map((kb) => (
              <div key={kb.id} className="p-4 bg-slate-50 border border-[#E2E8F0] rounded-lg space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] font-medium text-[#1E40AF]">
                    {kb.category}{kb.productName ? ` · ${kb.productName}` : ''}
                  </span>
                  <span className="font-mono text-[11px] text-[#64748B]">
                    {new Date(kb.updatedAt).toLocaleDateString()}
                  </span>
                </div>
                <div className="text-sm font-semibold text-[#0F172A]">{kb.title}</div>
                <p className="text-[#475569] leading-relaxed">{kb.summary}</p>
                <ol className="list-decimal list-inside space-y-1 text-[#334155] pt-1">
                  {kb.steps.map((step, idx) => (
                    <li key={idx}>{step}</li>
                  ))}
                </ol>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
