import fs from 'fs';
import path from 'path';
import type { PublicUser, StaffAdmin } from '../../src/types';
import { createInitialState } from './seed';
import type { PlatformState, StoredStaffAdmin, StoredUser } from './types';

export * from './types';
export * from './crypto';
export * from './audit';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STATE_FILE = path.resolve(DATA_DIR, 'platform-state.json');

let cachedState: PlatformState | null = null;

export function getState(): PlatformState {
  if (cachedState) return cachedState;
  try {
    if (fs.existsSync(STATE_FILE)) {
      const raw = fs.readFileSync(STATE_FILE, 'utf8');
      const parsed = JSON.parse(raw) as PlatformState;
      let migrated = false;
      const arrayKeys = [
        'users',
        'staffAdmins',
        'products',
        'orders',
        'subscriptions',
        'licenses',
        'organizations',
        'releases',
        'refundRequests',
        'supportTickets',
        'recoveryRequests',
        'auditLogs',
      ] as const;
      for (const key of arrayKeys) {
        if (!Array.isArray(parsed[key])) {
          parsed[key] = [];
          migrated = true;
        }
      }
      if (!parsed.maintenance) {
        parsed.maintenance = {
          website: false,
          customerDashboard: false,
          licenseApi: false,
          updateServer: false,
          noticeMessage: '',
        };
        migrated = true;
      }
      if (!parsed.domainConfig) {
        parsed.domainConfig = {
          primaryDomain: process.env.PRIMARY_DOMAIN?.trim() || 'dhroon.digital',
          superAdminDomain: process.env.SUPER_ADMIN_DOMAIN?.trim() || 'superadmin.dhroon.digital',
        };
        migrated = true;
      }
      if (!Array.isArray(parsed.paymentAccounts)) {
        parsed.paymentAccounts = [];
        migrated = true;
      }
      if (!Array.isArray(parsed.coupons)) {
        parsed.coupons = [];
        migrated = true;
      }
      if (!parsed.taxConfig) {
        parsed.taxConfig = {
          enabled: false,
          label: 'VAT',
          ratePercent: 15,
          registrationNumber: '',
        };
        migrated = true;
      }
      if (!parsed.publicBanner) {
        parsed.publicBanner = {
          enabled: false,
          tone: 'INFO',
          message: '',
          updatedAt: new Date().toISOString(),
        };
        migrated = true;
      }
      if (!Array.isArray(parsed.knowledgeBase)) {
        parsed.knowledgeBase = [];
        migrated = true;
      }
      if (!Array.isArray(parsed.securityAlerts)) {
        parsed.securityAlerts = [];
        migrated = true;
      }
      if (!Array.isArray(parsed.smsDeliveryLogs)) {
        parsed.smsDeliveryLogs = [];
        migrated = true;
      }
      if (!parsed.backupConfig) {
        parsed.backupConfig = {
          autoScheduleEnabled: true,
          intervalHours: 24,
        };
        migrated = true;
      }
      if (!Array.isArray(parsed.revokedSessionIds)) {
        parsed.revokedSessionIds = [];
        migrated = true;
      }
      if (!Array.isArray(parsed.processedWebhookEventIds)) {
        parsed.processedWebhookEventIds = [];
        migrated = true;
      }
      if (!Array.isArray(parsed.deviceTrials)) {
        parsed.deviceTrials = [];
        migrated = true;
      }
      if (Array.isArray(parsed.users)) {
        for (const u of parsed.users) {
          if (!u.createdAt) {
            u.createdAt = new Date().toISOString();
            migrated = true;
          }
        }
      }
      cachedState = parsed;
      if (migrated) {
        saveState(parsed);
      }
      return cachedState;
    }
  } catch {
    // Fall back to fresh initial state if unreadable
  }
  cachedState = createInitialState();
  saveState(cachedState);
  return cachedState;
}

export function saveState(state: PlatformState): void {
  cachedState = state;
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const resolved = path.resolve(STATE_FILE);
    if (!resolved.startsWith(DATA_DIR + path.sep)) {
      throw new Error('Invalid state path');
    }
    fs.writeFileSync(resolved, JSON.stringify(state, null, 2), 'utf8');
  } catch (err) {
    console.error('Failed to persist platform state:', err);
  }
}

export function sanitizeUser(user: StoredUser): PublicUser {
  const { passwordHash: _pw, mfaSecret: _mfa, ...pub } = user;
  return pub;
}

export function sanitizeStaffAdmin(admin: StoredStaffAdmin): StaffAdmin {
  const { passwordHash: _pw, ...pub } = admin;
  return pub;
}
