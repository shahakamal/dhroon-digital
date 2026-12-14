import { appendAuditLog } from './audit';
import type { PlatformState } from './types';

export function createInitialState(): PlatformState {
  const nowIso = new Date().toISOString();

  const state: PlatformState = {
    users: [],
    staffAdmins: [],
    superAdminClaimed: false,
    products: [],
    orders: [],
    subscriptions: [],
    licenses: [],
    deviceTrials: [],
    organizations: [],
    releases: [],
    refundRequests: [],
    supportTickets: [],
    recoveryRequests: [],
    auditLogs: [],
    maintenance: {
      website: false,
      customerDashboard: false,
      licenseApi: false,
      updateServer: false,
      noticeMessage: '',
    },
    domainConfig: {
      primaryDomain: process.env.PRIMARY_DOMAIN?.trim() || 'dhroon.digital',
      superAdminDomain: process.env.SUPER_ADMIN_DOMAIN?.trim() || 'superadmin.dhroon.digital',
    },
    publicBanner: {
      enabled: false,
      tone: 'INFO',
      message: '',
      updatedAt: nowIso,
    },
    paymentAccounts: [],
    coupons: [],
    taxConfig: {
      enabled: false,
      label: 'VAT',
      ratePercent: 15,
      registrationNumber: '',
    },
    knowledgeBase: [],
    securityAlerts: [],
    smsDeliveryLogs: [],
    backupConfig: {
      autoScheduleEnabled: true,
      intervalHours: 24,
    },
    sessionsByUser: {},
    revokedSessionIds: [],
    processedWebhookEventIds: [],
  };

  appendAuditLog(state, {
    actorId: 'system',
    actorName: 'Platform Bootstrap',
    actorRole: 'SYSTEM',
    action: 'PLATFORM_INITIALIZED',
    targetType: 'SYSTEM',
    targetId: 'dhroon_core',
    summary: 'Initialized clean production platform state with zero demo records.',
  });

  return state;
}
