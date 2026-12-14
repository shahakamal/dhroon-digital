import React, { useState } from 'react';
import { Lock, Sliders, Trash2 } from 'lucide-react';
import { ADMIN_UI, PERMISSION_LABELS, ROLE_PRESETS } from './constants';
import type { AdminPermission, AdminRole, PublicUser, StaffAdmin } from '../../types';

interface AdminTeamTabProps {
  staffAdmins: StaffAdmin[];
  currentUser: PublicUser;
  hasPermission: (perm: AdminPermission) => boolean;
  newStaffForm: {
    fullName: string;
    email: string;
    password: string;
    adminRole: AdminRole;
    permissions: AdminPermission[];
  };
  onNewStaffFormChange: React.Dispatch<
    React.SetStateAction<{
      fullName: string;
      email: string;
      password: string;
      adminRole: AdminRole;
      permissions: AdminPermission[];
    }>
  >;
  onCreateStaffAdmin: (e: React.FormEvent) => void;
  onUpdateStaffAdmin: (
    staffId: string,
    patch: { status?: 'ACTIVE' | 'SUSPENDED'; adminRole?: AdminRole; permissions?: AdminPermission[] },
  ) => void;
  onRemoveStaffAdmin: (staffId: string) => void;
}

export const AdminTeamTab: React.FC<AdminTeamTabProps> = ({
  staffAdmins,
  currentUser,
  hasPermission,
  newStaffForm,
  onNewStaffFormChange,
  onCreateStaffAdmin,
  onUpdateStaffAdmin,
  onRemoveStaffAdmin,
}) => {
  const canManageAdmins = hasPermission('admins:manage');
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);
  const [editingPermsId, setEditingPermsId] = useState<string | null>(null);
  const [permDraft, setPermDraft] = useState<AdminPermission[]>([]);

  return (
    <div className="space-y-5">
      {!canManageAdmins && (
        <div className={ADMIN_UI.readOnlyBanner}>
          <Lock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
          <span>Read-only access: only a Master Admin with team management rights can add, suspend, or modify operators.</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className={`lg:col-span-7 ${ADMIN_UI.card} overflow-hidden`}>
          <div className={ADMIN_UI.cardHeader}>
            <div>
              <h2 className={ADMIN_UI.sectionTitle}>Admin Staff Accounts</h2>
              <p className={ADMIN_UI.sectionDesc}>
                Assign focused administrative roles (Finance Auditor, Support Agent, Release Manager, or Master Admin).
              </p>
            </div>
            <span className="font-mono text-xs text-slate-500 tabular-nums shrink-0">
              {staffAdmins.length + 1} operators
            </span>
          </div>

          <div className={ADMIN_UI.dividerList}>
            <div className="px-6 py-4 bg-slate-50/70 flex items-center justify-between gap-3">
              <div>
                <div className="font-semibold text-slate-900">Primary Super Admin</div>
                <div className="text-slate-500 mt-0.5">Root Operator · All Permissions</div>
              </div>
              <span className="font-mono font-semibold text-emerald-700">MASTER_ADMIN</span>
            </div>

            {staffAdmins.length === 0 ? (
              <div className="px-6 py-6 text-slate-500">
                No delegated staff admins added yet. Use the panel on the right to create a Finance, Support, or Release Admin.
              </div>
            ) : (
              staffAdmins.map((staff) => (
                <div key={staff.id} className="px-6 py-4 space-y-2">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <div className="font-semibold text-slate-900">
                        {staff.fullName}{' '}
                        <span className="font-normal text-slate-500">({staff.email})</span>
                      </div>
                      <div className="text-slate-500 mt-0.5 tabular-nums">
                        {staff.permissions.length} permissions · Status:{' '}
                        <span className={`font-mono font-medium ${staff.status === 'ACTIVE' ? 'text-emerald-700' : 'text-red-700'}`}>
                          {staff.status}
                        </span>
                      </div>
                    </div>

                    {canManageAdmins && staff.id !== currentUser.id && (
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <select
                          aria-label={`Role for ${staff.fullName}`}
                          value={staff.adminRole}
                          onChange={(e) =>
                            onUpdateStaffAdmin(staff.id, { adminRole: e.target.value as AdminRole })
                          }
                          className={`${ADMIN_UI.select} font-mono py-1.5`}
                        >
                          <option value="FINANCE_AUDITOR">FINANCE_AUDITOR</option>
                          <option value="SUPPORT_AGENT">SUPPORT_AGENT</option>
                          <option value="RELEASE_MANAGER">RELEASE_MANAGER</option>
                          <option value="MASTER_ADMIN">MASTER_ADMIN</option>
                        </select>
                        <button
                          type="button"
                          onClick={() => {
                            if (editingPermsId === staff.id) {
                              setEditingPermsId(null);
                            } else {
                              setEditingPermsId(staff.id);
                              setPermDraft([...staff.permissions]);
                            }
                          }}
                          className={ADMIN_UI.btnSecondary}
                          aria-label={`Edit permissions for ${staff.fullName}`}
                        >
                          <Sliders className="w-3.5 h-3.5" />
                          <span>Scopes</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateStaffAdmin(staff.id, {
                              status: staff.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE',
                            })
                          }
                          className={ADMIN_UI.btnSecondary}
                        >
                          {staff.status === 'ACTIVE' ? 'Suspend' : 'Activate'}
                        </button>
                        {confirmRemoveId === staff.id ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setConfirmRemoveId(null);
                                onRemoveStaffAdmin(staff.id);
                              }}
                              className={ADMIN_UI.btnDangerSolid}
                            >
                              Confirm
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmRemoveId(null)}
                              className={ADMIN_UI.btnSecondary}
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmRemoveId(staff.id)}
                            className={ADMIN_UI.btnDangerOutline}
                            aria-label={`Remove ${staff.fullName}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                  <div className="text-[11px] font-mono text-slate-500 leading-relaxed">
                    {staff.permissions.join(' · ')}
                  </div>
                  {canManageAdmins && editingPermsId === staff.id && (
                    <div className="mt-2 p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2.5">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {PERMISSION_LABELS.map((perm) => (
                          <label key={perm.id} className="flex items-center gap-2 cursor-pointer text-slate-700">
                            <input
                              type="checkbox"
                              checked={permDraft.includes(perm.id)}
                              onChange={(e) =>
                                setPermDraft((prev) =>
                                  e.target.checked
                                    ? [...prev, perm.id]
                                    : prev.filter((x) => x !== perm.id),
                                )
                              }
                            />
                            <span className="truncate">{perm.label}</span>
                          </label>
                        ))}
                      </div>
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingPermsId(null)}
                          className={ADMIN_UI.btnSecondary}
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={permDraft.length === 0}
                          onClick={() => {
                            onUpdateStaffAdmin(staff.id, { permissions: permDraft });
                            setEditingPermsId(null);
                          }}
                          className={ADMIN_UI.btnPrimary}
                        >
                          Save Scopes
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>

        <div className={`lg:col-span-5 ${ADMIN_UI.card} p-6 space-y-4`}>
          <div>
            <h2 className={ADMIN_UI.sectionTitle}>Add Staff Admin</h2>
            <p className={ADMIN_UI.sectionDesc}>
              Create a least-privilege operator account with scoped permissions.
            </p>
          </div>

          {!canManageAdmins ? (
            <div className="text-xs text-slate-500 py-2">
              Only a Master Admin can create or modify staff admin accounts.
            </div>
          ) : (
            <form onSubmit={onCreateStaffAdmin} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-medium text-slate-600 mb-1.5">Full Name</label>
                <input
                  type="text"
                  required
                  placeholder="Full Name"
                  value={newStaffForm.fullName}
                  onChange={(e) => onNewStaffFormChange((p) => ({ ...p, fullName: e.target.value }))}
                  className={ADMIN_UI.input}
                />
              </div>
              <div>
                <label className="block font-medium text-slate-600 mb-1.5">Operator Email</label>
                <input
                  type="email"
                  required
                  placeholder="finance@dhroon.digital"
                  value={newStaffForm.email}
                  onChange={(e) => onNewStaffFormChange((p) => ({ ...p, email: e.target.value }))}
                  className={ADMIN_UI.input}
                />
              </div>
              <div>
                <label className="block font-medium text-slate-600 mb-1.5">Temporary Password</label>
                <input
                  type="password"
                  required
                  minLength={8}
                  placeholder="Minimum 8 characters"
                  value={newStaffForm.password}
                  onChange={(e) => onNewStaffFormChange((p) => ({ ...p, password: e.target.value }))}
                  className={ADMIN_UI.input}
                />
              </div>

              <div>
                <label className="block font-medium text-slate-600 mb-1.5">Role Preset</label>
                <select
                  value={newStaffForm.adminRole}
                  onChange={(e) => {
                    const role = e.target.value as AdminRole;
                    onNewStaffFormChange((p) => ({
                      ...p,
                      adminRole: role,
                      permissions: [...ROLE_PRESETS[role]],
                    }));
                  }}
                  className={`${ADMIN_UI.select} w-full`}
                >
                  <option value="FINANCE_AUDITOR">Finance Auditor (Orders, Refunds, Licenses)</option>
                  <option value="SUPPORT_AGENT">Support Agent (Tickets, Orgs, Licenses)</option>
                  <option value="RELEASE_MANAGER">Release Manager (Software, Packages, Releases)</option>
                  <option value="MASTER_ADMIN">Master Admin (Full Access)</option>
                </select>
              </div>

              <div className="space-y-2 pt-1">
                <div className="font-medium text-slate-600">Permissions</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 p-3 bg-slate-50 border border-slate-200 rounded-lg">
                  {PERMISSION_LABELS.map((perm) => (
                    <label key={perm.id} className="flex items-center gap-2 cursor-pointer text-slate-700">
                      <input
                        type="checkbox"
                        checked={newStaffForm.permissions.includes(perm.id)}
                        onChange={(e) => {
                          onNewStaffFormChange((p) => ({
                            ...p,
                            permissions: e.target.checked
                              ? [...p.permissions, perm.id]
                              : p.permissions.filter((x) => x !== perm.id),
                          }));
                        }}
                      />
                      <span className="truncate" title={perm.label}>{perm.label}</span>
                    </label>
                  ))}
                </div>
              </div>

              {newStaffForm.permissions.length === 0 && (
                <div className="text-[11px] text-red-700">Select at least one permission.</div>
              )}

              <button
                type="submit"
                disabled={newStaffForm.permissions.length === 0}
                className={`${ADMIN_UI.btnPrimary} w-full`}
              >
                Create Staff Admin
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
