import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Database,
  Download,
  KeyRound,
  Lock,
  Megaphone,
  MessageSquare,
  Search,
  Send,
  Sliders,
} from 'lucide-react';
import { apiRequest } from '../../api/client';
import { ADMIN_UI } from './constants';
import type {
  AdminPermission,
  AuditLogEntry,
  BackupConfig,
  DomainConfig,
  MaintenanceConfig,
  SecurityAlert,
  SmsDeliveryLog,
} from '../../types';

export interface BannerFormState {
  enabled: boolean;
  tone: 'INFO' | 'WARNING' | 'CRITICAL';
  message: string;
  startsAt: string;
  endsAt: string;
  linkLabel: string;
  linkUrl: string;
  maintenanceNotice: string;
}

interface AuditMaintenanceTabProps {
  authToken: string;
  hasPermission: (perm: AdminPermission) => boolean;
  simplifiedAuditOnly?: boolean;
  bannerForm: BannerFormState;
  onBannerFormChange: React.Dispatch<React.SetStateAction<BannerFormState>>;
  onSaveBannerAndNotice: (e: React.FormEvent) => void;
  maintenance: MaintenanceConfig;
  onToggleMaintenance: (patch: Partial<MaintenanceConfig>) => void;
  backupConfig: BackupConfig;
  backupBusy: boolean;
  onUpdateBackupConfig: (patch: { autoScheduleEnabled?: boolean; intervalHours?: number }) => void;
  onExportBackup: () => void;
  securityAlerts: SecurityAlert[];
  unackedAlertsCount: number;
  onAcknowledgeAlert: (alertId: string) => void;
  smsDeliveryLogs: SmsDeliveryLog[];
  smsGatewayConfigured: boolean;
  onSendTestSms: (recipient: string, message: string) => Promise<void>;
  domainForm: DomainConfig;
  onDomainFormChange: React.Dispatch<React.SetStateAction<DomainConfig>>;
  onSaveDomains: (e: React.FormEvent) => void;
  auditLogs: AuditLogEntry[];
  auditVerification: { valid: boolean; checkedCount: number; brokenAtSeq?: number };
  onVerifyAuditChain: () => void;
  auditSearch: string;
  onAuditSearchChange: (q: string) => void;
  auditActorFilter: string;
  onAuditActorFilterChange: (actor: string) => void;
  auditDateFrom: string;
  onAuditDateFromChange: (date: string) => void;
  auditDateTo: string;
  onAuditDateToChange: (date: string) => void;
}

