import React, { useState } from 'react';
import { Check, Copy, Link2, Lock, RotateCcw, Search } from 'lucide-react';
import type { AdminPermission, DeviceTrialRecord, HardwareTolerance, License } from '../../types';
import { ADMIN_UI } from './constants';

interface LicensesSectionProps {
  licenses: License[];
  deviceTrials: DeviceTrialRecord[];
  hasPermission: (perm: AdminPermission) => boolean;
  expandedLicenseId: string | null;
  onToggleExpandedLicense: (licenseId: string | null) => void;
  onLicenseState: (licenseId: string, status: 'ACTIVE' | 'SUSPENDED' | 'REVOKED') => void;
  onResetReplacements: (licenseId: string) => void;
  onChangeTolerance: (licenseId: string, tolerance: HardwareTolerance) => void;
  onDeactivateDevice: (licenseId: string, deviceId: string, deviceName: string) => void;
  onAppTrialControl: (trialId: string, action: 'LOCK' | 'UNLOCK', reason?: string, extendDays?: number) => void;
}

export const LicensesSection: React.FC<LicensesSectionProps> = ({
  licenses,
  deviceTrials,
  hasPermission,
  expandedLicenseId,
  onToggleExpandedLicense,
  onLicenseState,
  onResetReplacements,
  onChangeTolerance,
  onDeactivateDevice,
  onAppTrialControl,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'SUSPENDED' | 'REVOKED'>('ALL');
  const [lockReasonInputs, setLockReasonInputs] = useState<Record<string, string>>({});
  const [copiedValue, setCopiedValue] = useState<string | null>(null);
  const canControlLicenses = hasPermission('licenses:control');

  const copyText = (val: string) => {
    navigator.clipboard?.writeText(val);
    setCopiedValue(val);
    setTimeout(() => setCopiedValue(null), 1800);
  };

  const filteredLicenses = licenses.filter((lic) => {
    if (statusFilter !== 'ALL' && lic.status !== statusFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      return (
        lic.readableLicenseId.toLowerCase().includes(q) ||
        lic.productName.toLowerCase().includes(q) ||
        lic.devices.some(
          (d) =>
            d.deviceName.toLowerCase().includes(q) ||
            d.deviceId.toLowerCase().includes(q),
        )
      );
    }
    return true;
  });

  return (
    <div className="space-y-4">
      {!canControlLicenses && (
        <div className={ADMIN_UI.readOnlyBanner}>
          <Lock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
          <span>Read-only access: your role does not include license state or workstation control permissions.</span>
        </div>
      )}

      {/* Quick Account-Gated App Connection Card */}
      <div className={`${ADMIN_UI.card} p-5 space-y-3`}>
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
          <Link2 className="w-4 h-4 text-[#1E40AF]" />
          <span>Account-Gated Desktop App Connection (Anti-Bypass 14-Day Trial + License)</span>
        </div>
        <p className="text-xs text-slate-500">
          Desktop apps stay <strong>locked by default</strong> without a verified <code>dhroon.digital</code> account. Users sign in via <code>POST /api/v1/auth/login</code>, then call <code>POST /api/v1/app-client/check</code> to unlock <strong>one 14-day trial per account &amp; per PC</strong>, after which it locks again until paid.
        </p>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
          {[
            { label: 'Single API Endpoint (POST)', value: 'https://dhroon.digital/api/v1/app-client/check' },
            { label: 'DhroonPOS Product ID', value: 'prod_dhroonpos' },
            { label: 'Active Test License Key', value: 'VK-DHR-2026-TEST-1001' },
            { label: 'Locked Test Machine ID', value: 'DHROONPOS-LOCKED-TEST' },
          ].map((item) => (
            <div key={item.label} className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg space-y-1">
              <div className="text-[11px] text-slate-500">{item.label}</div>
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[11px] font-semibold text-slate-900 truncate">{item.value}</span>
                <button
                  type="button"
                  onClick={() => copyText(item.value)}
                  className="shrink-0 text-[#1E40AF] hover:text-[#1E3A8A] cursor-pointer"
                  title={`Copy ${item.label}`}
                >
                  {copiedValue === item.value ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className={`${ADMIN_UI.card} overflow-hidden`}>
        <div className={ADMIN_UI.cardHeader}>
          <div>
            <h2 className={ADMIN_UI.sectionTitle}>License Registry & Workstation Control</h2>
            <p className={ADMIN_UI.sectionDesc}>
              Search issued licenses, manage status transitions, adjust hardware tolerance, or deactivate bound PCs.
            </p>
          </div>
          <span className="text-xs text-slate-500 font-mono tabular-nums shrink-0">
            Showing {filteredLicenses.length} of {licenses.length}
          </span>
        </div>

        {/* Filter Bar */}
        <div className="px-6 py-3.5 bg-slate-50/70 border-b border-slate-200 flex flex-col sm:flex-row gap-2.5 text-xs">
          <div className="relative flex-1 flex items-center">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 pointer-events-none" />
            <input
              type="text"
              placeholder="Search License ID, product, or Windows PC name..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className={`${ADMIN_UI.input} pl-8`}
            />
          </div>
          <select
            aria-label="Filter licenses by status"
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as 'ALL' | 'ACTIVE' | 'SUSPENDED' | 'REVOKED')
            }
            className={`${ADMIN_UI.select} font-mono`}
          >
            <option value="ALL">All Statuses</option>
            <option value="ACTIVE">ACTIVE</option>
            <option value="SUSPENDED">SUSPENDED</option>
            <option value="REVOKED">REVOKED</option>
          </select>
        </div>

        <div className={ADMIN_UI.dividerList}>
          {filteredLicenses.length === 0 ? (
            <div className="p-8 text-center text-slate-500">
              No licenses match your current search or filter.
            </div>
          ) : (
            filteredLicenses.map((lic) => {
              const isExpanded = expandedLicenseId === lic.id;
              const activeCount = lic.devices.filter((d) => d.status === 'ACTIVE').length;
              return (
                <div key={lic.id} className="px-6 py-4 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-semibold text-slate-900">{lic.readableLicenseId}</span>
                        <button
                          type="button"
                          onClick={() => copyText(lic.readableLicenseId)}
                          className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium text-[#1E40AF] bg-blue-50 border border-blue-200 rounded hover:bg-blue-100 cursor-pointer"
                        >
                          {copiedValue === lic.readableLicenseId ? 'Copied' : 'Copy'}
                        </button>
                      </div>
                      <div className="text-slate-500 mt-0.5 tabular-nums">
                        {lic.productName} · {activeCount} / {lic.deviceLimit} PCs · Quota:{' '}
                        <span className="font-mono text-slate-700">
                          {lic.replacementsUsedThisQuarter}/{lic.replacementLimitPerQuarter}
                        </span>{' '}
                        · Tolerance: <span className="font-mono text-slate-700">{lic.hardwareChangeTolerance}</span>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                      <span
                        className={`font-mono font-medium ${
                          lic.status === 'ACTIVE'
                            ? 'text-emerald-700'
                            : lic.status === 'SUSPENDED'
                            ? 'text-amber-700'
                            : 'text-red-700'
                        }`}
                      >
                        {lic.status}
                      </span>
                      <button
                        type="button"
                        onClick={() => onToggleExpandedLicense(isExpanded ? null : lic.id)}
                        className={ADMIN_UI.btnSecondary}
                      >
                        {isExpanded ? 'Hide Devices' : `Devices & Reset (${lic.devices.length})`}
                      </button>
                      {canControlLicenses && (
                        <>
                          {lic.status !== 'ACTIVE' && (
                            <button
                              type="button"
                              onClick={() => onLicenseState(lic.id, 'ACTIVE')}
                              className="text-emerald-700 font-medium hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              Reactivate
                            </button>
                          )}
                          {lic.status === 'ACTIVE' && (
                            <button
                              type="button"
                              onClick={() => onLicenseState(lic.id, 'SUSPENDED')}
                              className="text-amber-700 font-medium hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              Suspend
                            </button>
                          )}
                          {lic.status !== 'REVOKED' && (
                            <button
                              type="button"
                              onClick={() => onLicenseState(lic.id, 'REVOKED')}
                              className="text-red-700 font-medium hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              Revoke
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="pt-4 border-t border-slate-200 bg-slate-50/70 -mx-6 px-6 pb-2 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-3">
                          <span className="text-slate-600">
                            Quarterly Replacements:{' '}
                            <strong className="font-mono text-slate-900 tabular-nums">
                              {lic.replacementsUsedThisQuarter} / {lic.replacementLimitPerQuarter}
                            </strong>
                          </span>
                          {canControlLicenses && (
                            <button
                              type="button"
                              onClick={() => onResetReplacements(lic.id)}
                              className={ADMIN_UI.btnSecondary}
                            >
                              <RotateCcw className="w-3 h-3" />
                              <span>Reset Replacement Limit</span>
                            </button>
                          )}
                        </div>

                        <label className="flex items-center gap-2 text-slate-600">
                          <span>Hardware Tolerance:</span>
                          <select
                            disabled={!canControlLicenses}
                            value={lic.hardwareChangeTolerance}
                            onChange={(e) =>
                              onChangeTolerance(lic.id, e.target.value as HardwareTolerance)
                            }
                            className={`${ADMIN_UI.select} font-mono py-1.5`}
                          >
                            <option value="STRICT">STRICT</option>
                            <option value="MODERATE">MODERATE</option>
                            <option value="FLEXIBLE">FLEXIBLE</option>
                          </select>
                        </label>
                      </div>

                      <div className="divide-y divide-slate-200 border-t border-slate-200">
                        {lic.devices.length === 0 ? (
                          <div className="py-3 text-slate-500">No Windows workstations bound yet.</div>
                        ) : (
                          lic.devices.map((dev) => (
                            <div key={dev.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                              <div>
                                <div className="font-mono font-medium text-slate-900">
                                  {dev.deviceName}{' '}
                                  <span className="text-slate-500">({dev.deviceId})</span>
                                </div>
                                <div className="text-[11px] font-mono text-slate-500">
                                  {dev.osVersion} · Fingerprint: {dev.hardwareFingerprint}
                                </div>
                              </div>
                              <div className="flex items-center gap-3">
                                <span
                                  className={`font-mono font-medium ${
                                    dev.status === 'ACTIVE' ? 'text-emerald-700' : 'text-slate-500'
                                  }`}
                                >
                                  {dev.status}
                                </span>
                                {dev.status === 'ACTIVE' && canControlLicenses && (
                                  <button
                                    type="button"
                                    onClick={() => onDeactivateDevice(lic.id, dev.id, dev.deviceName)}
                                    className={ADMIN_UI.btnDangerOutline}
                                  >
                                    Deactivate PC
                                  </button>
                                )}
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Offline Desktop App Installations (Free Download / Trial / Remote Payment Popup Lock) */}
      <div className={`${ADMIN_UI.card} overflow-hidden`}>
        <div className={ADMIN_UI.cardHeader}>
          <div>
            <h2 className={ADMIN_UI.sectionTitle}>Offline App Installations &amp; Payment Popup Enforcement</h2>
            <p className={ADMIN_UI.sectionDesc}>
              Monitor individual desktop apps (such as DhroonPOS). Locking triggers a blocking payment popup, closes the main app workspace without deleting local data, and pins a non-closable top banner until paid.
            </p>
          </div>
          <span className="text-xs text-slate-500 font-mono tabular-nums shrink-0">
            {deviceTrials.length} installed {deviceTrials.length === 1 ? 'computer' : 'computers'}
          </span>
        </div>

        <div className={ADMIN_UI.dividerList}>
          {deviceTrials.length === 0 ? (
            <div className="p-8 text-center text-slate-500">
              No individual desktop installations have checked in yet via POST /api/v1/app-client/check.
            </div>
          ) : (
            deviceTrials.map((trial) => {
              const isLocked =
                trial.forceLockedByAdmin ||
                trial.status === 'LOCKED_BY_ADMIN' ||
                trial.status === 'TRIAL_EXPIRED';
              const customReason = lockReasonInputs[trial.id] ?? '';
              return (
                <div key={trial.id} className="px-6 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-slate-900">{trial.productName}</span>
                      <span className="font-mono text-slate-500">· {trial.deviceName}</span>
                      <span className="font-mono text-[11px] text-slate-400">v{trial.appVersion}</span>
                    </div>
                    <div className="text-[11px] font-mono text-slate-500 tabular-nums">
                      {trial.accountEmail ? `Account: ${trial.accountEmail} · ` : ''}Machine ID: {trial.machineId} · Trial ends: {trial.expiresAt.slice(0, 10)} · Last seen:{' '}
                      {trial.lastSeenAt.slice(0, 16).replace('T', ' ')} UTC
                    </div>
                    {trial.lockReason && (
                      <div className="text-xs text-red-700 pt-0.5">{trial.lockReason}</div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    <span
                      className={`font-mono font-semibold ${
                        trial.status === 'PAID_CONVERTED'
                          ? 'text-emerald-700'
                          : trial.status === 'TRIAL_ACTIVE'
                          ? 'text-slate-700'
                          : 'text-red-700'
                      }`}
                    >
                      {trial.status}
                    </span>

                    {canControlLicenses && !isLocked && (
                      <>
                        <input
                          type="text"
                          placeholder="Optional lock message..."
                          value={customReason}
                          onChange={(e) =>
                            setLockReasonInputs((p) => ({ ...p, [trial.id]: e.target.value }))
                          }
                          className={`${ADMIN_UI.input} w-48 py-1.5`}
                        />
                        <button
                          type="button"
                          onClick={() =>
                            onAppTrialControl(trial.id, 'LOCK', customReason || undefined)
                          }
                          className={ADMIN_UI.btnDangerOutline}
                        >
                          Trigger Payment Popup (Lock)
                        </button>
                      </>
                    )}

                    {canControlLicenses && isLocked && (
                      <button
                        type="button"
                        onClick={() => onAppTrialControl(trial.id, 'UNLOCK', undefined, 14)}
                        className={ADMIN_UI.btnPositive}
                      >
                        Unlock &amp; Extend (+14d)
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
