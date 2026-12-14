import type {
  AccountRecoveryRequest,
  AdminPermission,
  AdminRole,
  AuditLogEntry,
  BackupConfig,
  DailyTrendPoint,
  DeviceTrialRecord,
  DiscountCoupon,
  DomainConfig,
  KnowledgeArticle,
  License,
  MaintenanceConfig,
  Order,
  Organization,
  PayledgerPublicStatus,
  PaymentAccount,
  PublicBannerConfig,
  PublicUser,
  RefundRequest,
  SecurityAlert,
  SmsDeliveryLog,
  SoftwareProduct,
  SoftwareRelease,
  SoftwareSubscription,
  StaffAdmin,
  SupportTicket,
  TaxConfig,
} from '../../types';

export interface AdminCustomerSummary extends PublicUser {
  ordersCount: number;
  licensesCount: number;
  activeSessionsCount: number;
}

export interface AdminOverviewResponse {
  products: SoftwareProduct[];
  orders: Order[];
  subscriptions: SoftwareSubscription[];
  licenses: License[];
  deviceTrials?: DeviceTrialRecord[];
  organizations: Organization[];
  releases: SoftwareRelease[];
  refundRequests: RefundRequest[];
  supportTickets: SupportTicket[];
  recoveryRequests: AccountRecoveryRequest[];
  staffAdmins: StaffAdmin[];
  paymentAccounts?: PaymentAccount[];
  payledgerStatus?: PayledgerPublicStatus;
  coupons: DiscountCoupon[];
  taxConfig: TaxConfig;
  publicBanner: PublicBannerConfig;
  knowledgeBase: KnowledgeArticle[];
  securityAlerts: SecurityAlert[];
  smsDeliveryLogs?: SmsDeliveryLog[];
  smsGatewayConfigured?: boolean;
  backupConfig: BackupConfig;
  auditLogs: AuditLogEntry[];
  auditVerification: { valid: boolean; checkedCount: number; brokenAtSeq?: number };
  maintenance: MaintenanceConfig;
  domainConfig: DomainConfig;
  customersCount: number;
  customers?: AdminCustomerSummary[];
  dailyTrends?: DailyTrendPoint[];
}

export type AdminTab =
  | 'OVERVIEW'
  | 'COMMERCE'
  | 'LICENSES'
  | 'CATALOG_RELEASES'
  | 'ORGANIZATIONS'
  | 'CUSTOMERS'
  | 'ADMIN_TEAM'
  | 'AUDIT_MAINTENANCE';

export const PERMISSION_LABELS: Array<{ id: AdminPermission; label: string }> = [
  { id: 'orders:verify', label: 'Verify Bank Orders' },
  { id: 'refunds:decide', label: 'Approve Refunds' },
  { id: 'licenses:control', label: 'Suspend / Revoke Licenses' },
  { id: 'catalog:manage', label: 'Manage Software & Packages' },
  { id: 'releases:publish', label: 'Publish Releases' },
  { id: 'orgs:verify', label: 'Verify Orgs & Recovery' },
  { id: 'support:manage', label: 'Manage Support Tickets' },
  { id: 'admins:manage', label: 'Manage Admin Team' },
  { id: 'system:settings', label: 'Domains & Maintenance' },
];

export const ROLE_PRESETS: Record<AdminRole, AdminPermission[]> = {
  MASTER_ADMIN: PERMISSION_LABELS.map((p) => p.id),
  FINANCE_AUDITOR: ['orders:verify', 'refunds:decide', 'licenses:control'],
  SUPPORT_AGENT: ['licenses:control', 'orgs:verify', 'support:manage'],
  RELEASE_MANAGER: ['catalog:manage', 'releases:publish'],
};

export interface AdminRoleViewProfile {
  role: AdminRole;
  label: string;
  shortLabel: string;
  description: string;
  tabs: AdminTab[];
  defaultTab: AdminTab;
}

