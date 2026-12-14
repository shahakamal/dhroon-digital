import type {
  AccountRecoveryRequest,
  AdminPermission,
  AdminRole,
  AuditLogEntry,
  BackupConfig,
  DeviceTrialRecord,
  DiscountCoupon,
  DomainConfig,
  KnowledgeArticle,
  License,
  MaintenanceConfig,
  Order,
  Organization,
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
  UserSessionRecord,
} from '../../src/types';

export interface StoredUser extends PublicUser {
  passwordHash: string;
  mfaSecret?: string;
}

export interface StoredStaffAdmin extends StaffAdmin {
  passwordHash: string;
  mfaSecret?: string;
}

export const ALL_ADMIN_PERMISSIONS: AdminPermission[] = [
  'orders:verify',
  'refunds:decide',
  'licenses:control',
  'catalog:manage',
  'releases:publish',
  'orgs:verify',
  'support:manage',
  'admins:manage',
  'system:settings',
];

export const ADMIN_ROLE_DEFAULTS: Record<AdminRole, AdminPermission[]> = {
  MASTER_ADMIN: [...ALL_ADMIN_PERMISSIONS],
  FINANCE_AUDITOR: ['orders:verify', 'refunds:decide', 'licenses:control'],
  SUPPORT_AGENT: ['licenses:control', 'orgs:verify', 'support:manage'],
  RELEASE_MANAGER: ['catalog:manage', 'releases:publish'],
};

export interface PlatformState {
  users: StoredUser[];
  staffAdmins: StoredStaffAdmin[];
  superAdminClaimed: boolean;
  superAdminHash?: string;
  superAdminMfaSecret?: string;
  products: SoftwareProduct[];
  orders: Order[];
  subscriptions: SoftwareSubscription[];
  licenses: License[];
  deviceTrials: DeviceTrialRecord[];
  organizations: Organization[];
  releases: SoftwareRelease[];
  refundRequests: RefundRequest[];
  supportTickets: SupportTicket[];
  recoveryRequests: AccountRecoveryRequest[];
  auditLogs: AuditLogEntry[];
  maintenance: MaintenanceConfig;
  domainConfig: DomainConfig;
  publicBanner: PublicBannerConfig;
  paymentAccounts: PaymentAccount[];
  coupons: DiscountCoupon[];
  taxConfig: TaxConfig;
  knowledgeBase: KnowledgeArticle[];
  securityAlerts: SecurityAlert[];
  smsDeliveryLogs?: SmsDeliveryLog[];
  backupConfig: BackupConfig;
  sessionsByUser: Record<string, UserSessionRecord[]>;
  revokedSessionIds: string[];
  processedWebhookEventIds: string[];
}
