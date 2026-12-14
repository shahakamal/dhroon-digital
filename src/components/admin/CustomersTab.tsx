import React, { useState } from 'react';
import { Lock, LogOut, Search, ShieldAlert, UserCheck, UserX } from 'lucide-react';
import type { AdminPermission } from '../../types';
import { ADMIN_UI, type AdminCustomerSummary } from './constants';

interface CustomersTabProps {
  customers: AdminCustomerSummary[];
  hasPermission: (perm: AdminPermission) => boolean;
  onUpdateCustomerStatus: (userId: string, status: 'ACTIVE' | 'SUSPENDED', reason?: string) => void;
  onRevokeCustomerSessions: (userId: string, email: string) => void;
}

export const CustomersTab: React.FC<CustomersTabProps> = ({
  customers,
  hasPermission,
  onUpdateCustomerStatus,
  onRevokeCustomerSessions,
}) => {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'ALL' | 'ACTIVE' | 'SUSPENDED' | 'INDIVIDUAL' | 'ORGANIZATION'>('ALL');
  const [suspendReasons, setSuspendReasons] = useState<Record<string, string>>({});
  const [confirmSuspendId, setConfirmSuspendId] = useState<string | null>(null);

  const canManageCustomers = hasPermission('orgs:verify') || hasPermission('support:manage');
  const canRevokeSessions = canManageCustomers || hasPermission('licenses:control');

  const filtered = customers.filter((c) => {
    const status = c.status ?? 'ACTIVE';
    if (filter === 'ACTIVE' && status !== 'ACTIVE') return false;
    if (filter === 'SUSPENDED' && status !== 'SUSPENDED') return false;
    if (filter === 'INDIVIDUAL' && c.accountType !== 'INDIVIDUAL') return false;
    if (filter === 'ORGANIZATION' && c.accountType !== 'ORGANIZATION') return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      return (
        c.fullName.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        c.mobile.toLowerCase().includes(q) ||
        c.id.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const suspendedCount = customers.filter((c) => (c.status ?? 'ACTIVE') === 'SUSPENDED').length;

  return (
    <div className="space-y-4">
      {!canManageCustomers && (
        <div className={ADMIN_UI.readOnlyBanner}>
          <Lock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
          <span>Read-only access: org verification or support permission is required to suspend or reactivate customer accounts.</span>
        </div>
      )}

      <div className={`${ADMIN_UI.card} overflow-hidden`}>
        <div className={ADMIN_UI.cardHeader}>
          <div>
            <h2 className={ADMIN_UI.sectionTitle}>Customer Directory &amp; Account Control</h2>
            <p className={ADMIN_UI.sectionDesc}>
              Inspect registered customer accounts, verify phone/MFA posture, force sign-out active sessions, or suspend abusive accounts.
            </p>
          </div>
          <div className="flex items-center gap-3 text-xs font-mono text-slate-500 tabular-nums shrink-0">
            <span>{customers.length} total</span>
            {suspendedCount > 0 && (
              <span className="text-red-700 font-semibold">{suspendedCount} suspended</span>
            )}
          </div>
        </div>

        <div className="px-6 py-3.5 bg-slate-50/70 border-b border-slate-200 flex flex-col sm:flex-row gap-2.5 text-xs">
          <div className="relative flex-1 flex items-center">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 pointer-events-none" />
            <input
              type="text"
              placeholder="Search name, email, mobile, or account ID..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className={`${ADMIN_UI.input} pl-8`}
            />
          </div>
          <select
            aria-label="Filter customer accounts"
            value={filter}
            onChange={(e) =>
              setFilter(e.target.value as 'ALL' | 'ACTIVE' | 'SUSPENDED' | 'INDIVIDUAL' | 'ORGANIZATION')
            }
            className={`${ADMIN_UI.select} font-mono`}
          >
            <option value="ALL">All Accounts</option>
            <option value="ACTIVE">ACTIVE</option>
            <option value="SUSPENDED">SUSPENDED</option>
            <option value="INDIVIDUAL">INDIVIDUAL</option>
            <option value="ORGANIZATION">ORGANIZATION</option>
          </select>
        </div>

        <div className={ADMIN_UI.dividerList}>
          {filtered.length === 0 ? (
            <div className="p-8 text-center text-slate-500">
              {customers.length === 0
                ? 'No registered customer accounts yet.'
                : 'No customer accounts match your current search or filter.'}
            </div>
          ) : (
            filtered.map((cust) => {
              const status = cust.status ?? 'ACTIVE';
              const isSuspended = status === 'SUSPENDED';
              const reasonInput = suspendReasons[cust.id] ?? '';
              return (
                <div key={cust.id} className="px-6 py-4 space-y-3">
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-slate-900">{cust.fullName}</span>
                        <span className="font-mono text-[11px] text-slate-500">({cust.id})</span>
                        <span
                          className={`font-mono text-[11px] font-semibold ${
                            isSuspended ? 'text-red-700' : 'text-emerald-700'
                          }`}
                        >
                          {status}
                        </span>
                        <span className="font-mono text-[11px] text-slate-600">
                          {cust.accountType} · {cust.role}
                        </span>
                        {cust.mobileVerified && (
                          <span className="font-mono text-[11px] text-emerald-700">MOBILE VERIFIED</span>
                        )}
                      </div>
                      <div className="text-slate-600 font-mono text-[11px] tabular-nums">
                        {cust.email} · {cust.mobile} · Joined {cust.createdAt ? cust.createdAt.slice(0, 10) : '—'}
                      </div>
                      <div className="text-[11px] text-slate-500 tabular-nums">
                        Orders: <strong className="text-slate-800 font-mono">{cust.ordersCount}</strong> · Licenses:{' '}
                        <strong className="text-slate-800 font-mono">{cust.licensesCount}</strong> · Active Sessions:{' '}
                        <strong className="text-slate-800 font-mono">{cust.activeSessionsCount}</strong>
                      </div>
                      {isSuspended && cust.suspendedReason && (
                        <div className="flex items-center gap-1.5 text-xs text-red-700 pt-0.5">
                          <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                          <span>{cust.suspendedReason}</span>
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {canRevokeSessions && cust.activeSessionsCount > 0 && (
                        <button
                          type="button"
                          onClick={() => onRevokeCustomerSessions(cust.id, cust.email)}
                          className={ADMIN_UI.btnSecondary}
                        >
                          <LogOut className="w-3.5 h-3.5" />
                          <span>Force Sign Out ({cust.activeSessionsCount})</span>
                        </button>
                      )}

                      {canManageCustomers && !isSuspended && (
                        confirmSuspendId === cust.id ? (
                          <div className="flex flex-wrap items-center gap-2">
                            <input
                              type="text"
                              placeholder="Suspension reason..."
                              value={reasonInput}
                              onChange={(e) =>
                                setSuspendReasons((p) => ({ ...p, [cust.id]: e.target.value }))
                              }
                              className={`${ADMIN_UI.input} w-48 py-1.5`}
                            />
                            <button
                              type="button"
                              onClick={() => {
                                setConfirmSuspendId(null);
                                onUpdateCustomerStatus(cust.id, 'SUSPENDED', reasonInput || undefined);
                                setSuspendReasons((p) => {
                                  const next = { ...p };
                                  delete next[cust.id];
                                  return next;
                                });
                              }}
                              className={ADMIN_UI.btnDangerSolid}
                            >
                              Confirm Suspend
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmSuspendId(null)}
                              className={ADMIN_UI.btnSecondary}
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmSuspendId(cust.id)}
                            className={ADMIN_UI.btnDangerOutline}
                          >
                            <UserX className="w-3.5 h-3.5" />
                            <span>Suspend Account</span>
                          </button>
                        )
                      )}

                      {canManageCustomers && isSuspended && (
                        <button
                          type="button"
                          onClick={() => onUpdateCustomerStatus(cust.id, 'ACTIVE')}
                          className={ADMIN_UI.btnPositive}
                        >
                          <UserCheck className="w-3.5 h-3.5" />
                          <span>Reactivate</span>
                        </button>
                      )}
                    </div>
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