export const ADMIN_ROLE_VIEW_LIST: AdminRoleViewProfile[] = [
  {
    role: 'MASTER_ADMIN',
    label: 'Master Console',
    shortLabel: 'Master',
    description: 'Full platform control across revenue, licensing, software releases, governance, admin team, and security.',
    tabs: ['OVERVIEW', 'COMMERCE', 'LICENSES', 'CATALOG_RELEASES', 'ORGANIZATIONS', 'CUSTOMERS', 'ADMIN_TEAM', 'AUDIT_MAINTENANCE'],
    defaultTab: 'OVERVIEW',
  },
  {
    role: 'FINANCE_AUDITOR',
    label: 'Auditor View',
    shortLabel: 'Auditor',
    description: 'Focused view for bank transfer approvals, refunds, reconciliation, license audits, and tamper-evident audit logs.',
    tabs: ['OVERVIEW', 'COMMERCE', 'LICENSES', 'AUDIT_MAINTENANCE'],
    defaultTab: 'OVERVIEW',
  },
  {
    role: 'SUPPORT_AGENT',
    label: 'Support View',
    shortLabel: 'Support',
    description: 'Focused view for organization verification, customer directory, CEO transfers, identity recovery, support tickets, and PC device seats.',
    tabs: ['OVERVIEW', 'ORGANIZATIONS', 'CUSTOMERS', 'LICENSES'],
    defaultTab: 'OVERVIEW',
  },
  {
    role: 'RELEASE_MANAGER',
    label: 'Product Manager View',
    shortLabel: 'Product Mgr',
    description: 'Focused view for Windows installer uploads, pricing packages, staged rollouts, crash rollbacks, and promo campaigns.',
    tabs: ['OVERVIEW', 'CATALOG_RELEASES', 'COMMERCE'],
    defaultTab: 'OVERVIEW',
  },
];

export const ADMIN_ROLE_VIEWS: Record<AdminRole, AdminRoleViewProfile> = ADMIN_ROLE_VIEW_LIST.reduce(
  (acc, item) => {
    acc[item.role] = item;
    return acc;
  },
  {} as Record<AdminRole, AdminRoleViewProfile>,
);

/**
 * Shared Super Admin Design System tokens:
 * - 60% clean slate-50 canvas (#F8FAFC)
 * - 30% crisp white single-elevation surfaces (#FFFFFF) & slate-200 hairline dividers
 * - 10% neutral charcoal (#0F172A) primary actions + semantic status text only
 */
export const ADMIN_UI = {
  card: 'bg-white border border-slate-200 rounded-xl',
  cardHeader: 'px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3',
  cardBody: 'p-6',
  sectionTitle: 'font-display text-sm font-semibold text-slate-900 tracking-tight',
  sectionDesc: 'text-xs text-slate-500 mt-0.5 leading-relaxed',
  dividerList: 'divide-y divide-slate-200 text-xs',
  subTabTrack: 'inline-flex items-center gap-1 p-1 bg-slate-100 border border-slate-200 rounded-lg overflow-x-auto max-w-full',
  subTabBtn: (active: boolean) =>
    `px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors duration-150 cursor-pointer ${
      active
        ? 'bg-white text-slate-900 shadow-xs'
        : 'text-slate-600 hover:text-slate-900'
    }`,
  input:
    'w-full px-3 py-2 text-xs text-slate-900 bg-white border border-slate-300 rounded-lg placeholder:text-slate-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/15 focus-visible:border-slate-500 transition-colors',
  select:
    'px-3 py-2 text-xs text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/15 focus-visible:border-slate-500 transition-colors',
  btnPrimary:
    'inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50 transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer',
  btnSecondary:
    'inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 hover:text-slate-900 disabled:opacity-50 transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer',
  btnPositive:
    'inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:opacity-50 transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer',
  btnDangerOutline:
    'inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium text-red-700 bg-white border border-red-200 rounded-lg hover:bg-red-50 disabled:opacity-50 transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer',
  btnDangerSolid:
    'inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-red-600 rounded-lg hover:bg-red-700 disabled:opacity-50 transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer',
  readOnlyBanner:
    'px-4 py-3 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-600 flex items-center gap-2',
} as const;
