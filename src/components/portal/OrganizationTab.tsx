import React from 'react';
import type { Organization } from '../../types';

export type OrgSubTab = 'MEMBERS' | 'STRUCTURE' | 'GOVERNANCE';

interface OrganizationTabProps {
  organization: Organization;
  isCeo: boolean;
  activeSeats: number;
  totalSeats: number;
  orgSubTab: OrgSubTab;
  onOrgSubTabChange: (tab: OrgSubTab) => void;
  onPurchaseSeats: () => void;
  onMemberLifecycle: (
    memberId: string,
    action: 'ACTIVATE' | 'SUSPEND' | 'UNSUSPEND' | 'REMOVE' | 'REINVITE',
  ) => void;
  inviteForm: { fullName: string; email: string; mobile: string; roleId: string; branchId: string };
  onInviteFormChange: React.Dispatch<
    React.SetStateAction<{ fullName: string; email: string; mobile: string; roleId: string; branchId: string }>
  >;
  onInviteMember: (e: React.FormEvent) => void;
  onToggleRoleExportPerm: (roleId: string, currentPerms: string[]) => void;
  branchForm: { name: string; city: string };
  onBranchFormChange: React.Dispatch<React.SetStateAction<{ name: string; city: string }>>;
  onAddBranch: (e: React.FormEvent) => void;
  deptForm: { branchId: string; name: string };
  onDeptFormChange: React.Dispatch<React.SetStateAction<{ branchId: string; name: string }>>;
  onAddDepartment: (e: React.FormEvent) => void;
  teamForm: { departmentId: string; name: string };
  onTeamFormChange: React.Dispatch<React.SetStateAction<{ departmentId: string; name: string }>>;
  onAddTeam: (e: React.FormEvent) => void;
  docForm: {
    docType: 'TRADE_LICENSE' | 'OWNER_NID' | 'BUSINESS_ADDRESS_PROOF';
    fileName: string;
  };
  onDocFormChange: React.Dispatch<
    React.SetStateAction<{
      docType: 'TRADE_LICENSE' | 'OWNER_NID' | 'BUSINESS_ADDRESS_PROOF';
      fileName: string;
    }>
  >;
  onSubmitDocument: (e: React.FormEvent) => void;
  exportForm: { scope: string; reason: string; reauthConfirmed: boolean };
  onExportFormChange: React.Dispatch<
    React.SetStateAction<{ scope: string; reason: string; reauthConfirmed: boolean }>
  >;
  onDataExport: (e: React.FormEvent) => void;
  successionForm: {
    type: 'CEO_TRANSFER' | 'EXCEPTIONAL_SUCCESSION';
    proposedNewCeoName: string;
    proposedNewCeoEmail: string;
    supportingDocRef: string;
    reason: string;
  };
  onSuccessionFormChange: React.Dispatch<
    React.SetStateAction<{
      type: 'CEO_TRANSFER' | 'EXCEPTIONAL_SUCCESSION';
      proposedNewCeoName: string;
      proposedNewCeoEmail: string;
      supportingDocRef: string;
      reason: string;
    }>
  >;
  onSuccessionSubmit: (e: React.FormEvent) => void;
  closureReason: string;
  onClosureReasonChange: (reason: string) => void;
  onClosureSubmit: (e: React.FormEvent) => void;
}

