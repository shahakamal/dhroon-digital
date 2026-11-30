import type { Request } from 'express';
import fs from 'fs';
import type {
  AppEnforcementPayload,
  AppEnforcementStatus,
  License,
  Order,
  SecurityAlert,
  SoftwareProduct,
  SoftwareSubscription,
} from '../../src/types';
import type { resolveAdminActor } from '../middleware/auth';
import {
  appendAuditLog,
  generateId,
  generateLicenseCredentials,
  getState,
  saveState,
} from '../store';
import { resolveSafeInstallerPath } from '../utils/installers';

export function buildAppEnforcementPayload(params: {
  status: AppEnforcementStatus;
  productId: string;
  productName: string;
  primaryDomain: string;
  allowedOfflineFeatures: string[];
  reason?: string;
  trialDaysRemaining?: number;
  expiresAt?: string;
  graceRemainingDays?: number;
}): AppEnforcementPayload {
  const cleanDomain = (params.primaryDomain || 'dhroon.digital').replace(/^https?:\/\//i, '').replace(/\/+$/, '');
  const checkoutUrl = `https://${cleanDomain}/?product=${encodeURIComponent(params.productId)}#catalog`;
  const isLocked =
    params.status === 'PAYMENT_REQUIRED' ||
    params.status === 'FULL_LOCK' ||
    params.status === 'GRACE_EXPIRED_REVALIDATION_REQUIRED';

  if (isLocked) {
    const defaultMessage =
      params.status === 'GRACE_EXPIRED_REVALIDATION_REQUIRED'
        ? `${params.productName} offline grace window has expired. The main workspace is closed without deleting any local data. Connect online or complete payment to unlock.`
        : `${params.productName} requires an active paid license to continue. Your workspace is closed, and all local data remains completely safe. This banner stays visible until payment is verified.`;

    return {
      status: params.status,
      lockApp: true,
      closeMainWorkspace: true,
      deleteLocalData: false,
      trialDaysRemaining: 0,
      expiresAt: params.expiresAt,
      graceRemainingDays: 0,
      allowedOfflineFeatures: [],
      popup: {
        show: true,
        blocking: true,
        dismissible: false,
        title: `${params.productName} — Payment Required`,
        message: params.reason || defaultMessage,
        ctaLabel: 'Complete Payment to Unlock',
        checkoutUrl,
      },
      persistentBanner: {
        show: true,
        sticky: true,
        closable: false,
        severity: 'CRITICAL',
        text: `${params.productName} is locked pending payment verification. Main app is closed — local data is preserved and not deleted. Complete payment to remove this banner.`,
      },
    };
  }

  if (params.status === 'OFFLINE_GRACE_ACTIVE') {
    const daysLeft = params.graceRemainingDays ?? 0;
    return {
      status: 'OFFLINE_GRACE_ACTIVE',
      lockApp: false,
      closeMainWorkspace: false,
      deleteLocalData: false,
      expiresAt: params.expiresAt,
      graceRemainingDays: daysLeft,
      allowedOfflineFeatures: params.allowedOfflineFeatures,
      popup: {
        show: false,
        blocking: false,
        dismissible: true,
        title: `${params.productName} Offline Mode`,
        message: '',
        ctaLabel: 'Validate Online',
        checkoutUrl,
      },
      persistentBanner: {
        show: true,
        sticky: true,
        closable: false,
        severity: 'WARNING',
        text: `${params.productName} is running in offline grace mode (${daysLeft} day(s) left). Reconnect online to verify your paid license.`,
      },
    };
  }

  return {
    status: params.status,
    lockApp: false,
    closeMainWorkspace: false,
    deleteLocalData: false,
    trialDaysRemaining: params.trialDaysRemaining,
    expiresAt: params.expiresAt,
    graceRemainingDays: params.graceRemainingDays,
    allowedOfflineFeatures: params.allowedOfflineFeatures,
    popup: {
      show: false,
      blocking: false,
      dismissible: true,
      title: `${params.productName} Active`,
      message: '',
      ctaLabel: 'Manage Subscription',
      checkoutUrl,
    },
    persistentBanner: {
      show: false,
      sticky: false,
      closable: true,
      severity: 'INFO',
      text: '',
    },
  };
}

export function provisionEntitlementsForOrder(order: Order, actorName: string): License[] {
  const state = getState();
  const now = new Date();
  const createdLicenses: License[] = [];

  for (const item of order.items) {
    const product = state.products.find((p) => p.id === item.productId);
    const pkg = product?.packages.find((pk) => pk.id === item.packageId);
    if (!product || !pkg) continue;

    // Prevent duplicate subscription creation for the same order item
    const existingSub = state.subscriptions.find(
      (s) =>
        s.accountId === order.accountId &&
        s.purchasedSnapshot.capturedAt === item.commercialSnapshot.capturedAt &&
        s.productId === product.id &&
        s.packageId === pkg.id &&
        s.id.includes(order.id),
    );
    if (existingSub) continue;

    const subId = `sub_${order.id}_${item.id}`;
    const isLifetime = pkg.billingType === 'LIFETIME';
    const durationDays = pkg.billingCycle === 'MONTHLY' ? 30 : 365;
    const expiresAt = isLifetime
      ? undefined
      : new Date(now.getTime() + durationDays * 86400_000).toISOString();
    const updateEntitlementUntil = isLifetime
      ? new Date(now.getTime() + (pkg.lifetimeFreeUpdateMonths ?? 12) * 30 * 86400_000).toISOString()
      : expiresAt;

    const subscription: SoftwareSubscription = {
      id: subId,
      productId: product.id,
      productName: product.name,
      packageId: pkg.id,
      packageName: pkg.name,
      accountId: order.accountId,
      organizationId: order.organizationId,
      billingType: pkg.billingType,
      status: 'ACTIVE',
      autoRenew: !isLifetime,
      startedAt: now.toISOString(),
      expiresAt,
      updateEntitlementUntil,
      purchasedSnapshot: item.commercialSnapshot,
    };
    state.subscriptions.push(subscription);

    const code = product.name.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 3) || 'VKT';
    const creds = generateLicenseCredentials(code);
    const license: License = {
      id: generateId('lic'),
      readableLicenseId: creds.readableLicenseId,
      tokenFingerprint: creds.tokenFingerprint,
      subscriptionId: subId,
      productId: product.id,
      productName: product.name,
      accountId: order.accountId,
      organizationId: order.organizationId,
      status: 'ACTIVE',
      deviceLimit: pkg.deviceLimit,
      replacementLimitPerQuarter: 3,
      replacementsUsedThisQuarter: 0,
      replacementCooldownDays: 7,
      hardwareChangeTolerance: 'MODERATE',
      devices: [],
      lastOnlineValidationAt: now.toISOString(),
      offlineGraceDays: pkg.offlineGraceDays,
    };
    state.licenses.push(license);
    createdLicenses.push(license);

    appendAuditLog(state, {
      actorId: order.accountId,
      actorName,
      actorRole: 'SYSTEM',
      action: 'LICENSE_PROVISIONED',
      targetType: 'LICENSE',
      targetId: license.id,
      summary: `Issued license ${license.readableLicenseId} for ${product.name} (${pkg.name}) from verified order ${order.orderNumber}.`,
    });
  }

  return createdLicenses;
}