export const AuditMaintenanceTab: React.FC<AuditMaintenanceTabProps> = ({
  authToken,
  hasPermission,
  simplifiedAuditOnly = false,
  bannerForm,
  onBannerFormChange,
  onSaveBannerAndNotice,
  maintenance,
  onToggleMaintenance,
  backupConfig,
  backupBusy,
  onUpdateBackupConfig,
  onExportBackup,
  securityAlerts,
  unackedAlertsCount,
  onAcknowledgeAlert,
  smsDeliveryLogs,
  smsGatewayConfigured,
  onSendTestSms,
  domainForm,
  onDomainFormChange,
  onSaveDomains,
  auditLogs,
  auditVerification,
  onVerifyAuditChain,
  auditSearch,
  onAuditSearchChange,
  auditActorFilter,
  onAuditActorFilterChange,
  auditDateFrom,
  onAuditDateFromChange,
  auditDateTo,
  onAuditDateToChange,
}) => {
  const [subTab, setSubTab] = useState<'SECURITY' | 'SMS_LOGS' | 'BACKUPS_MAINT' | 'DOMAINS_BANNER'>('SECURITY');
  const [showAllAlerts, setShowAllAlerts] = useState(false);
  const [showAllLogs, setShowAllLogs] = useState(false);
  const [smsPurposeFilter, setSmsPurposeFilter] = useState('ALL');
  const [smsStatusFilter, setSmsStatusFilter] = useState<'ALL' | 'SENT' | 'FAILED'>('ALL');
  const [testSmsRecipient, setTestSmsRecipient] = useState('');
  const [testSmsMessage, setTestSmsMessage] = useState('Dhroon Digital live SMS gateway diagnostic check.');
  const [testSmsBusy, setTestSmsBusy] = useState(false);
  const [mfaState, setMfaState] = useState<{ mfaEnabled: boolean; envManaged: boolean } | null>(null);
  const [mfaSetup, setMfaSetup] = useState<{ secret: string; otpauthUri: string } | null>(null);
  const [mfaVerifyCode, setMfaVerifyCode] = useState('');
  const [mfaDisablePassword, setMfaDisablePassword] = useState('');
  const [mfaDisableCode, setMfaDisableCode] = useState('');
  const [mfaBusy, setMfaBusy] = useState(false);
  const [mfaNotice, setMfaNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [secretCopied, setSecretCopied] = useState(false);

  const canEditSystemSettings = hasPermission('system:settings');
  const showSystemSettingsTabs = canEditSystemSettings && !simplifiedAuditOnly;
  const canAckAlerts = canEditSystemSettings || hasPermission('admins:manage');

  const handleTestSmsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTestSmsBusy(true);
    try {
      await onSendTestSms(testSmsRecipient, testSmsMessage);
      setTestSmsRecipient('');
    } finally {
      setTestSmsBusy(false);
    }
  };

  const loadMfaState = useCallback(() => {
    apiRequest<{ mfaEnabled: boolean; envManaged: boolean }>('/api/v1/auth/admin/mfa', {
      token: authToken,
    })
      .then(setMfaState)
      .catch(() => {});
  }, [authToken]);

  useEffect(() => {
    loadMfaState();
  }, [loadMfaState]);

  useEffect(() => {
    if (!showSystemSettingsTabs && subTab !== 'SECURITY') {
      setSubTab('SECURITY');
    }
  }, [showSystemSettingsTabs, subTab]);

  const handleStartMfaSetup = async () => {
    setMfaNotice(null);
    setMfaBusy(true);
    try {
      const res = await apiRequest<{ secret: string; otpauthUri: string }>('/api/v1/auth/admin/mfa/setup', {
        method: 'POST',
        token: authToken,
      });
      setMfaSetup(res);
      setMfaVerifyCode('');
    } catch (err) {
      setMfaNotice({ type: 'error', text: err instanceof Error ? err.message : 'Unable to start 2FA setup.' });
    } finally {
      setMfaBusy(false);
    }
  };

  const handleConfirmMfaSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setMfaNotice(null);
    setMfaBusy(true);
    try {
      await apiRequest('/api/v1/auth/admin/mfa/verify', {
        method: 'POST',
        token: authToken,
        body: { code: mfaVerifyCode },
      });
      setMfaSetup(null);
      setMfaVerifyCode('');
      setMfaNotice({ type: 'success', text: '6-digit Authenticator 2FA is now active on your Super Admin sign-in.' });
      loadMfaState();
    } catch (err) {
      setMfaNotice({ type: 'error', text: err instanceof Error ? err.message : 'Verification failed.' });
    } finally {
      setMfaBusy(false);
    }
  };

  const handleDisableMfa = async (e: React.FormEvent) => {
    e.preventDefault();
    setMfaNotice(null);
    setMfaBusy(true);
    try {
      await apiRequest('/api/v1/auth/admin/mfa/disable', {
        method: 'POST',
        token: authToken,
        body: { password: mfaDisablePassword, code: mfaDisableCode },
      });
      setMfaDisablePassword('');
      setMfaDisableCode('');
      setMfaNotice({ type: 'success', text: 'Authenticator 2FA has been disabled.' });
      loadMfaState();
    } catch (err) {
      setMfaNotice({ type: 'error', text: err instanceof Error ? err.message : 'Could not disable 2FA.' });
    } finally {
      setMfaBusy(false);
    }
  };

  const uniqueActors = Array.from(new Set(auditLogs.map((l) => l.actorName))).sort();
  const filteredLogs = auditLogs.filter((log) => {
    if (auditActorFilter !== 'ALL' && log.actorName !== auditActorFilter) return false;
    const day = log.timestamp.slice(0, 10);
    if (auditDateFrom && day < auditDateFrom) return false;
    if (auditDateTo && day > auditDateTo) return false;
    if (auditSearch.trim()) {
      const q = auditSearch.trim().toLowerCase();
      return (
        log.action.toLowerCase().includes(q) ||
        log.actorName.toLowerCase().includes(q) ||
        log.summary.toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="space-y-5">
      {showSystemSettingsTabs ? (
        <div className={ADMIN_UI.subTabTrack}>
          <button
            type="button"
            onClick={() => setSubTab('SECURITY')}
            className={ADMIN_UI.subTabBtn(subTab === 'SECURITY')}
          >
            Alerts & Audit Log{unackedAlertsCount > 0 ? ` (${unackedAlertsCount})` : ''}
          </button>
          <button
            type="button"
            onClick={() => setSubTab('SMS_LOGS')}
            className={ADMIN_UI.subTabBtn(subTab === 'SMS_LOGS')}
          >
            SMS &amp; OTP Logs ({smsDeliveryLogs.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('BACKUPS_MAINT')}
            className={ADMIN_UI.subTabBtn(subTab === 'BACKUPS_MAINT')}
          >
            Backups &amp; Maintenance
          </button>
          <button
            type="button"
            onClick={() => setSubTab('DOMAINS_BANNER')}
            className={ADMIN_UI.subTabBtn(subTab === 'DOMAINS_BANNER')}
          >
            Banner &amp; Domains
          </button>
        </div>
      ) : (
        <div className={ADMIN_UI.readOnlyBanner}>
          <Lock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
          <span>Auditor view: displaying security alerts and SHA-256 tamper-evident audit logs. System settings remain restricted.</span>
        </div>
      )}

      {subTab === 'SMS_LOGS' && (
        <div className="space-y-5">
          <div className={`${ADMIN_UI.card} p-6 space-y-4 text-xs`}>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-slate-700" />
                <div>
                  <h2 className={ADMIN_UI.sectionTitle}>SMS Gateway Diagnostics &amp; Live Test</h2>
                  <p className={ADMIN_UI.sectionDesc}>
                    Verify live SMS gateway reachability on your VPS without revealing customer OTP codes.
                  </p>
                </div>
              </div>
              <span
                className={`font-mono font-semibold ${
                  smsGatewayConfigured ? 'text-emerald-700' : 'text-amber-700'
                }`}
              >
                {smsGatewayConfigured ? 'GATEWAY CONFIGURED' : 'SANDBOX PREVIEW MODE'}
              </span>
            </div>

            {canEditSystemSettings && (
              <form onSubmit={handleTestSmsSubmit} className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
                <div>
                  <label className="block font-medium text-slate-600 mb-1.5">Recipient (E.164)</label>
                  <input
                    type="text"
                    required
                    value={testSmsRecipient}
                    onChange={(e) => setTestSmsRecipient(e.target.value)}
                    placeholder="+88017XXXXXXXX"
                    className={`${ADMIN_UI.input} font-mono`}
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block font-medium text-slate-600 mb-1.5">Test Message (max 160 chars)</label>
                  <input
                    type="text"
                    required
                    maxLength={160}
                    value={testSmsMessage}
                    onChange={(e) => setTestSmsMessage(e.target.value)}
                    className={ADMIN_UI.input}
                  />
                </div>
                <button type="submit" disabled={testSmsBusy} className={ADMIN_UI.btnPrimary}>
                  <Send className="w-3.5 h-3.5" />
                  <span>{testSmsBusy ? 'Sending...' : 'Send Test SMS'}</span>
                </button>
              </form>
            )}
          </div>

          <div className={`${ADMIN_UI.card} overflow-hidden`}>
            <div className={ADMIN_UI.cardHeader}>
              <div>
                <h2 className={ADMIN_UI.sectionTitle}>SMS &amp; OTP Delivery History</h2>
                <p className={ADMIN_UI.sectionDesc}>
                  Latest 200 masked dispatches across registration, login, recovery, and admin diagnostics.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <select
                  aria-label="Filter SMS logs by purpose"
                  value={smsPurposeFilter}
                  onChange={(e) => setSmsPurposeFilter(e.target.value)}
                  className={`${ADMIN_UI.select} font-mono py-1.5`}
                >
                  <option value="ALL">All Purposes</option>
                  <option value="REGISTER">REGISTER</option>
                  <option value="SIGN_IN">SIGN_IN</option>
                  <option value="PORTAL_VERIFY">PORTAL_VERIFY</option>
                  <option value="PASSWORD_RESET">PASSWORD_RESET</option>
                  <option value="ACCOUNT_RECOVERY">ACCOUNT_RECOVERY</option>
                  <option value="ADMIN_TEST">ADMIN_TEST</option>
                </select>
                <select
                  aria-label="Filter SMS logs by status"
                  value={smsStatusFilter}
                  onChange={(e) => setSmsStatusFilter(e.target.value as 'ALL' | 'SENT' | 'FAILED')}
                  className={`${ADMIN_UI.select} font-mono py-1.5`}
                >
                  <option value="ALL">All Statuses</option>
                  <option value="SENT">SENT</option>
                  <option value="FAILED">FAILED</option>
                </select>
              </div>
            </div>

            <div className={ADMIN_UI.dividerList}>
              {(() => {
                const filteredSms = smsDeliveryLogs.filter((l) => {
                  if (smsPurposeFilter !== 'ALL' && l.purpose !== smsPurposeFilter) return false;
                  if (smsStatusFilter !== 'ALL' && l.status !== smsStatusFilter) return false;
                  return true;
                });
                if (filteredSms.length === 0) {
                  return (
                    <div className="p-8 text-center text-slate-500">
                      No SMS or OTP delivery logs match your filter.
                    </div>
                  );
                }
                return filteredSms.map((log) => (
                  <div key={log.id} className="px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-semibold text-slate-900">{log.maskedRecipient}</span>
                        <span className="font-mono text-slate-600">{log.purpose}</span>
                        <span
                          className={`font-mono font-semibold ${
                            log.deliveryMode === 'SMS_GATEWAY' ? 'text-[#1E40AF]' : 'text-amber-700'
                          }`}
                        >
                          {log.deliveryMode}
                        </span>
                        <span
                          className={`font-mono font-semibold ${
                            log.status === 'SENT' ? 'text-emerald-700' : 'text-red-700'
                          }`}
                        >
                          {log.status}
                        </span>
                      </div>
                      <div className="text-slate-700">{log.summary}</div>
                    </div>
                    <div className="text-[11px] font-mono text-slate-500 tabular-nums shrink-0 text-right">
                      <div>{new Date(log.createdAt).toLocaleString()}</div>
                      {log.messageId && <div>ID: {log.messageId}</div>}
                    </div>
                  </div>
                ));
              })()}
            </div>
          </div>
        </div>
      )}

      {subTab === 'DOMAINS_BANNER' && (
        <div className="space-y-5">
          {!canEditSystemSettings && (
            <div className={ADMIN_UI.readOnlyBanner}>
              <Lock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <span>Read-only access: system settings permission is required to modify storefront banners or domain routing.</span>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className={`${ADMIN_UI.card} p-6 space-y-5`}>
              <div className="flex items-center gap-2">
                <Megaphone className="w-4 h-4 text-slate-700" />
                <h2 className={ADMIN_UI.sectionTitle}>Public Storefront Banner & Notice Editor</h2>
              </div>
              <form onSubmit={onSaveBannerAndNotice} className="space-y-3.5 text-xs">
                <label className="flex items-center justify-between py-2.5 px-3.5 bg-slate-50 border border-slate-200 rounded-lg cursor-pointer">
                  <span className="font-medium text-slate-900">Show Public Announcement Banner</span>
                  <input
                    type="checkbox"
                    disabled={!canEditSystemSettings}
                    checked={bannerForm.enabled}
                    onChange={(e) => onBannerFormChange((p) => ({ ...p, enabled: e.target.checked }))}
                  />
                </label>
                <div>
                  <label className="block font-medium text-slate-600 mb-1.5">Banner Severity / Tone</label>
                  <select
                    disabled={!canEditSystemSettings}
                    value={bannerForm.tone}
                    onChange={(e) =>
                      onBannerFormChange((p) => ({
                        ...p,
                        tone: e.target.value as 'INFO' | 'WARNING' | 'CRITICAL',
                      }))
                    }
                    className={`${ADMIN_UI.select} w-full`}
                  >
                    <option value="INFO">INFO (Blue Announcement)</option>
                    <option value="WARNING">WARNING (Amber Advisory)</option>
                    <option value="CRITICAL">CRITICAL (Red Incident Alert)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-600 mb-1.5">Public Banner Text</label>
                  <input
                    type="text"
                    disabled={!canEditSystemSettings}
                    value={bannerForm.message}
                    onChange={(e) => onBannerFormChange((p) => ({ ...p, message: e.target.value }))}
                    placeholder="Announcement shown at top of dhroon.digital..."
                    className={ADMIN_UI.input}
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-medium text-slate-600 mb-1.5">Schedule Starts (optional)</label>
                    <input
                      type="datetime-local"
                      disabled={!canEditSystemSettings}
                      value={bannerForm.startsAt}
                      onChange={(e) => onBannerFormChange((p) => ({ ...p, startsAt: e.target.value }))}
                      className={`${ADMIN_UI.input} font-mono`}
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-600 mb-1.5">Schedule Ends (optional)</label>
                    <input
                      type="datetime-local"
                      disabled={!canEditSystemSettings}
                      value={bannerForm.endsAt}
                      onChange={(e) => onBannerFormChange((p) => ({ ...p, endsAt: e.target.value }))}
                      className={`${ADMIN_UI.input} font-mono`}
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-medium text-slate-600 mb-1.5">CTA Button Label (optional)</label>
                    <input
                      type="text"
                      disabled={!canEditSystemSettings}
                      value={bannerForm.linkLabel}
                      onChange={(e) => onBannerFormChange((p) => ({ ...p, linkLabel: e.target.value }))}
                      placeholder="e.g. View Release Notes"
                      maxLength={60}
                      className={ADMIN_UI.input}
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-600 mb-1.5">CTA Link (https:// or #anchor)</label>
                    <input
                      type="text"
                      disabled={!canEditSystemSettings}
                      value={bannerForm.linkUrl}
                      onChange={(e) => onBannerFormChange((p) => ({ ...p, linkUrl: e.target.value }))}
                      placeholder="#catalog or https://..."
                      className={`${ADMIN_UI.input} font-mono`}
                    />
                  </div>
                </div>
                <div>
                  <label className="block font-medium text-slate-600 mb-1.5">Maintenance Window Notice</label>
                  <input
                    type="text"
                    disabled={!canEditSystemSettings}
                    value={bannerForm.maintenanceNotice}
                    onChange={(e) => onBannerFormChange((p) => ({ ...p, maintenanceNotice: e.target.value }))}
                    className={ADMIN_UI.input}
                  />
                </div>
                {canEditSystemSettings && (
                  <button
                    type="submit"
                    className={`${ADMIN_UI.btnPrimary} w-full`}
                  >
                    Save Public Banner &amp; Notice
                  </button>
                )}
              </form>
            </div>

            <div className={`${ADMIN_UI.card} p-6 space-y-5`}>
              <div>
                <h2 className={ADMIN_UI.sectionTitle}>Domain & Subdomain Routing</h2>
                <p className={ADMIN_UI.sectionDesc}>
                  Requests arriving on <span className="font-mono text-slate-700">{domainForm.superAdminDomain}</span> open directly into this Super Admin site.
                </p>
              </div>
              <form onSubmit={onSaveDomains} className="space-y-3.5 text-xs">
                <div>
                  <label className="block font-medium text-slate-600 mb-1.5">Public Store Domain</label>
                  <input
                    type="text"
                    required
                    disabled={!canEditSystemSettings}
                    value={domainForm.primaryDomain}
                    onChange={(e) => onDomainFormChange((p) => ({ ...p, primaryDomain: e.target.value }))}
                    className={`${ADMIN_UI.input} font-mono`}
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-600 mb-1.5">Super Admin Subdomain</label>
                  <input
                    type="text"
                    required
                    disabled={!canEditSystemSettings}
                    value={domainForm.superAdminDomain}
                    onChange={(e) => onDomainFormChange((p) => ({ ...p, superAdminDomain: e.target.value }))}
                    className={`${ADMIN_UI.input} font-mono`}
                  />
                </div>
                {canEditSystemSettings && (
                  <button
                    type="submit"
                    className={`${ADMIN_UI.btnPrimary} w-full`}
                  >
                    Save Domains
                  </button>
                )}
              </form>
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg text-[11px] font-mono text-slate-600 overflow-x-auto leading-relaxed">
                <div>server_name {domainForm.primaryDomain} {domainForm.superAdminDomain};</div>
                <div>proxy_set_header X-Forwarded-Host $host;</div>
              </div>
            </div>
          </div>
        </div>
      )}

      {subTab === 'BACKUPS_MAINT' && (
        <div className="space-y-5">
          {!canEditSystemSettings && (
            <div className={ADMIN_UI.readOnlyBanner}>
              <Lock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <span>Read-only access: system settings permission is required to toggle maintenance or export backups.</span>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className={`${ADMIN_UI.card} p-6 space-y-5`}>
              <div className="flex items-center gap-2">
                <Sliders className="w-4 h-4 text-slate-700" />
                <h2 className={ADMIN_UI.sectionTitle}>Maintenance Controls</h2>
              </div>
              <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg text-xs overflow-hidden">
                {(
                  [
                    { key: 'website', label: 'Public Website' },
                    { key: 'customerDashboard', label: 'Customer Portal' },
                    { key: 'licenseApi', label: 'License API' },
                    { key: 'updateServer', label: 'Update Server' },
                  ] as const
                ).map((surface) => (
                  <label
                    key={surface.key}
                    className="px-4 py-3 flex items-center justify-between cursor-pointer hover:bg-slate-50/70 transition-colors"
                  >
                    <span className="font-medium text-slate-900">{surface.label}</span>
                    <input
                      type="checkbox"
                      disabled={!canEditSystemSettings}
                      checked={maintenance[surface.key]}
                      onChange={(e) => onToggleMaintenance({ [surface.key]: e.target.checked })}
                    />
                  </label>
                ))}
              </div>
            </div>

            <div className={`${ADMIN_UI.card} p-6 space-y-4 text-xs`}>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Database className="w-4 h-4 text-slate-700" />
                  <h2 className={ADMIN_UI.sectionTitle}>Automated Backup Export</h2>
                </div>
                <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                  {backupConfig.autoScheduleEnabled ? `Every ${backupConfig.intervalHours}h` : 'Manual only'}
                </span>
              </div>
              <p className="text-slate-500 leading-relaxed">
                Exports full catalog, licenses, orders, and audit log with password hashes and MFA secrets stripped.
              </p>
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <label className="flex items-center gap-2 cursor-pointer text-slate-700">
                  <input
                    type="checkbox"
                    disabled={!canEditSystemSettings}
                    checked={backupConfig.autoScheduleEnabled}
                    onChange={(e) =>
                      onUpdateBackupConfig({ autoScheduleEnabled: e.target.checked })
                    }
                  />
                  <span>Auto Schedule</span>
                </label>
                <select
                  aria-label="Backup schedule interval"
                  disabled={!canEditSystemSettings}
                  value={backupConfig.intervalHours}
                  onChange={(e) =>
                    onUpdateBackupConfig({ intervalHours: Number(e.target.value) })
                  }
                  className={`${ADMIN_UI.select} font-mono py-1.5`}
                >
                  <option value={6}>Every 6 hours</option>
                  <option value={12}>Every 12 hours</option>
                  <option value={24}>Every 24 hours</option>
                  <option value={168}>Weekly (168h)</option>
                </select>
                {canEditSystemSettings && (
                  <button
                    type="button"
                    disabled={backupBusy}
                    onClick={onExportBackup}
                    className={ADMIN_UI.btnPrimary}
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{backupBusy ? 'Exporting...' : 'Download Sanitized Backup'}</span>
                  </button>
                )}
              </div>
              {backupConfig.lastExportedAt && (
                <div className="text-[11px] font-mono text-slate-500 tabular-nums pt-2 border-t border-slate-200">
                  Last export: {new Date(backupConfig.lastExportedAt).toLocaleString()} by {backupConfig.lastExportedBy}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {subTab === 'SECURITY' && (
        <div className="space-y-6">
          <div className={`${ADMIN_UI.card} p-6 space-y-4`}>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <KeyRound className="w-4 h-4 text-slate-700 mt-0.5 shrink-0" />
                <div>
                  <h2 className={ADMIN_UI.sectionTitle}>Authenticator App (6-Digit 2FA)</h2>
                  <p className={ADMIN_UI.sectionDesc}>
                    Pair Google Authenticator, Microsoft Authenticator, or Authy for 6-digit TOTP codes on sign-in.
                  </p>
                </div>
              </div>
              <span
                className={`font-mono text-xs font-semibold shrink-0 ${
                  mfaState?.mfaEnabled ? 'text-emerald-700' : 'text-slate-500'
                }`}
              >
                {mfaState?.mfaEnabled ? 'ENABLED' : 'NOT PAIRED'}
              </span>
            </div>

            {mfaNotice && (
              <div
                className={`p-3 rounded-lg text-xs border ${
                  mfaNotice.type === 'success'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-red-50 border-red-200 text-red-700'
                }`}
              >
                {mfaNotice.text}
              </div>
            )}

            {mfaState && !mfaState.mfaEnabled && !mfaSetup && (
              <button
                type="button"
                disabled={mfaBusy}
                onClick={handleStartMfaSetup}
                className={ADMIN_UI.btnPrimary}
              >
                {mfaBusy ? 'Generating Key...' : 'Pair Authenticator App'}
              </button>
            )}

            {mfaSetup && (
              <form onSubmit={handleConfirmMfaSetup} className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-3 text-xs">
                <div className="text-slate-700">
                  1. Open Google Authenticator or Authy and add a setup key (Time-based / TOTP):
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <code className="px-3 py-1.5 bg-white border border-slate-300 rounded font-mono text-xs font-semibold text-slate-900 tracking-wider">
                    {mfaSetup.secret}
                  </code>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(mfaSetup.secret).catch(() => {});
                      setSecretCopied(true);
                      window.setTimeout(() => setSecretCopied(false), 1800);
                    }}
                    className={ADMIN_UI.btnSecondary}
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>{secretCopied ? 'Copied' : 'Copy Key'}</span>
                  </button>
                  <a
                    href={mfaSetup.otpauthUri}
                    className="text-xs font-medium text-[#1E40AF] hover:underline"
                  >
                    Open in Authenticator App
                  </a>
                </div>
                <div className="text-slate-700">
                  2. Enter the 6-digit code shown in your Authenticator app to activate:
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    required
                    inputMode="numeric"
                    value={mfaVerifyCode}
                    onChange={(e) => setMfaVerifyCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="6-digit code"
                    className={`${ADMIN_UI.input} w-40 font-mono text-center tracking-[0.2em]`}
                  />
                  <button
                    type="submit"
                    disabled={mfaBusy || mfaVerifyCode.length !== 6}
                    className={ADMIN_UI.btnPrimary}
                  >
                    {mfaBusy ? 'Activating...' : 'Verify & Enable 2FA'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setMfaSetup(null)}
                    className={ADMIN_UI.btnSecondary}
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}

            {mfaState?.mfaEnabled && !mfaState.envManaged && (
              <form onSubmit={handleDisableMfa} className="pt-2 border-t border-slate-200 flex flex-wrap items-center gap-2 text-xs">
                <input
                  type="password"
                  required
                  value={mfaDisablePassword}
                  onChange={(e) => setMfaDisablePassword(e.target.value)}
                  placeholder="Current password"
                  className={`${ADMIN_UI.input} w-48`}
                />
                <input
                  type="text"
                  required
                  inputMode="numeric"
                  value={mfaDisableCode}
                  onChange={(e) => setMfaDisableCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="6-digit code"
                  className={`${ADMIN_UI.input} w-36 font-mono text-center tracking-[0.18em]`}
                />
                <button
                  type="submit"
                  disabled={mfaBusy || !mfaDisablePassword || mfaDisableCode.length !== 6}
                  className={ADMIN_UI.btnDangerOutline}
                >
                  Disable 2FA
                </button>
              </form>
            )}
          </div>

          <div className={`${ADMIN_UI.card} overflow-hidden`}>
            <div className={ADMIN_UI.cardHeader}>
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-700" />
                <h2 className={ADMIN_UI.sectionTitle}>Security & Failed Login Alerts</h2>
              </div>
              <span className="font-mono text-xs text-slate-500 tabular-nums">
                {unackedAlertsCount} unacknowledged
              </span>
            </div>
            <div className={ADMIN_UI.dividerList}>
              {securityAlerts.length === 0 ? (
                <div className="px-6 py-5 text-slate-500">No failed login or tamper alerts recorded.</div>
              ) : (
                <>
                  {(showAllAlerts ? securityAlerts : securityAlerts.slice(0, 20)).map((al) => (
                    <div key={al.id} className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`font-mono font-semibold ${
                              al.severity === 'CRITICAL'
                                ? 'text-red-700'
                                : al.severity === 'HIGH'
                                ? 'text-amber-700'
                                : 'text-slate-900'
                            }`}
                          >
                            {al.severity} · {al.type}
                          </span>
                          <span className="font-mono text-slate-500">{al.surface}</span>
                          <span className="text-slate-500 tabular-nums">{new Date(al.createdAt).toLocaleString()}</span>
                        </div>
                        <div className="text-slate-800 mt-0.5">{al.summary}</div>
                      </div>
                      <div className="shrink-0">
                        {al.acknowledged ? (
                          <span className="font-mono text-emerald-700">
                            Ack by {al.acknowledgedBy}
                          </span>
                        ) : (
                          canAckAlerts && (
                            <button
                              type="button"
                              onClick={() => onAcknowledgeAlert(al.id)}
                              className={ADMIN_UI.btnSecondary}
                            >
                              Acknowledge
                            </button>
                          )
                        )}
                      </div>
                    </div>
                  ))}
                  {securityAlerts.length > 20 && (
                    <div className="px-6 py-3 bg-slate-50/70 flex items-center justify-between text-[11px] text-slate-500">
                      <span>
                        Showing {showAllAlerts ? securityAlerts.length : 20} of {securityAlerts.length} alerts
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowAllAlerts((v) => !v)}
                        className="font-medium text-slate-800 hover:underline cursor-pointer"
                      >
                        {showAllAlerts ? 'Show latest 20' : `Show all ${securityAlerts.length}`}
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>

          <div className={`${ADMIN_UI.card} overflow-hidden`}>
            <div className={ADMIN_UI.cardHeader}>
              <div className="flex items-center gap-2">
                <CheckCircle2
                  className={`w-4 h-4 ${auditVerification.valid ? 'text-emerald-700' : 'text-red-700'}`}
                />
                <h2 className={ADMIN_UI.sectionTitle}>Audit Log (SHA-256 Chain)</h2>
              </div>
              <div className="flex items-center gap-3 text-xs shrink-0">
                <span
                  className={`font-mono font-semibold tabular-nums ${
                    auditVerification.valid ? 'text-emerald-700' : 'text-red-700'
                  }`}
                >
                  {auditVerification.valid ? 'INTACT' : 'BROKEN'} ({auditVerification.checkedCount})
                </span>
                <button
                  type="button"
                  onClick={onVerifyAuditChain}
                  className={ADMIN_UI.btnSecondary}
                >
                  Verify Chain Now
                </button>
              </div>
            </div>

            <div className="px-6 py-3.5 bg-slate-50/70 border-b border-slate-200 grid grid-cols-1 sm:grid-cols-5 gap-2.5 text-xs">
              <div className="sm:col-span-2 relative flex items-center">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 pointer-events-none" />
                <input
                  type="text"
                  placeholder="Search action, actor, or summary..."
                  value={auditSearch}
                  onChange={(e) => onAuditSearchChange(e.target.value)}
                  className={`${ADMIN_UI.input} pl-8`}
                />
              </div>
              <select
                aria-label="Filter audit by actor"
                value={auditActorFilter}
                onChange={(e) => onAuditActorFilterChange(e.target.value)}
                className={ADMIN_UI.select}
              >
                <option value="ALL">All Actors</option>
                {uniqueActors.map((actor) => (
                  <option key={actor} value={actor}>
                    {actor}
                  </option>
                ))}
              </select>
              <input
                type="date"
                aria-label="Audit date from"
                value={auditDateFrom}
                onChange={(e) => onAuditDateFromChange(e.target.value)}
                className={`${ADMIN_UI.input} font-mono`}
              />
              <div className="flex items-center gap-2">
                <input
                  type="date"
                  aria-label="Audit date to"
                  value={auditDateTo}
                  onChange={(e) => onAuditDateToChange(e.target.value)}
                  className={`${ADMIN_UI.input} font-mono flex-1`}
                />
                {(auditSearch || auditActorFilter !== 'ALL' || auditDateFrom || auditDateTo) && (
                  <button
                    type="button"
                    onClick={() => {
                      onAuditSearchChange('');
                      onAuditActorFilterChange('ALL');
                      onAuditDateFromChange('');
                      onAuditDateToChange('');
                    }}
                    className="px-2 py-1.5 text-slate-500 hover:text-slate-900 cursor-pointer shrink-0"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>

            <div className={ADMIN_UI.dividerList}>
              {filteredLogs.length === 0 ? (
                <div className="px-6 py-6 text-slate-500">No audit entries match the current filters.</div>
              ) : (
                <>
                  {(showAllLogs ? filteredLogs : filteredLogs.slice(0, 50)).map((log) => (
                    <div key={log.id} className="px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <span className="font-mono text-slate-500 mr-2 tabular-nums">#{log.seq}</span>
                        <span className="font-mono font-medium text-slate-900">{log.action}</span> —{' '}
                        <span className="text-slate-700">{log.summary}</span>
                        <div className="text-slate-500 mt-0.5 tabular-nums">
                          {log.actorName} ({log.actorRole}) · {new Date(log.timestamp).toLocaleString()}
                        </div>
                      </div>
                      <span className="font-mono text-[11px] text-slate-500 shrink-0">
                        {log.entryHash.slice(0, 14)}...
                      </span>
                    </div>
                  ))}
                  {filteredLogs.length > 50 && (
                    <div className="px-6 py-3 bg-slate-50/70 flex items-center justify-between text-[11px] text-slate-500">
                      <span>
                        Showing {showAllLogs ? filteredLogs.length : 50} of {filteredLogs.length} matching entries
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowAllLogs((v) => !v)}
                        className="font-medium text-slate-800 hover:underline cursor-pointer"
                      >
                        {showAllLogs ? 'Show latest 50' : `Show all ${filteredLogs.length}`}
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