export const OrganizationTab: React.FC<OrganizationTabProps> = ({
  organization,
  isCeo,
  activeSeats,
  totalSeats,
  orgSubTab,
  onOrgSubTabChange,
  onPurchaseSeats,
  onMemberLifecycle,
  inviteForm,
  onInviteFormChange,
  onInviteMember,
  onToggleRoleExportPerm,
  branchForm,
  onBranchFormChange,
  onAddBranch,
  deptForm,
  onDeptFormChange,
  onAddDepartment,
  teamForm,
  onTeamFormChange,
  onAddTeam,
  docForm,
  onDocFormChange,
  onSubmitDocument,
  exportForm,
  onExportFormChange,
  onDataExport,
  successionForm,
  onSuccessionFormChange,
  onSuccessionSubmit,
  closureReason,
  onClosureReasonChange,
  onClosureSubmit,
}) => {
  return (
    <div className="space-y-5">
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="text-xs text-[#64748B]">
            {organization.orgType} · {organization.country} ·{' '}
            <span
              className={`font-mono font-medium ${
                organization.verificationStatus === 'VERIFIED'
                  ? 'text-[#16A34A]'
                  : organization.verificationStatus === 'PENDING_REVIEW'
                  ? 'text-[#D97706]'
                  : 'text-[#DC2626]'
              }`}
            >
              {organization.verificationStatus}
            </span>
          </div>
          <h1 className="font-display text-lg font-semibold text-[#0F172A] mt-0.5">
            {organization.name}
          </h1>
          <div className="text-xs text-[#475569] mt-0.5">
            CEO: <span className="font-medium text-[#0F172A]">{organization.ceoName}</span> · Seats:{' '}
            <span className="font-mono tabular-nums">{activeSeats} / {totalSeats}</span>
          </div>
        </div>
        {isCeo && (
          <button
            type="button"
            onClick={onPurchaseSeats}
            className="px-4 py-2 text-xs font-medium text-white bg-[#1E40AF] rounded-lg hover:bg-[#1E3A8A] shrink-0"
          >
            +5 User Seats
          </button>
        )}
      </div>

      {/* Clean 3 Sub-Tabs for Organization */}
      <div className="flex items-center gap-2 border-b border-[#E2E8F0] text-xs">
        {(
          [
            { id: 'MEMBERS', label: 'Members & Roles' },
            { id: 'STRUCTURE', label: 'Branches & Teams' },
            { id: 'GOVERNANCE', label: 'Verification & CEO Controls' },
          ] as const
        ).map((sub) => (
          <button
            key={sub.id}
            type="button"
            onClick={() => onOrgSubTabChange(sub.id)}
            className={`px-3 py-2 font-medium border-b-2 transition-colors ${
              orgSubTab === sub.id
                ? 'border-[#1E40AF] text-[#1E40AF]'
                : 'border-transparent text-[#64748B] hover:text-[#0F172A]'
            }`}
          >
            {sub.label}
          </button>
        ))}
      </div>

      {/* SUB-TAB A: MEMBERS & ROLES */}
      {orgSubTab === 'MEMBERS' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#0F172A]">Staff Members</h2>
              <span className="text-xs font-mono text-[#64748B]">{activeSeats} / {totalSeats} seats</span>
            </div>

            <div className="divide-y divide-[#E2E8F0] text-xs">
              {organization.members.map((m) => (
                <div key={m.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <div className="font-semibold text-[#0F172A]">
                      {m.fullName} <span className="font-normal text-[#64748B]">({m.roleName})</span>
                    </div>
                    <div className="text-[#64748B]">
                      {m.email} · {m.status}
                    </div>
                  </div>
                  {m.userId !== organization.ceoUserId && (
                    <div className="flex flex-wrap gap-2">
                      {(m.status === 'INVITED' || m.status === 'PENDING_VERIFICATION') && (
                        <button
                          type="button"
                          onClick={() => onMemberLifecycle(m.id, 'ACTIVATE')}
                          className="text-[#16A34A] hover:underline"
                        >
                          Activate
                        </button>
                      )}
                      {m.status === 'ACTIVE' && (
                        <button
                          type="button"
                          onClick={() => onMemberLifecycle(m.id, 'SUSPEND')}
                          className="text-[#D97706] hover:underline"
                        >
                          Suspend
                        </button>
                      )}
                      {m.status === 'SUSPENDED' && (
                        <button
                          type="button"
                          onClick={() => onMemberLifecycle(m.id, 'UNSUSPEND')}
                          className="text-[#16A34A] hover:underline"
                        >
                          Unsuspend
                        </button>
                      )}
                      {m.status !== 'REMOVED' ? (
                        <button
                          type="button"
                          onClick={() => onMemberLifecycle(m.id, 'REMOVE')}
                          className="text-[#DC2626] hover:underline"
                        >
                          Remove
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onMemberLifecycle(m.id, 'REINVITE')}
                          className="text-[#1E40AF] hover:underline"
                        >
                          Reinvite
                        </button>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>

            <form onSubmit={onInviteMember} className="pt-4 border-t border-[#E2E8F0] space-y-2.5 text-xs">
              <div className="font-medium text-[#334155]">Invite Staff Member</div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="text"
                  required
                  placeholder="Full name"
                  value={inviteForm.fullName}
                  onChange={(e) => onInviteFormChange((p) => ({ ...p, fullName: e.target.value }))}
                  className="px-2.5 py-2 border border-[#CBD5E1] rounded-lg"
                />
                <input
                  type="email"
                  required
                  placeholder="Email"
                  value={inviteForm.email}
                  onChange={(e) => onInviteFormChange((p) => ({ ...p, email: e.target.value }))}
                  className="px-2.5 py-2 border border-[#CBD5E1] rounded-lg"
                />
                <input
                  type="text"
                  required
                  placeholder="Mobile"
                  value={inviteForm.mobile}
                  onChange={(e) => onInviteFormChange((p) => ({ ...p, mobile: e.target.value }))}
                  className="px-2.5 py-2 border border-[#CBD5E1] rounded-lg"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <select
                  value={inviteForm.roleId}
                  onChange={(e) => onInviteFormChange((p) => ({ ...p, roleId: e.target.value }))}
                  className="px-2.5 py-2 border border-[#CBD5E1] rounded-lg bg-white"
                >
                  {organization.roles.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
                <select
                  value={inviteForm.branchId}
                  onChange={(e) => onInviteFormChange((p) => ({ ...p, branchId: e.target.value }))}
                  className="px-2.5 py-2 border border-[#CBD5E1] rounded-lg bg-white"
                >
                  {organization.branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
                <button
                  type="submit"
                  className="px-3 py-2 font-medium text-white bg-[#1E40AF] rounded-lg hover:bg-[#1E3A8A]"
                >
                  Send Invite
                </button>
              </div>
            </form>
          </div>

          <div className="lg:col-span-5 bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-3">
            <h2 className="text-sm font-semibold text-[#0F172A]">Roles & Permissions</h2>
            <p className="text-xs text-[#64748B]">
              Only the CEO can modify role permissions. Delegated admins cannot escalate their own access.
            </p>
            <div className="space-y-2.5 text-xs">
              {organization.roles.map((r) => {
                const hasExport = r.permissions.includes('export:data');
                return (
                  <div key={r.id} className="p-3 bg-slate-50 border border-[#E2E8F0] rounded-lg flex items-center justify-between gap-2">
                    <div>
                      <div className="font-semibold text-[#0F172A]">{r.name}</div>
                      <div className="text-[#64748B]">Scope: {r.scope}</div>
                    </div>
                    {isCeo && r.name !== 'Owner / CEO' && (
                      <button
                        type="button"
                        onClick={() => onToggleRoleExportPerm(r.id, r.permissions)}
                        className="px-2.5 py-1 text-xs border border-[#CBD5E1] bg-white rounded-md hover:bg-slate-100"
                      >
                        {hasExport ? 'Revoke Export' : 'Grant Export'}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* SUB-TAB B: BRANCHES, DEPARTMENTS & TEAMS */}
      {orgSubTab === 'STRUCTURE' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-3">
            <h2 className="text-sm font-semibold text-[#0F172A]">Organization Structure</h2>
            <div className="space-y-3 text-xs">
              {organization.branches.map((br) => {
                const depts = organization.departments.filter((d) => d.branchId === br.id);
                return (
                  <div key={br.id} className="p-3.5 bg-slate-50 border border-[#E2E8F0] rounded-lg space-y-2">
                    <div className="font-semibold text-[#0F172A]">
                      {br.name} <span className="font-normal text-[#64748B]">({br.city})</span>
                    </div>
                    {depts.length === 0 ? (
                      <div className="text-[#64748B]">No departments yet</div>
                    ) : (
                      <div className="space-y-1.5 pl-3 border-l border-[#CBD5E1]">
                        {depts.map((dept) => {
                          const teams = organization.teams.filter((t) => t.departmentId === dept.id);
                          return (
                            <div key={dept.id}>
                              <span className="font-medium text-[#334155]">{dept.name}</span>
                              {teams.length > 0 && (
                                <span className="text-[#64748B]"> — Teams: {teams.map((t) => t.name).join(', ')}</span>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-5 bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-5 text-xs">
            <form onSubmit={onAddBranch} className="space-y-2">
              <div className="font-semibold text-[#0F172A]">Add Branch</div>
              <div className="flex gap-2">
                <input
                  type="text"
                  required
                  placeholder="Branch name"
                  value={branchForm.name}
                  onChange={(e) => onBranchFormChange((p) => ({ ...p, name: e.target.value }))}
                  className="flex-1 px-2.5 py-2 border border-[#CBD5E1] rounded-lg"
                />
                <input
                  type="text"
                  required
                  placeholder="City"
                  value={branchForm.city}
                  onChange={(e) => onBranchFormChange((p) => ({ ...p, city: e.target.value }))}
                  className="w-28 px-2.5 py-2 border border-[#CBD5E1] rounded-lg"
                />
              </div>
              <button type="submit" className="px-3 py-1.5 font-medium text-white bg-[#0F172A] rounded-lg">
                Add Branch
              </button>
            </form>

            <form onSubmit={onAddDepartment} className="pt-4 border-t border-[#E2E8F0] space-y-2">
              <div className="font-semibold text-[#0F172A]">Add Department</div>
              <div className="flex gap-2">
                <select
                  value={deptForm.branchId}
                  onChange={(e) => onDeptFormChange((p) => ({ ...p, branchId: e.target.value }))}
                  className="px-2.5 py-2 border border-[#CBD5E1] rounded-lg bg-white"
                >
                  {organization.branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  required
                  placeholder="Department name"
                  value={deptForm.name}
                  onChange={(e) => onDeptFormChange((p) => ({ ...p, name: e.target.value }))}
                  className="flex-1 px-2.5 py-2 border border-[#CBD5E1] rounded-lg"
                />
              </div>
              <button type="submit" className="px-3 py-1.5 font-medium text-white bg-[#0F172A] rounded-lg">
                Add Department
              </button>
            </form>

            {organization.departments.length > 0 && (
              <form onSubmit={onAddTeam} className="pt-4 border-t border-[#E2E8F0] space-y-2">
                <div className="font-semibold text-[#0F172A]">Add Team</div>
                <div className="flex gap-2">
                  <select
                    value={teamForm.departmentId}
                    onChange={(e) => onTeamFormChange((p) => ({ ...p, departmentId: e.target.value }))}
                    className="px-2.5 py-2 border border-[#CBD5E1] rounded-lg bg-white"
                  >
                    {organization.departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    required
                    placeholder="Team name"
                    value={teamForm.name}
                    onChange={(e) => onTeamFormChange((p) => ({ ...p, name: e.target.value }))}
                    className="flex-1 px-2.5 py-2 border border-[#CBD5E1] rounded-lg"
                  />
                </div>
                <button type="submit" className="px-3 py-1.5 font-medium text-white bg-[#0F172A] rounded-lg">
                  Add Team
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* SUB-TAB C: VERIFICATION, DATA EXPORT & CEO CONTROLS */}
      {orgSubTab === 'GOVERNANCE' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Verification Documents */}
            <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-3 text-xs">
              <h2 className="text-sm font-semibold text-[#0F172A]">Verification Documents</h2>
              {organization.documents.length === 0 ? (
                <div className="text-[#64748B]">No documents uploaded yet.</div>
              ) : (
                <div className="divide-y divide-[#E2E8F0] border border-[#E2E8F0] rounded-lg">
                  {organization.documents.map((doc) => (
                    <div key={doc.id} className="p-2.5 flex items-center justify-between gap-2">
                      <div>
                        <div className="font-medium text-[#0F172A]">{doc.docType}</div>
                        <div className="font-mono text-[#64748B]">{doc.fileName}</div>
                      </div>
                      <span className="font-mono font-medium">{doc.status}</span>
                    </div>
                  ))}
                </div>
              )}
              {isCeo && (
                <form onSubmit={onSubmitDocument} className="pt-3 border-t border-[#E2E8F0] space-y-2">
                  <select
                    value={docForm.docType}
                    onChange={(e) =>
                      onDocFormChange((p) => ({
                        ...p,
                        docType: e.target.value as 'TRADE_LICENSE' | 'OWNER_NID' | 'BUSINESS_ADDRESS_PROOF',
                      }))
                    }
                    className="w-full px-2.5 py-2 border border-[#CBD5E1] rounded-lg bg-white"
                  >
                    <option value="TRADE_LICENSE">Trade License</option>
                    <option value="OWNER_NID">Owner NID / Passport</option>
                    <option value="BUSINESS_ADDRESS_PROOF">Business Address Proof</option>
                  </select>
                  <input
                    type="text"
                    required
                    placeholder="Document file / reference (e.g. trade-license-2026.pdf)"
                    value={docForm.fileName}
                    onChange={(e) => onDocFormChange((p) => ({ ...p, fileName: e.target.value }))}
                    className="w-full px-2.5 py-2 border border-[#CBD5E1] rounded-lg"
                  />
                  <button type="submit" className="px-4 py-2 font-medium text-white bg-[#1E40AF] rounded-lg">
                    Submit Document
                  </button>
                </form>
              )}
            </div>

            {/* Audited Data Export */}
            <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-3 text-xs">
              <h2 className="text-sm font-semibold text-[#0F172A]">Audited Data Export (CEO Only)</h2>
              {isCeo ? (
                <form onSubmit={onDataExport} className="space-y-2.5">
                  <input
                    type="text"
                    required
                    value={exportForm.scope}
                    onChange={(e) => onExportFormChange((p) => ({ ...p, scope: e.target.value }))}
                    className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg"
                  />
                  <input
                    type="text"
                    required
                    placeholder="Export reason (e.g. Annual Audit)"
                    value={exportForm.reason}
                    onChange={(e) => onExportFormChange((p) => ({ ...p, reason: e.target.value }))}
                    className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg"
                  />
                  <label className="flex items-center gap-2 text-[#334155]">
                    <input
                      type="checkbox"
                      checked={exportForm.reauthConfirmed}
                      onChange={(e) => onExportFormChange((p) => ({ ...p, reauthConfirmed: e.target.checked }))}
                    />
                    <span>Confirm CEO re-authentication</span>
                  </label>
                  <button type="submit" className="px-4 py-2 font-medium text-white bg-[#0F172A] rounded-lg">
                    Export Organization Data
                  </button>
                </form>
              ) : (
                <p className="text-[#64748B]">
                  Only the verified Organization CEO can run audited full-ledger data exports.
                </p>
              )}
              {organization.dataExports.length > 0 && (
                <div className="pt-2 border-t border-[#E2E8F0] text-[#64748B]">
                  Latest export: {organization.dataExports[0].scope} ({organization.dataExports[0].status})
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* CEO Transfer & Succession */}
            <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-3 text-xs">
              <h2 className="text-sm font-semibold text-[#0F172A]">CEO Transfer & Succession</h2>
              <form onSubmit={onSuccessionSubmit} className="space-y-2.5">
                <select
                  value={isCeo ? successionForm.type : 'EXCEPTIONAL_SUCCESSION'}
                  onChange={(e) =>
                    onSuccessionFormChange((p) => ({
                      ...p,
                      type: e.target.value as 'CEO_TRANSFER' | 'EXCEPTIONAL_SUCCESSION',
                    }))
                  }
                  className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg bg-white"
                >
                  {isCeo && <option value="CEO_TRANSFER">Voluntary CEO Transfer (CEO Only)</option>}
                  <option value="EXCEPTIONAL_SUCCESSION">Exceptional Succession (Requires Admin Review)</option>
                </select>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    required
                    placeholder="New CEO Name"
                    value={successionForm.proposedNewCeoName}
                    onChange={(e) =>
                      onSuccessionFormChange((p) => ({ ...p, proposedNewCeoName: e.target.value }))
                    }
                    className="px-3 py-2 border border-[#CBD5E1] rounded-lg"
                  />
                  <input
                    type="email"
                    required
                    placeholder="New CEO Email"
                    value={successionForm.proposedNewCeoEmail}
                    onChange={(e) =>
                      onSuccessionFormChange((p) => ({ ...p, proposedNewCeoEmail: e.target.value }))
                    }
                    className="px-3 py-2 border border-[#CBD5E1] rounded-lg"
                  />
                </div>
                <input
                  type="text"
                  required
                  placeholder="Supporting document reference"
                  value={successionForm.supportingDocRef}
                  onChange={(e) =>
                    onSuccessionFormChange((p) => ({ ...p, supportingDocRef: e.target.value }))
                  }
                  className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg"
                />
                <input
                  type="text"
                  required
                  placeholder="Reason for transfer"
                  value={successionForm.reason}
                  onChange={(e) => onSuccessionFormChange((p) => ({ ...p, reason: e.target.value }))}
                  className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg"
                />
                <button type="submit" className="px-4 py-2 font-medium text-white bg-[#1E40AF] rounded-lg">
                  Submit CEO Transfer
                </button>
              </form>
              {organization.successionRequests.length > 0 && (
                <div className="pt-2 border-t border-[#E2E8F0] space-y-1">
                  {organization.successionRequests.map((s) => (
                    <div key={s.id} className="flex justify-between text-[#475569]">
                      <span>{s.proposedNewCeoName}</span>
                      <span className="font-mono">{s.status}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Organization Closure */}
            <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-3 text-xs">
              <h2 className="text-sm font-semibold text-[#0F172A]">Close Organization (CEO Only)</h2>
              <p className="text-[#64748B]">
                Controlled closure keeps a 30-day data export window and requires Super Admin approval.
              </p>
              {isCeo ? (
                <form onSubmit={onClosureSubmit} className="space-y-2.5">
                  <textarea
                    rows={3}
                    required
                    placeholder="Reason for closing organization..."
                    value={closureReason}
                    onChange={(e) => onClosureReasonChange(e.target.value)}
                    className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 font-medium text-[#DC2626] border border-red-200 rounded-lg hover:bg-red-50"
                  >
                    Request Organization Closure
                  </button>
                </form>
              ) : (
                <div className="text-[#64748B]">
                  Only the verified Organization CEO can request organization closure.
                </div>
              )}
              {organization.closureRequests.length > 0 && (
                <div className="pt-2 border-t border-[#E2E8F0] space-y-1">
                  {organization.closureRequests.map((c) => (
                    <div key={c.id} className="flex justify-between text-[#475569]">
                      <span className="truncate">{c.reason}</span>
                      <span className="font-mono shrink-0">{c.status}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Recent Org Activity */}
          <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-3 text-xs">
            <h2 className="text-sm font-semibold text-[#0F172A]">Recent Organization Activity</h2>
            <div className="divide-y divide-[#E2E8F0]">
              {organization.activityLogs.slice(0, 8).map((act) => (
                <div key={act.id} className="py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                  <div>
                    <span className="font-medium text-[#0F172A]">{act.actorName}</span> —{' '}
                    <span className="text-[#334155]">{act.summary}</span>
                  </div>
                  <span className="font-mono text-[11px] text-[#64748B] shrink-0">
                    {new Date(act.timestamp).toLocaleDateString()}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
