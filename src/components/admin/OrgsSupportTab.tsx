import React, { useState } from 'react';
import { Lock } from 'lucide-react';
import { ADMIN_UI } from './constants';
import type {
  AccountRecoveryRequest,
  AdminPermission,
  Organization,
  SupportTicket,
} from '../../types';

interface OrgsSupportTabProps {
  organizations: Organization[];
  recoveryRequests: AccountRecoveryRequest[];
  supportTickets: SupportTicket[];
  ticketReplies: Record<string, string>;
  hasPermission: (perm: AdminPermission) => boolean;
  onOrgVerification: (orgId: string, decision: 'VERIFIED' | 'REJECTED') => void;
  onSuccessionDecision: (orgId: string, reqId: string, decision: 'APPROVED' | 'REJECTED') => void;
  onClosureDecision: (orgId: string, closureId: string, decision: 'APPROVED' | 'REJECTED') => void;
  onRecoveryDecision: (recId: string, decision: 'APPROVED' | 'REJECTED') => void;
  onTicketReplyChange: (ticketId: string, value: string) => void;
  onUpdateTicket: (
    ticketId: string,
    status: 'OPEN' | 'IN_PROGRESS' | 'ESCALATED' | 'RESOLVED',
    reply?: string,
  ) => void;
}

type OrgSubTab = 'ORGS' | 'RECOVERY' | 'TICKETS';

