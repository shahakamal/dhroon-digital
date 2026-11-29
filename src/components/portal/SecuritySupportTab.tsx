import React from 'react';
import { BookOpen } from 'lucide-react';
import type { KnowledgeArticle, PublicUser, SupportTicket, UserSessionRecord } from '../../types';

interface SecuritySupportTabProps {
  user: PublicUser;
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
}

export const SecuritySupportTab: React.FC<SecuritySupportTabProps> = ({
  user,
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
}) => {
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
              <option value="Vektor Ledger Pro">Vektor Ledger Pro</option>
              <option value="Vektor StructCAD">Vektor StructCAD</option>
              <option value="Vektor ClinicOps">Vektor ClinicOps</option>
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
