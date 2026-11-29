import React from 'react';
import { HardDrive, Lock } from 'lucide-react';
import type { License } from '../../types';

interface OfflineSimResult {
  validationResult: string;
  localDataPreserved: boolean;
  reason: string;
  allowedOfflineFeatures: string[];
}

interface LicensesOfflineTabProps {
  licenses: License[];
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
  return (
    <div className="space-y-6">
      {licenses.length === 0 ? (
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-8 text-center text-xs text-[#64748B]">
          No licenses issued yet. Confirm an order to receive your License ID.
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
                  <div className="font-mono text-lg font-semibold text-[#0F172A] mt-0.5">
                    {lic.readableLicenseId}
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