export const OrgsSupportTab: React.FC<OrgsSupportTabProps> = ({
  organizations,
  recoveryRequests,
  supportTickets,
  ticketReplies,
  hasPermission,
  onOrgVerification,
  onSuccessionDecision,
  onClosureDecision,
  onRecoveryDecision,
  onTicketReplyChange,
  onUpdateTicket,
}) => {
  const [subTab, setSubTab] = useState<OrgSubTab>('ORGS');
  const canVerifyOrgs = hasPermission('orgs:verify');
  const canManageSupport = hasPermission('support:manage');

  const pendingOrgs = organizations.filter((o) => o.verificationStatus === 'PENDING_REVIEW').length;
  const pendingRecovery = recoveryRequests.filter((r) => r.status === 'PENDING_REVIEW').length;
  const openTickets = supportTickets.filter((t) => t.status !== 'RESOLVED').length;

  return (
    <div className="space-y-5">
      <div className={ADMIN_UI.subTabTrack}>
        <button
          type="button"
          onClick={() => setSubTab('ORGS')}
          className={ADMIN_UI.subTabBtn(subTab === 'ORGS')}
        >
          Organizations{pendingOrgs > 0 ? ` (${pendingOrgs} pending)` : ` (${organizations.length})`}
        </button>
        <button
          type="button"
          onClick={() => setSubTab('RECOVERY')}
          className={ADMIN_UI.subTabBtn(subTab === 'RECOVERY')}
        >
          Account Recovery{pendingRecovery > 0 ? ` (${pendingRecovery})` : ` (${recoveryRequests.length})`}
        </button>
        <button
          type="button"
          onClick={() => setSubTab('TICKETS')}
          className={ADMIN_UI.subTabBtn(subTab === 'TICKETS')}
        >
          Support Tickets{openTickets > 0 ? ` (${openTickets} open)` : ` (${supportTickets.length})`}
        </button>
      </div>

      {subTab === 'ORGS' && (
        <div className="space-y-5">
          {!canVerifyOrgs && (
            <div className={ADMIN_UI.readOnlyBanner}>
              <Lock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <span>Read-only access: your role does not include organization verification or CEO transfer permissions.</span>
            </div>
          )}

          {organizations.length === 0 ? (
            <div className={`${ADMIN_UI.card} p-8 text-center text-xs text-slate-500`}>
              No organizations registered yet.
            </div>
          ) : (
            organizations.map((org) => (
              <div key={org.id} className={`${ADMIN_UI.card} overflow-hidden`}>
                <div className={ADMIN_UI.cardHeader}>
                  <div>
                    <div className="font-display text-sm font-semibold text-slate-900">{org.name}</div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      CEO: {org.ceoName} · {org.country} · Status:{' '}
                      <span
                        className={`font-mono font-medium ${
                          org.verificationStatus === 'VERIFIED'
                            ? 'text-emerald-700'
                            : org.verificationStatus === 'PENDING_REVIEW'
                            ? 'text-amber-700'
                            : 'text-red-700'
                        }`}
                      >
                        {org.verificationStatus}
                      </span>{' '}
                      · Docs: <span className="font-mono tabular-nums">{org.documents.length}</span>
                    </div>
                  </div>
                  {canVerifyOrgs && (
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => onOrgVerification(org.id, 'VERIFIED')}
                        className={ADMIN_UI.btnPositive}
                      >
                        Verify Org
                      </button>
                      <button
                        type="button"
                        onClick={() => onOrgVerification(org.id, 'REJECTED')}
                        className={ADMIN_UI.btnDangerOutline}
                      >
                        Reject
                      </button>
                    </div>
                  )}
                </div>

                {(org.successionRequests.length > 0 || org.closureRequests.length > 0) && (
                  <div className={`${ADMIN_UI.dividerList} bg-slate-50/50`}>
                    {org.successionRequests.map((s) => (
                      <div key={s.id} className="px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div>
                          <div className="font-medium text-slate-900">
                            CEO Transfer ({s.type}): {s.proposedNewCeoName} ({s.proposedNewCeoEmail})
                          </div>
                          <div className="text-slate-500 mt-0.5">
                            Doc: {s.supportingDocRef} · {s.reason}
                          </div>
                        </div>
                        {s.status === 'PENDING_SUPER_ADMIN' && canVerifyOrgs ? (
                          <div className="flex gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => onSuccessionDecision(org.id, s.id, 'APPROVED')}
                              className={ADMIN_UI.btnPrimary}
                            >
                              Approve Transfer
                            </button>
                            <button
                              type="button"
                              onClick={() => onSuccessionDecision(org.id, s.id, 'REJECTED')}
                              className={ADMIN_UI.btnDangerOutline}
                            >
                              Reject
                            </button>
                          </div>
                        ) : (
                          <span className="font-mono text-slate-600 shrink-0">{s.status}</span>
                        )}
                      </div>
                    ))}

                    {org.closureRequests.map((c) => (
                      <div key={c.id} className="px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div>
                          <div className="font-medium text-slate-900">Closure Request: {c.reason}</div>
                          <div className="text-slate-500 mt-0.5 tabular-nums">Export window: {c.exportWindowDays} days</div>
                        </div>
                        {c.status === 'PENDING_SUPER_ADMIN' && canVerifyOrgs ? (
                          <div className="flex gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => onClosureDecision(org.id, c.id, 'APPROVED')}
                              className={ADMIN_UI.btnPrimary}
                            >
                              Approve Closure
                            </button>
                            <button
                              type="button"
                              onClick={() => onClosureDecision(org.id, c.id, 'REJECTED')}
                              className={ADMIN_UI.btnDangerOutline}
                            >
                              Reject
                            </button>
                          </div>
                        ) : (
                          <span className="font-mono text-slate-600 shrink-0">{c.status}</span>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {subTab === 'RECOVERY' && (
        <div className="space-y-4">
          {!canVerifyOrgs && (
            <div className={ADMIN_UI.readOnlyBanner}>
              <Lock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <span>Read-only access: your role cannot approve or reject account recovery applications.</span>
            </div>
          )}

          <div className={`${ADMIN_UI.card} overflow-hidden`}>
            <div className={ADMIN_UI.cardHeader}>
              <div>
                <h2 className={ADMIN_UI.sectionTitle}>Account Recovery Applications</h2>
                <p className={ADMIN_UI.sectionDesc}>
                  Verify applicant identity references and handwritten requests before granting recovery.
                </p>
              </div>
              <span className="font-mono text-xs text-slate-500 tabular-nums">{recoveryRequests.length} total</span>
            </div>
            <div className={ADMIN_UI.dividerList}>
              {recoveryRequests.length === 0 ? (
                <div className="p-8 text-center text-slate-500">No account recovery requests submitted.</div>
              ) : (
                recoveryRequests.map((rec) => (
                  <div key={rec.id} className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <div className="font-medium text-slate-900">
                        {rec.applicantName} <span className="text-slate-500">({rec.emailOrMobile})</span> · ID:{' '}
                        <span className="font-mono">{rec.identityDocRef}</span>
                      </div>
                      <div className="text-slate-600 mt-0.5">{rec.handwrittenApplicationSummary}</div>
                    </div>
                    {rec.status === 'PENDING_REVIEW' && canVerifyOrgs ? (
                      <div className="flex gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => onRecoveryDecision(rec.id, 'APPROVED')}
                          className={ADMIN_UI.btnPositive}
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => onRecoveryDecision(rec.id, 'REJECTED')}
                          className={ADMIN_UI.btnDangerOutline}
                        >
                          Reject
                        </button>
                      </div>
                    ) : (
                      <span className="font-mono text-slate-600 shrink-0">{rec.status}</span>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {subTab === 'TICKETS' && (
        <div className="space-y-4">
          {!canManageSupport && (
            <div className={ADMIN_UI.readOnlyBanner}>
              <Lock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <span>Read-only access: your role does not include support ticket reply or status permissions.</span>
            </div>
          )}

          <div className={`${ADMIN_UI.card} overflow-hidden`}>
            <div className={ADMIN_UI.cardHeader}>
              <div>
                <h2 className={ADMIN_UI.sectionTitle}>Customer Support Queue</h2>
                <p className={ADMIN_UI.sectionDesc}>
                  Respond to customer inquiries, escalate incidents, or mark tickets resolved.
                </p>
              </div>
              <span className="font-mono text-xs text-slate-500 tabular-nums">{supportTickets.length} tickets</span>
            </div>
            {supportTickets.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">No support tickets yet.</div>
            ) : (
              <div className={ADMIN_UI.dividerList}>
                {supportTickets.map((tkt) => (
                  <div key={tkt.id} className="px-6 py-4 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <span className="font-mono font-semibold text-slate-900">{tkt.ticketNumber}</span>
                        <span className="text-slate-300 mx-2" aria-hidden="true">·</span>
                        <span className="font-semibold text-slate-900">{tkt.subject}</span>{' '}
                        <span className="text-slate-500">({tkt.productName})</span>
                      </div>
                      {canManageSupport ? (
                        <select
                          aria-label={`Status for ticket ${tkt.ticketNumber}`}
                          value={tkt.status}
                          onChange={(e) =>
                            onUpdateTicket(
                              tkt.id,
                              e.target.value as 'OPEN' | 'IN_PROGRESS' | 'ESCALATED' | 'RESOLVED',
                            )
                          }
                          className={`${ADMIN_UI.select} font-mono py-1.5 w-fit`}
                        >
                          <option value="OPEN">OPEN</option>
                          <option value="IN_PROGRESS">IN_PROGRESS</option>
                          <option value="ESCALATED">ESCALATED</option>
                          <option value="RESOLVED">RESOLVED</option>
                        </select>
                      ) : (
                        <span className="font-mono text-slate-600">{tkt.status}</span>
                      )}
                    </div>
                    <p className="text-slate-600 leading-relaxed">{tkt.lastMessage}</p>
                    {canManageSupport && (
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          placeholder="Write reply..."
                          value={ticketReplies[tkt.id] ?? ''}
                          onChange={(e) => onTicketReplyChange(tkt.id, e.target.value)}
                          className={`${ADMIN_UI.input} flex-1`}
                        />
                        <button
                          type="button"
                          onClick={() => onUpdateTicket(tkt.id, 'RESOLVED', ticketReplies[tkt.id])}
                          className={ADMIN_UI.btnPrimary}
                        >
                          Reply & Resolve
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
