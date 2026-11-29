import fs from 'fs';
import path from 'path';
import type { PublicUser, StaffAdmin } from '../../src/types';
import { createDhroonPosProductAndRelease, createInitialState } from './seed';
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
      if (!parsed.domainConfig) {
        parsed.domainConfig = {
          primaryDomain: process.env.PRIMARY_DOMAIN?.trim() || 'dhroon.digital',
          superAdminDomain: process.env.SUPER_ADMIN_DOMAIN?.trim() || 'superadmin.dhroon.digital',
        };
        migrated = true;
      }
      if (!Array.isArray(parsed.staffAdmins)) {
        parsed.staffAdmins = [];
        migrated = true;
      }
      if (!Array.isArray(parsed.coupons)) {
        parsed.coupons = [
          {
            id: 'cpn_vektor10',
            code: 'VEKTOR10',
            discountPercent: 10,
            active: true,
            maxUses: 100,
            usedCount: 0,
            createdAt: new Date(Date.now() - 10 * 86400_000).toISOString(),
          },
        ];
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
          message: 'Welcome to Vektor Systems. Offline desktop licensing stays active during all scheduled server updates.',
          updatedAt: new Date().toISOString(),
        };
        migrated = true;
      }
      if (!Array.isArray(parsed.knowledgeBase)) {
        parsed.knowledgeBase = createInitialState().knowledgeBase;
        migrated = true;
      }
      if (!Array.isArray(parsed.securityAlerts)) {
        parsed.securityAlerts = [];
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
      const dhroonpos = createDhroonPosProductAndRelease();
      if (!Array.isArray(parsed.deviceTrials)) {
        parsed.deviceTrials = [dhroonpos.sampleTrial, dhroonpos.lockedTestTrial];
        migrated = true;
      } else {
        for (const t of parsed.deviceTrials) {
          if (t.productId === 'prod_turon_pos') {
            t.productId = 'prod_dhroonpos';
            t.productName = 'DhroonPOS';
            if (t.id === 'trl_turon_demo_01') t.id = 'trl_dhroonpos_demo_01';
            if (t.machineId === 'TURON-CAFE-DEMO-01') t.machineId = 'DHROONPOS-CAFE-DEMO-01';
            migrated = true;
          }
        }
        if (!parsed.deviceTrials.some((t) => t.id === dhroonpos.lockedTestTrial.id)) {
          parsed.deviceTrials.push(dhroonpos.lockedTestTrial);
          migrated = true;
        }
      }
      if (Array.isArray(parsed.products)) {
        const legacyIdx = parsed.products.findIndex((p) => p.id === 'prod_turon_pos');
        if (legacyIdx !== -1) {
          parsed.products[legacyIdx] = dhroonpos.product;
          migrated = true;
        } else if (!parsed.products.some((p) => p.id === dhroonpos.product.id)) {
          parsed.products.push(dhroonpos.product);
          migrated = true;
        }
      }
      if (Array.isArray(parsed.releases)) {
        const legacyRelIdx = parsed.releases.findIndex((r) => r.id === 'rel_turon_100');
        if (legacyRelIdx !== -1) {
          parsed.releases[legacyRelIdx] = dhroonpos.release;
          migrated = true;
        } else if (!parsed.releases.some((r) => r.id === dhroonpos.release.id)) {
          parsed.releases.push(dhroonpos.release);
          migrated = true;
        }
      }
      if (Array.isArray(parsed.subscriptions) && !parsed.subscriptions.some((s) => s.id === dhroonpos.testSubscription.id)) {
        parsed.subscriptions.push(dhroonpos.testSubscription);
        migrated = true;
      }
      if (Array.isArray(parsed.licenses) && !parsed.licenses.some((l) => l.id === dhroonpos.testLicense.id)) {
        parsed.licenses.push(dhroonpos.testLicense);
        migrated = true;
      }
      if (Array.isArray(parsed.users)) {
        const defaultOffsets: Record<string, number> = {
          usr_elena: 28,
          usr_tariq: 21,
          usr_nadia: 14,
        };
        for (const u of parsed.users) {
          if (!u.createdAt) {
            const offset = defaultOffsets[u.id] ?? 7;
            u.createdAt = new Date(Date.now() - offset * 86400_000).toISOString();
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