export function recordFailedLoginAlert(
  state: ReturnType<typeof getState>,
  surface: SecurityAlert['surface'],
  targetIdentifier: string,
  summary: string,
): void {
  const thirtyMinsAgo = Date.now() - 30 * 60_000;
  const recentCount = state.securityAlerts.filter(
    (a) =>
      a.type === 'FAILED_LOGIN' &&
      a.targetIdentifier === targetIdentifier &&
      new Date(a.createdAt).getTime() >= thirtyMinsAgo,
  ).length;

  const severity: SecurityAlert['severity'] =
    surface === 'SUPER_ADMIN' || recentCount >= 2 ? 'CRITICAL' : surface === 'STAFF_ADMIN' ? 'HIGH' : 'MEDIUM';

  const alert: SecurityAlert = {
    id: generateId('sec'),
    type: 'FAILED_LOGIN',
    severity,
    targetIdentifier,
    surface,
    summary,
    createdAt: new Date().toISOString(),
    acknowledged: false,
  };
  state.securityAlerts.unshift(alert);
  if (state.securityAlerts.length > 100) {
    state.securityAlerts.length = 100;
  }
}

export function detectRequestSurface(req: Request, superAdminDomain: string): 'SUPER_ADMIN' | 'CUSTOMER_STORE' {
  const rawHost = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim().toLowerCase();
  const hostWithoutPort = rawHost.split(':')[0];
  if (!hostWithoutPort) return 'CUSTOMER_STORE';
  if (hostWithoutPort === superAdminDomain.toLowerCase() || hostWithoutPort.startsWith('superadmin.')) {
    return 'SUPER_ADMIN';
  }
  return 'CUSTOMER_STORE';
}

