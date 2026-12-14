import type { AccountType, UserRole } from './commerce';

export type AdminRole = 'MASTER_ADMIN' | 'FINANCE_AUDITOR' | 'SUPPORT_AGENT' | 'RELEASE_MANAGER';

export type AdminPermission =
  | 'orders:verify'
  | 'refunds:decide'
  | 'licenses:control'
  | 'catalog:manage'
  | 'releases:publish'
  | 'orgs:verify'
  | 'support:manage'
  | 'admins:manage'
  | 'system:settings';

export interface StaffAdmin {
  id: string;
  fullName: string;
  email: string;
  adminRole: AdminRole;
  permissions: AdminPermission[];
  status: 'ACTIVE' | 'SUSPENDED';
  createdAt: string;
  lastLoginAt?: string;
}

export interface NotificationPreference {
  payment: boolean;
  license: boolean;
  update: boolean;
  security: boolean;
  support: boolean;
  marketing: boolean;
}

export interface UserSessionRecord {
  id: string;
  deviceLabel: string;
  ipApprox: string;
  createdAt: string;
  lastActiveAt: string;
  isCurrent: boolean;
  riskFlag: 'NORMAL' | 'NEW_DEVICE';
}

export interface PublicUser {
  id: string;
  fullName: string;
  email: string;
  mobile: string;
  accountType: AccountType;
  role: UserRole;
  adminRole?: AdminRole;
  adminPermissions?: AdminPermission[];
  organizationId?: string;
  emailVerified: boolean;
  mobileVerified: boolean;
  mfaEnabled: boolean;
  status?: 'ACTIVE' | 'SUSPENDED';
  suspendedReason?: string;
  suspendedAt?: string;
  createdAt?: string;
  notificationPreferences: NotificationPreference;
}

export interface SupportTicket {
  id: string;
  ticketNumber: string;
  accountId: string;
  organizationId?: string;
  productName: string;
  subject: string;
  category: 'LICENSING' | 'BILLING' | 'UPDATE' | 'ORGANIZATION' | 'TECHNICAL';
  priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  status: 'OPEN' | 'IN_PROGRESS' | 'ESCALATED' | 'RESOLVED';
  slaDueAt: string;
  createdAt: string;
  lastMessage: string;
}

export interface RecoveryAttachment {
  id: string;
  fileName: string;
  storedName: string;
  mimeType: 'image/png' | 'image/jpeg' | 'application/pdf';
  sizeBytes: number;
  uploadedAt: string;
}

export interface AccountRecoveryRequest {
  id: string;
  applicantName: string;
  emailOrMobile: string;
  handwrittenApplicationSummary: string;
  identityDocRef: string;
  attachments?: RecoveryAttachment[];
  status: 'PENDING_REVIEW' | 'APPROVED' | 'REJECTED';
  createdAt: string;
  reviewedBy?: string;
}

export interface AuditLogEntry {
  id: string;
  seq: number;
  timestamp: string;
  actorId: string;
  actorName: string;
  actorRole: string;
  action: string;
  targetType: string;
  targetId: string;
  summary: string;
  beforeSnapshot?: string;
  afterSnapshot?: string;
  prevHash: string;
  entryHash: string;
}

export interface MaintenanceConfig {
  website: boolean;
  customerDashboard: boolean;
  licenseApi: boolean;
  updateServer: boolean;
  noticeMessage: string;
}

export interface DomainConfig {
  primaryDomain: string;
  superAdminDomain: string;
}

export interface DailyTrendPoint {
  date: string;
  label: string;
  dailyActivations: number;
  cumulativeActivations: number;
  newActiveUsers: number;
  cumulativeActiveUsers: number;
}

export interface PublicBannerConfig {
  enabled: boolean;
  tone: 'INFO' | 'WARNING' | 'CRITICAL';
  message: string;
  startsAt?: string;
  endsAt?: string;
  linkLabel?: string;
  linkUrl?: string;
  updatedAt: string;
}

export interface SmsDeliveryLog {
  id: string;
  maskedRecipient: string;
  purpose: 'REGISTER' | 'SIGN_IN' | 'PORTAL_VERIFY' | 'PASSWORD_RESET' | 'ACCOUNT_RECOVERY' | 'ADMIN_TEST';
  deliveryMode: 'SMS_GATEWAY' | 'SANDBOX_PREVIEW';
  status: 'SENT' | 'FAILED';
  messageId?: string;
  summary: string;
  createdAt: string;
}

export interface KnowledgeArticle {
  id: string;
  title: string;
  category: 'LICENSING' | 'OFFLINE' | 'BILLING' | 'UPDATES' | 'ORGANIZATION';
  productName?: string;
  summary: string;
  steps: string[];
  published: boolean;
  updatedAt: string;
}

export interface SecurityAlert {
  id: string;
  type: 'FAILED_LOGIN' | 'TAMPER_CHECK' | 'HIGH_CRASH_RATE';
  severity: 'MEDIUM' | 'HIGH' | 'CRITICAL';
  targetIdentifier: string;
  surface: 'CUSTOMER_PORTAL' | 'STAFF_ADMIN' | 'SUPER_ADMIN' | 'SYSTEM';
  summary: string;
  createdAt: string;
  acknowledged: boolean;
  acknowledgedBy?: string;
  acknowledgedAt?: string;
}

export interface BackupConfig {
  autoScheduleEnabled: boolean;
  intervalHours: number;
  lastExportedAt?: string;
  lastExportedBy?: string;
}
