import React, { useState } from 'react';
import { Check, Copy, HardDrive, Lock } from 'lucide-react';
import type { DeviceTrialRecord, License } from '../../types';

interface OfflineSimResult {
  validationResult: string;
  localDataPreserved: boolean;
  reason: string;
  allowedOfflineFeatures: string[];
}

interface LicensesOfflineTabProps {
  licenses: License[];
  deviceTrials?: DeviceTrialRecord[];
  deviceNames: Record<string, string>;
  onDeviceNameChange: (licenseId: string, name: string) => void;
  onActivateDevice: (licenseId: string) => void;
  onOpenReplaceModal: (target: { licenseId: string; oldDeviceId: string; oldName: string }) => void;
  simLicenseId: string;
  onSimLicenseChange: (licenseId: string) => void;
  simOfflineDays: number;
  onSimOfflineDaysChange: (days: number) => void;
  simResult: OfflineSimResult | null;
  onRunValidationSim: (overrideDays?: number) => void;
}

export const LicensesOfflineTab: React.FC<LicensesOfflineTabProps> = ({
  licenses,
  deviceTrials = [],
  deviceNames,
  onDeviceNameChange,
  onActivateDevice,
  onOpenReplaceModal,
  simLicenseId,
  onSimLicenseChange,
  simOfflineDays,
  onSimOfflineDaysChange,
  simResult,
  onRunValidationSim,
}) => {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleCopyKey = (key: string) => {
    navigator.clipboard?.writeText(key);
    setCopiedId(key);
    setTimeout(() => setCopiedId(null), 1800);
  };

  return (
    <div className="space-y-6">
      {deviceTrials.length > 0 && (
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-3">
          <div className="text-xs font-semibold text-[#0F172A]">14-Day Account Trial Status</div>
          <div className="divide-y divide-[#E2E8F0] border border-[#E2E8F0] rounded-lg">
            {deviceTrials.map((tr) => (
              <div key={tr.id} className="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <div>
                  <div className="font-semibold text-[#0F172A]">
                    {tr.productName} · <span className="font-mono text-[#475569]">{tr.deviceName}</span>
                  </div>
                  <div className="font-mono text-[11px] text-[#64748B]">
                    Trial ends: {tr.expiresAt.slice(0, 10)} · Machine: {tr.machineId}
                  </div>
                </div>
                <span
                  className={`font-mono font-semibold ${
                    tr.status === 'PAID_CONVERTED' || tr.status === 'TRIAL_ACTIVE'
                      ? 'text-[#16A34A]'
                      : 'text-[#DC2626]'
                  }`}
                >
                  {tr.status}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {licenses.length === 0 ? (
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-8 text-center space-y-2">
          <div className="text-sm font-semibold text-[#0F172A]">Your dhroon.digital Account is Ready</div>
          <p className="text-xs text-[#64748B] max-w-lg mx-auto leading-relaxed">
            Sign into DhroonPOS using this account&apos;s email/mobile &amp; password to unlock your 1-time 14-day free trial. After 14 days, purchase a plan from the catalog to receive your permanent License Key here.
          </p>
        </div>
      ) : (
        licenses.map((lic) => {
          const activeDevices = lic.devices.filter((d) => d.status === 'ACTIVE');
          return (
            <div key={lic.id} className="bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-4">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-4 border-b border-[#E2E8F0]">
                <div>
                  <div className="text-xs text-[#64748B]">
                    {lic.productName} ·{' '}
                    <span className={lic.status === 'ACTIVE' ? 'text-[#16A34A] font-medium' : 'text-[#DC2626] font-medium'}>
                      {lic.status}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5 mt-1">
                    <span className="font-mono text-lg font-semibold text-[#0F172A]">
                      {lic.readableLicenseId}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopyKey(lic.readableLicenseId)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-[#1E40AF] bg-blue-50 border border-blue-200 rounded-md hover:bg-blue-100 cursor-pointer"
                    >
                      {copiedId === lic.readableLicenseId ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-[#16A34A]" />
                          <span className="text-[#16A34A]">Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copy Key</span>
                        </>
                      )}
                    </button>
                  </div>
                  <div className="text-[11px] text-[#64748B] mt-1">
                    Paste this License Key into your {lic.productName} app to unlock and bind your PC automatically.
                  </div>
                </div>
                <div className="text-xs text-[#475569] font-mono tabular-nums md:text-right">
                  <div>{activeDevices.length} / {lic.deviceLimit} PCs active</div>
                  <div>{lic.replacementsUsedThisQuarter} / {lic.replacementLimitPerQuarter} replacements used · {lic.offlineGraceDays}d offline grace</div>
                </div>
              </div>

              <div className="space-y-2">
                {lic.devices.length === 0 ? (
                  <div className="text-xs text-[#64748B] py-1">
                    No computers activated yet. Enter a workstation name below to bind your first PC.
                  </div>
                ) : (
                  <div className="divide-y divide-[#E2E8F0] border border-[#E2E8F0] rounded-lg">
                    {lic.devices.map((dev) => (
                      <div key={dev.id} className="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                        <div className="flex items-center gap-2.5">
                          <HardDrive className="w-4 h-4 text-[#64748B] shrink-0" />
                          <div>
                            <div className="font-mono font-medium text-[#0F172A]">
                              {dev.deviceName} <span className="font-sans font-normal text-[#64748B]">({dev.osVersion})</span>
                            </div>
                            <div className="font-mono text-[11px] text-[#64748B]">
                              {dev.deviceId} · {dev.hardwareFingerprint}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className={`font-mono font-medium ${dev.status === 'ACTIVE' ? 'text-[#16A34A]' : 'text-[#64748B]'}`}>
                            {dev.status}
                          </span>
                          {dev.status === 'ACTIVE' && (
                            <button
                              type="button"
                              onClick={() =>
                                onOpenReplaceModal({
                                  licenseId: lic.id,
                                  oldDeviceId: dev.id,
                                  oldName: dev.deviceName,
                                })
                              }
                              className="px-2.5 py-1 text-xs font-medium text-[#1E40AF] border border-[#CBD5E1] rounded-md hover:bg-slate-50"
                            >
                              Replace PC
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={deviceNames[lic.id] ?? ''}
                  onChange={(e) => onDeviceNameChange(lic.id, e.target.value)}
                  placeholder="Computer name (e.g. OFFICE-PC-01)"
                  className="flex-1 px-3 py-2 text-xs border border-[#CBD5E1] rounded-lg"
                />
                <button
                  type="button"
                  onClick={() => onActivateDevice(lic.id)}
                  className="px-4 py-2 text-xs font-medium text-white bg-[#1E40AF] rounded-lg hover:bg-[#1E3A8A] shrink-0"
                >
                  Activate PC
                </button>
              </div>
            </div>
          );
        })
      )}

      {licenses.length > 0 && (
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Lock className="w-4 h-4 text-[#1E40AF]" />
            <h2 className="text-sm font-semibold text-[#0F172A]">Offline Mode Check</h2>
          </div>
          <p className="text-xs text-[#64748B]">
            Test how the Windows app behaves when online, working offline inside the grace window, or past grace expiry (your local data is never deleted).
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
            <div>
              <label className="block text-xs font-medium text-[#334155] mb-1">License</label>
              <select
                value={simLicenseId}
                onChange={(e) => onSimLicenseChange(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-[#CBD5E1] rounded-lg bg-white"
              >
                {licenses.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.productName} ({l.readableLicenseId})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#334155] mb-1">Days Offline</label>
              <input
                type="number"
                min={0}
                max={120}
                value={simOfflineDays}
                onChange={(e) => onSimOfflineDaysChange(Number(e.target.value))}
                className="w-full px-3 py-2 font-mono text-xs border border-[#CBD5E1] rounded-lg tabular-nums"
              />
            </div>
            <button
              type="button"
              onClick={() => onRunValidationSim()}
              className="px-4 py-2 text-xs font-medium text-white bg-[#0F172A] rounded-lg hover:bg-slate-800"
            >
              Run Check
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onRunValidationSim(0)}
              className="px-3 py-1.5 text-xs border border-[#CBD5E1] rounded-lg hover:bg-slate-50"
            >
              Test Online Check (0d)
            </button>
            <button
              type="button"
              onClick={() => onRunValidationSim(10)}
              className="px-3 py-1.5 text-xs border border-[#CBD5E1] rounded-lg hover:bg-slate-50"
            >
              Test 10d Offline Grace
            </button>
            <button
              type="button"
              onClick={() => onRunValidationSim(45)}
              className="px-3 py-1.5 text-xs border border-[#CBD5E1] rounded-lg hover:bg-slate-50"
            >
              Test Expired Grace (45d)
            </button>
          </div>

          {simResult && (
            <div className="p-4 bg-slate-50 border border-[#E2E8F0] rounded-lg text-xs space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono font-semibold text-[#0F172A]">{simResult.validationResult}</span>
                <span className="font-mono text-[#16A34A]">
                  Local Data Preserved: {simResult.localDataPreserved ? 'YES' : 'NO'}
                </span>
              </div>
              <p className="text-[#475569]">{simResult.reason}</p>
              {simResult.allowedOfflineFeatures.length > 0 && (
                <div className="text-[#334155]">
                  Allowed Offline: {simResult.allowedOfflineFeatures.join(' · ')}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