export function finalizeUploadedInstaller(
  state: ReturnType<typeof getState>,
  actor: NonNullable<ReturnType<typeof resolveAdminActor>>,
  product: SoftwareProduct,
  opts: {
    safeName: string;
    storedName: string;
    byteLength: number;
    sha256: string;
    targetVersion: string;
  },
): void {
  const prevStored = product.installerStoredName;
  const sizeMb = Math.max(0.01, Number((opts.byteLength / (1024 * 1024)).toFixed(2)));
  const nowIso = new Date().toISOString();

  product.installerFileName = opts.safeName;
  product.installerStoredName = opts.storedName;
  product.installerSizeMb = sizeMb;
  product.installerSha256 = opts.sha256;
  product.installerUploadedAt = nowIso;
  product.installerUploadedBy = actor.name;
  if (opts.targetVersion) {
    product.latestVersion = opts.targetVersion;
  }

  const matchingRelease = state.releases.find(
    (r) => r.productId === product.id && r.version === product.latestVersion && r.stage !== 'ROLLED_BACK',
  );
  if (matchingRelease) {
    matchingRelease.sha256 = opts.sha256;
    matchingRelease.installerFileName = opts.safeName;
    matchingRelease.installerStoredName = opts.storedName;
    matchingRelease.installerSizeMb = sizeMb;
  } else {
    state.releases.unshift({
      id: generateId('rel'),
      productId: product.id,
      productName: product.name,
      version: product.latestVersion,
      stage: 'GA',
      installPolicy: 'SCHEDULED',
      rolloutPercent: 100,
      sha256: opts.sha256,
      signedByCert: product.installerPublisherCert,
      installerFileName: opts.safeName,
      installerStoredName: opts.storedName,
      installerSizeMb: sizeMb,
      errorRatePercent: 0,
      crashCount: 0,
      releaseNotes: `Uploaded signed installer package ${opts.safeName} (${sizeMb} MB).`,
      createdAt: nowIso,
    });
  }

  if (prevStored && prevStored !== opts.storedName && !state.releases.some((r) => r.installerStoredName === prevStored)) {
    const oldPath = resolveSafeInstallerPath(prevStored);
    if (oldPath && fs.existsSync(oldPath)) {
      try {
        fs.unlinkSync(oldPath);
      } catch {
        // Non-fatal cleanup error
      }
    }
  }

  appendAuditLog(state, {
    actorId: actor.id,
    actorName: actor.name,
    actorRole: actor.adminRole,
    action: 'INSTALLER_UPLOADED',
    targetType: 'PRODUCT',
    targetId: product.id,
    summary: `Uploaded ${opts.safeName} (${sizeMb} MB) for ${product.name} v${product.latestVersion} (SHA-256: ${opts.sha256.slice(0, 12)}...).`,
  });
  saveState(state);
}
