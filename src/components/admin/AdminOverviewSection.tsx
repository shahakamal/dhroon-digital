import React from 'react';
import { ArrowRight, CheckCircle2 } from 'lucide-react';
import type { AdminRole, DailyTrendPoint } from '../../types';
import { formatMoney, type CurrencyCode } from '../../utils/currency';
import { ActivationTrendsChart } from './ActivationTrendsChart';
import { ADMIN_ROLE_VIEWS, ADMIN_UI, type AdminTab } from './constants';

interface AdminOverviewSectionProps {
  currency: CurrencyCode;
  viewRole?: AdminRole;
  visibleTabs?: AdminTab[];
  confirmedRevenue: number;
  pendingOrdersCount: number;
  pendingRefundsCount: number;
  pendingOrgCount: number;
  pendingRecoveryCount?: number;
  openTicketsCount: number;
  crashAlertReleasesCount: number;
  unackedAlertsCount: number;
  activeLicensesCount: number;
  totalLicensesCount: number;
  productsCount?: number;
  releasesCount?: number;
  auditVerification: { valid: boolean; checkedCount: number; brokenAtSeq?: number };
  dailyTrends: DailyTrendPoint[];
  customersCount: number;
  trendDays: 7 | 14 | 30;
  trendMetricMode: 'COMBINED' | 'DAILY';
  onTrendDaysChange: (days: 7 | 14 | 30) => void;
  onTrendMetricModeChange: (mode: 'COMBINED' | 'DAILY') => void;
  onNavigateTab: (tab: AdminTab, orgSubTab?: 'ORGS' | 'RECOVERY' | 'TICKETS') => void;
}

