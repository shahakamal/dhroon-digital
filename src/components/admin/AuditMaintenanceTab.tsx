import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  Download,
  Lock,
  Megaphone,
  Search,
  Sliders,
} from 'lucide-react';
import { ADMIN_UI } from './constants';
import type {
  AdminPermission,
  AuditLogEntry,
  BackupConfig,
  DomainConfig,
  MaintenanceConfig,
  SecurityAlert,
} from '../../types';

interface AuditMaintenanceTabProps {
  hasPermission: (perm: AdminPermission) => boolean;
  simplifiedAuditOnly?: boolean;
  bannerForm: {
    enabled: boolean;
    tone: 'INFO' | 'WARNING' | 'CRITICAL';
    message: string;
    maintenanceNotice: string;
  };
  onBannerFormChange: React.Dispatch<
    React.SetStateAction<{
      enabled: boolean;
      tone: 'INFO' | 'WARNING' | 'CRITICAL';
      message: string;
      maintenanceNotice: string;
    }>
  >;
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
  const [subTab, setSubTab] = useState<'SECURITY' | 'BACKUPS_MAINT' | 'DOMAINS_BANNER'>('SECURITY');
  const canEditSystemSettings = hasPermission('system:settings');
  const showSystemSettingsTabs = canEditSystemSettings && !simplifiedAuditOnly;
  const canAckAlerts = canEditSystemSettings || hasPermission('admins:manage');

  useEffect(() => {
    if (!showSystemSettingsTabs && subTab !== 'SECURITY') {
      setSubTab('SECURITY');
    }
  }, [showSystemSettingsTabs, subTab]);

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
            onClick={() => setSubTab('BACKUPS_MAINT')}
            className={ADMIN_UI.subTabBtn(subTab === 'BACKUPS_MAINT')}
          >
            Backups & Maintenance
          </button>
          <button
            type="button"
            onClick={() => setSubTab('DOMAINS_BANNER')}
            className={ADMIN_UI.subTabBtn(subTab === 'DOMAINS_BANNER')}
          >
            Banner & Domains
          </button>
        </div>
      ) : (
        <div className={ADMIN_UI.readOnlyBanner}>
          <Lock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
          <span>Auditor view: displaying security alerts and SHA-256 tamper-evident audit logs. System settings remain restricted.</span>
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
                    Save Public Banner & Notice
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
                securityAlerts.slice(0, 20).map((al) => (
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
                ))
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
                filteredLogs.slice(0, 50).map((log) => (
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
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
