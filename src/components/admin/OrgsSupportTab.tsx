import React, { useEffect, useState } from 'react';
import { Download, Eye, FileText, Image as ImageIcon, Lock, X } from 'lucide-react';
import { ADMIN_UI } from './constants';
import type {
  AccountRecoveryRequest,
  AdminPermission,
  Organization,
  RecoveryAttachment,
  SupportTicket,
} from '../../types';

export type OrgSubTab = 'ORGS' | 'RECOVERY' | 'TICKETS';

interface OrgsSupportTabProps {
  authToken: string;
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
  preferredSubTab?: OrgSubTab;
}

export const OrgsSupportTab: React.FC<OrgsSupportTabProps> = ({
  authToken,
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
  preferredSubTab,
}) => {
  const [subTab, setSubTab] = useState<OrgSubTab>(preferredSubTab ?? 'ORGS');
  const [previewDoc, setPreviewDoc] = useState<{
    attachment: RecoveryAttachment;
    objectUrl: string;
  } | null>(null);
  const [attachmentBusyId, setAttachmentBusyId] = useState<string | null>(null);
  const [attachmentError, setAttachmentError] = useState<string | null>(null);

  useEffect(() => {
    if (preferredSubTab) {
      setSubTab(preferredSubTab);
    }
  }, [preferredSubTab]);

  useEffect(() => {
    return () => {
      if (previewDoc?.objectUrl) {
        URL.revokeObjectURL(previewDoc.objectUrl);
      }
    };
  }, [previewDoc]);

  useEffect(() => {
    if (!previewDoc) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPreviewDoc(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [previewDoc]);

  const formatFileSize = (bytes: number): string => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  const fetchAttachmentBlob = async (recId: string, att: RecoveryAttachment, download = false): Promise<Blob> => {
    const res = await fetch(
      `/api/v1/admin/recovery/${encodeURIComponent(recId)}/attachments/${encodeURIComponent(att.id)}${
        download ? '?download=1' : ''
      }`,
      {
        headers: {
          Authorization: `Bearer ${authToken}`,
        },
      },
    );
    if (!res.ok) {
      const errData = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(errData.error || 'Could not load attachment.');
    }
    return await res.blob();
  };

  const handlePreviewAttachment = async (recId: string, att: RecoveryAttachment) => {
    setAttachmentError(null);
    setAttachmentBusyId(att.id);
    try {
      const blob = await fetchAttachmentBlob(recId, att, false);
      const objectUrl = URL.createObjectURL(blob);
      setPreviewDoc((prev) => {
        if (prev?.objectUrl) URL.revokeObjectURL(prev.objectUrl);
        return { attachment: att, objectUrl };
      });
    } catch (err) {
      setAttachmentError(err instanceof Error ? err.message : 'Unable to open attachment.');
    } finally {
      setAttachmentBusyId(null);
    }
  };

  const handleDownloadAttachment = async (recId: string, att: RecoveryAttachment) => {
    setAttachmentError(null);
    setAttachmentBusyId(att.id);
    try {
      const blob = await fetchAttachmentBlob(recId, att, true);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = att.fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      setAttachmentError(err instanceof Error ? err.message : 'Unable to download attachment.');
    } finally {
      setAttachmentBusyId(null);
    }
  };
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
                        disabled={org.verificationStatus === 'VERIFIED'}
                        onClick={() => onOrgVerification(org.id, 'VERIFIED')}
                        className={ADMIN_UI.btnPositive}
                      >
                        {org.verificationStatus === 'VERIFIED' ? 'Verified' : 'Verify Org'}
                      </button>
                      <button
                        type="button"
                        disabled={org.verificationStatus === 'REJECTED'}
                        onClick={() => onOrgVerification(org.id, 'REJECTED')}
                        className={ADMIN_UI.btnDangerOutline}
                      >
                        {org.verificationStatus === 'REJECTED' ? 'Rejected' : 'Reject'}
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
            {attachmentError && (
              <div className="mx-6 mt-4 p-2.5 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">
                {attachmentError}
              </div>
            )}
            <div className={ADMIN_UI.dividerList}>
              {recoveryRequests.length === 0 ? (
                <div className="p-8 text-center text-slate-500">No account recovery requests submitted.</div>
              ) : (
                recoveryRequests.map((rec) => (
                  <div key={rec.id} className="px-6 py-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="space-y-1.5 min-w-0 flex-1">
                      <div className="font-medium text-slate-900">
                        {rec.applicantName} <span className="text-slate-500">({rec.emailOrMobile})</span> · ID:{' '}
                        <span className="font-mono">{rec.identityDocRef}</span>
                      </div>
                      <div className="text-slate-600">{rec.handwrittenApplicationSummary}</div>
                      {Array.isArray(rec.attachments) && rec.attachments.length > 0 && (
                        <div className="pt-1 flex flex-wrap gap-2">
                          {rec.attachments.map((att) => {
                            const isPdf = att.mimeType === 'application/pdf';
                            const busy = attachmentBusyId === att.id;
                            return (
                              <div
                                key={att.id}
                                className="inline-flex items-center gap-2 px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-[11px]"
                              >
                                {isPdf ? (
                                  <FileText className="w-3.5 h-3.5 text-red-600 shrink-0" />
                                ) : (
                                  <ImageIcon className="w-3.5 h-3.5 text-[#1E40AF] shrink-0" />
                                )}
                                <span className="font-medium text-slate-900 max-w-[160px] truncate" title={att.fileName}>
                                  {att.fileName}
                                </span>
                                <span className="font-mono text-slate-500 tabular-nums">
                                  {formatFileSize(att.sizeBytes)}
                                </span>
                                {canVerifyOrgs && (
                                  <>
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => handlePreviewAttachment(rec.id, att)}
                                      className="inline-flex items-center gap-1 text-[#1E40AF] hover:underline font-medium disabled:opacity-50 cursor-pointer"
                                    >
                                      <Eye className="w-3 h-3" />
                                      <span>View</span>
                                    </button>
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => handleDownloadAttachment(rec.id, att)}
                                      className="inline-flex items-center gap-1 text-slate-600 hover:text-slate-900 font-medium disabled:opacity-50 cursor-pointer"
                                    >
                                      <Download className="w-3 h-3" />
                                      <span>Save</span>
                                    </button>
                                  </>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                      <div className="text-[11px] font-mono text-slate-400 tabular-nums">
                        Submitted {rec.createdAt ? new Date(rec.createdAt).toLocaleString() : '—'}
                        {rec.reviewedBy ? ` · Reviewed by ${rec.reviewedBy}` : ''}
                      </div>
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
                          disabled={!(ticketReplies[tkt.id] ?? '').trim()}
                          onClick={() =>
                            onUpdateTicket(
                              tkt.id,
                              tkt.status === 'OPEN' ? 'IN_PROGRESS' : tkt.status,
                              ticketReplies[tkt.id],
                            )
                          }
                          className={ADMIN_UI.btnSecondary}
                        >
                          Send Reply
                        </button>
                        <button
                          type="button"
                          disabled={tkt.status === 'RESOLVED' && !(ticketReplies[tkt.id] ?? '').trim()}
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
      {previewDoc && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setPreviewDoc(null);
            }
          }}
          className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4"
        >
          <div className="bg-white border border-slate-200 rounded-xl max-w-3xl w-full p-5 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 className="font-display text-sm font-semibold text-slate-900 truncate">
                  {previewDoc.attachment.fileName}
                </h3>
                <div className="text-[11px] font-mono text-slate-500">
                  {previewDoc.attachment.mimeType} · {formatFileSize(previewDoc.attachment.sizeBytes)}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={previewDoc.objectUrl}
                  download={previewDoc.attachment.fileName}
                  className={ADMIN_UI.btnSecondary}
                >
                  Download
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewDoc(null)}
                  className="p-1.5 text-slate-500 hover:text-slate-900 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            {previewDoc.attachment.mimeType === 'application/pdf' ? (
              <iframe
                title={previewDoc.attachment.fileName}
                src={previewDoc.objectUrl}
                className="w-full h-[70vh] rounded-lg border border-slate-200 bg-slate-50"
              />
            ) : (
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 flex items-center justify-center">
                <img
                  src={previewDoc.objectUrl}
                  alt={previewDoc.attachment.fileName}
                  className="max-w-full max-h-[70vh] object-contain rounded"
                />
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