export const AdminOverviewSection: React.FC<AdminOverviewSectionProps> = ({
  currency,
  viewRole = 'MASTER_ADMIN',
  visibleTabs,
  confirmedRevenue,
  pendingOrdersCount,
  pendingRefundsCount,
  pendingOrgCount,
  pendingRecoveryCount = 0,
  openTicketsCount,
  crashAlertReleasesCount,
  unackedAlertsCount,
  activeLicensesCount,
  totalLicensesCount,
  productsCount = 0,
  releasesCount = 0,
  auditVerification,
  dailyTrends,
  customersCount,
  trendDays,
  trendMetricMode,
  onTrendDaysChange,
  onTrendMetricModeChange,
  onNavigateTab,
}) => {
  const allowedTabSet = new Set<AdminTab>(visibleTabs ?? ADMIN_ROLE_VIEWS[viewRole].tabs);

  const allAttentionItems: Array<{
    key: string;
    title: string;
    detail: string;
    count: number;
    tone: 'amber' | 'red' | 'slate';
    targetTab: AdminTab;
    targetOrgSubTab?: 'ORGS' | 'RECOVERY' | 'TICKETS';
    actionLabel: string;
  }> = [
    {
      key: 'orders',
      title: 'Bank Transfers Awaiting Verification',
      detail: 'Customer payments pending manual approval before license activation.',
      count: pendingOrdersCount,
      tone: 'amber' as const,
      targetTab: 'COMMERCE' as const,
      actionLabel: 'Review Orders',
    },
    {
      key: 'refunds',
      title: 'Pending Refund Requests',
      detail: 'Customer refund claims requiring finance approval or rejection.',
      count: pendingRefundsCount,
      tone: 'amber' as const,
      targetTab: 'COMMERCE' as const,
      actionLabel: 'Review Refunds',
    },
    {
      key: 'alerts',
      title: 'Unacknowledged Security Alerts',
      detail: 'Failed login bursts or integrity notifications need operator review.',
      count: unackedAlertsCount,
      tone: 'red' as const,
      targetTab: 'AUDIT_MAINTENANCE' as const,
      actionLabel: 'Inspect Alerts',
    },
    {
      key: 'crashes',
      title: 'Release Crash Telemetry Alerts',
      detail: 'Active desktop build exceeded safe crash threshold; rollback ready.',
      count: crashAlertReleasesCount,
      tone: 'red' as const,
      targetTab: 'CATALOG_RELEASES' as const,
      actionLabel: 'Inspect Releases',
    },
    {
      key: 'recovery',
      title: 'Account Recovery Applications',
      detail: 'Submitted handwritten account recovery requests awaiting identity verification.',
      count: pendingRecoveryCount,
      tone: 'amber' as const,
      targetTab: 'ORGANIZATIONS' as const,
      targetOrgSubTab: 'RECOVERY' as const,
      actionLabel: 'Review Recovery',
    },
    {
      key: 'orgs',
      title: 'Organization Verifications & Support',
      detail: `${pendingOrgCount} org review(s) · ${openTicketsCount} open customer ticket(s).`,
      count: pendingOrgCount + openTicketsCount,
      tone: 'slate' as const,
      targetTab: 'ORGANIZATIONS' as const,
      actionLabel: 'Open Queue',
    },
  ];

  const attentionItems = allAttentionItems.filter(
    (item) => item.count > 0 && allowedTabSet.has(item.targetTab),
  );

  const kpiCards: Array<{ label: string; value: string; tone?: string }> =
    viewRole === 'FINANCE_AUDITOR'
      ? [
          {
            label: 'Confirmed Revenue',
            value: formatMoney(confirmedRevenue, currency, { compactDecimals: true }),
          },
          {
            label: 'Pending Bank Transfers',
            value: String(pendingOrdersCount),
            tone: pendingOrdersCount > 0 ? 'text-amber-700' : 'text-slate-900',
          },
          {
            label: 'Pending Refunds',
            value: String(pendingRefundsCount),
            tone: pendingRefundsCount > 0 ? 'text-amber-700' : 'text-slate-900',
          },
          {
            label: 'Audit Chain Integrity',
            value: `${auditVerification.valid ? 'VERIFIED' : 'ALERT'} · ${auditVerification.checkedCount}`,
            tone: auditVerification.valid ? 'text-emerald-700' : 'text-red-700',
          },
        ]
      : viewRole === 'SUPPORT_AGENT'
      ? [
          {
            label: 'Pending Org Reviews',
            value: String(pendingOrgCount),
            tone: pendingOrgCount > 0 ? 'text-amber-700' : 'text-slate-900',
          },
          {
            label: 'Open Support Tickets',
            value: String(openTicketsCount),
            tone: openTicketsCount > 0 ? 'text-amber-700' : 'text-slate-900',
          },
          {
            label: 'Active Licenses',
            value: `${activeLicensesCount} / ${totalLicensesCount}`,
          },
          {
            label: 'Registered Customers',
            value: String(customersCount),
          },
        ]
      : viewRole === 'RELEASE_MANAGER'
      ? [
          {
            label: 'Catalog Products',
            value: String(productsCount),
          },
          {
            label: 'Tracked Releases',
            value: String(releasesCount),
          },
          {
            label: 'Crash Alert Releases',
            value: String(crashAlertReleasesCount),
            tone: crashAlertReleasesCount > 0 ? 'text-red-700' : 'text-emerald-700',
          },
          {
            label: 'Active Licenses',
            value: `${activeLicensesCount} / ${totalLicensesCount}`,
          },
        ]
      : [
          {
            label: 'Confirmed Revenue',
            value: formatMoney(confirmedRevenue, currency, { compactDecimals: true }),
          },
          {
            label: 'Pending Approvals',
            value: String(pendingOrdersCount + pendingRefundsCount),
            tone: pendingOrdersCount + pendingRefundsCount > 0 ? 'text-amber-700' : 'text-slate-900',
          },
          {
            label: 'Active Licenses',
            value: `${activeLicensesCount} / ${totalLicensesCount}`,
          },
          {
            label: 'Audit Chain Integrity',
            value: `${auditVerification.valid ? 'VERIFIED' : 'ALERT'} · ${auditVerification.checkedCount} entries`,
            tone: auditVerification.valid ? 'text-emerald-700' : 'text-red-700',
          },
        ];

  return (
    <div className="space-y-6">
      {/* Unified Single-Elevation Role-Tailored 4-Metric KPI Strip */}
      <div className={`${ADMIN_UI.card} grid grid-cols-2 xl:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 overflow-hidden`}>
        {kpiCards.map((kpi) => (
          <div key={kpi.label} className="p-5">
            <div className="text-xs font-medium text-slate-500">{kpi.label}</div>
            <div className={`font-mono text-xl sm:text-2xl font-semibold mt-1.5 tabular-nums tracking-tight ${kpi.tone ?? 'text-slate-900'}`}>
              {kpi.value}
            </div>
          </div>
        ))}
      </div>

      {/* Actionable Attention Queue */}
      <div className={`${ADMIN_UI.card} overflow-hidden`}>
        <div className={ADMIN_UI.cardHeader}>
          <div>
            <h2 className={ADMIN_UI.sectionTitle}>Action Required</h2>
            <p className={ADMIN_UI.sectionDesc}>
              {viewRole === 'MASTER_ADMIN'
                ? 'Quick shortcuts to pending verifications, customer tickets, and security alerts.'
                : `Filtered priority queues for ${ADMIN_ROLE_VIEWS[viewRole].label}.`}
            </p>
          </div>
          <span className="font-mono text-xs text-slate-500 tabular-nums shrink-0">
            {attentionItems.length} queue{attentionItems.length === 1 ? '' : 's'}
          </span>
        </div>

        {attentionItems.length === 0 ? (
          <div className="px-6 py-5 flex items-center gap-2.5 text-xs text-emerald-700">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>All queues are clear. No pending approvals, open tickets, or unacknowledged alerts.</span>
          </div>
        ) : (
          <div className={ADMIN_UI.dividerList}>
            {attentionItems.map((item) => (
              <div
                key={item.key}
                className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/60 transition-colors"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 font-medium text-slate-900">
                    <span
                      className={`font-mono font-semibold tabular-nums ${
                        item.tone === 'red'
                          ? 'text-red-700'
                          : item.tone === 'amber'
                          ? 'text-amber-700'
                          : 'text-slate-700'
                      }`}
                    >
                      {item.count}
                    </span>
                    <span className="text-slate-300" aria-hidden="true">·</span>
                    <span>{item.title}</span>
                  </div>
                  <div className="text-slate-500 mt-0.5">{item.detail}</div>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateTab(item.targetTab, item.targetOrgSubTab)}
                  className={ADMIN_UI.btnSecondary}
                >
                  <span>{item.actionLabel}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Trends Chart */}
      <ActivationTrendsChart
        dailyTrends={dailyTrends}
        customersCount={customersCount}
        trendDays={trendDays}
        trendMetricMode={trendMetricMode}
        onTrendDaysChange={onTrendDaysChange}
        onTrendMetricModeChange={onTrendMetricModeChange}
      />
    </div>
  );
};
