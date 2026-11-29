import { Router } from 'express';
import fs from 'fs';
import type { AccountRecoveryRequest, DeviceTrialRecord } from '../../src/types';
import {
  createRateLimiter,
  getBearerToken,
  hasActiveOrgAccess,
  publicActionRateLimiter,
} from '../middleware/auth';
import { buildAppEnforcementPayload, detectRequestSurface } from '../services/entitlements';
import { appendAuditLog, generateId, getState, saveState, verifyAuthToken } from '../store';
import {
  resolveSafeInstallerPath,
  sanitizePublicProduct,
  sanitizePublicRelease,
} from '../utils/installers';

export const publicRoutes = Router();

function resolvePublicOrigin(req: { protocol: string; get: (name: string) => string | undefined }, fallbackDomain: string): string {
  const rawHost = (req.get('x-forwarded-host') || req.get('host') || fallbackDomain || 'dhroon.digital')
    .split(',')[0]
    .trim()
    .replace(/[^a-zA-Z0-9.:-]/g, '');
  const proto = req.protocol === 'https' ? 'https' : 'http';
  return `${proto}://${rawHost || 'dhroon.digital'}`;
}

publicRoutes.get('/robots.txt', (req, res) => {
  const state = getState();
  const origin = resolvePublicOrigin(req, state.domainConfig.primaryDomain);
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.send(
    [
      'User-agent: *',
      'Allow: /',
      'Disallow: /api/',
      'Disallow: /superadmin',
      'Disallow: /superadmin/',
      `Sitemap: ${origin}/sitemap.xml`,
      '',
    ].join('\n'),
  );
});

publicRoutes.get('/sitemap.xml', (req, res) => {
  const state = getState();
  const origin = resolvePublicOrigin(req, state.domainConfig.primaryDomain);
  const lastMod = new Date().toISOString().slice(0, 10);
  res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.send(
    [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
      '  <url>',
      `    <loc>${origin}/</loc>`,
      `    <lastmod>${lastMod}</lastmod>`,
      '    <changefreq>weekly</changefreq>',
      '    <priority>1.0</priority>',
      '  </url>',
      '</urlset>',
      '',
    ].join('\n'),
  );
});

publicRoutes.get('/api/v1/health', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json({
    status: 'ok',
    service: 'dhroon-digital',
    uptimeSeconds: Math.floor(process.uptime()),
  });
});

publicRoutes.get('/api/v1/public/bootstrap', (req, res) => {
  const state = getState();
  const requestSurface = detectRequestSurface(req, state.domainConfig.superAdminDomain);
  const demoPersonasEnabled =
    process.env.NODE_ENV !== 'production' || process.env.ENABLE_DEMO_PERSONAS === 'true';
  res.setHeader('Cache-Control', 'no-store');
  res.json({
    products: state.products.map(sanitizePublicProduct),
    releases: state.releases
      .filter((r) => r.stage === 'GA' || r.stage === 'STAGED_ROLLOUT')
      .map(sanitizePublicRelease),
    maintenance: state.maintenance,
    domainConfig: state.domainConfig,
    publicBanner: state.publicBanner,
    taxConfig: state.taxConfig,
    knowledgeBase: state.knowledgeBase.filter((k) => k.published),
    requestSurface,
    demoPersonasEnabled,
  });
});

publicRoutes.get('/api/v1/public/products/:productId/download', (req, res) => {
  const state = getState();
  if (state.maintenance.website || state.maintenance.updateServer) {
    res.status(503).json({
      error: state.maintenance.noticeMessage || 'Downloads temporarily paused for maintenance.',
    });
    return;
  }
  const product = state.products.find((p) => p.id === req.params.productId);
  if (!product || !product.installerStoredName || !product.installerFileName) {
    res.status(404).json({ error: 'No installer file has been uploaded for this software yet.' });
    return;
  }
  const safePath = resolveSafeInstallerPath(product.installerStoredName);
  if (!safePath || !fs.existsSync(safePath)) {
    res.status(404).json({ error: 'Installer binary is not available on disk.' });
    return;
  }
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Security-Policy', 'sandbox');
  res.download(safePath, product.installerFileName);
});

publicRoutes.post('/api/v1/coupons/validate', publicActionRateLimiter, (req, res) => {
  const state = getState();
  const { code } = req.body as { code?: unknown };
  const normalized = typeof code === 'string' ? code.trim().toUpperCase() : '';
  if (!normalized) {
    res.status(400).json({ error: 'Enter a promo code to apply.' });
    return;
  }
  const coupon = state.coupons.find((c) => c.code === normalized);
  if (!coupon || !coupon.active) {
    res.status(404).json({ error: 'Promo code not found or currently inactive.' });
    return;
  }
  if (coupon.maxUses !== undefined && coupon.usedCount >= coupon.maxUses) {
    res.status(400).json({ error: 'This promo code has reached its maximum usage limit.' });
    return;
  }
  res.json({
    valid: true,
    code: coupon.code,
    discountPercent: coupon.discountPercent,
  });
});

publicRoutes.post('/api/v1/public/account-recovery', publicActionRateLimiter, (req, res) => {
  const state = getState();
  const { applicantName, emailOrMobile, handwrittenApplicationSummary, identityDocRef } = req.body as {
    applicantName?: unknown;
    emailOrMobile?: unknown;
    handwrittenApplicationSummary?: unknown;
    identityDocRef?: unknown;
  };
  if (
    typeof applicantName !== 'string' ||
    typeof emailOrMobile !== 'string' ||
    typeof handwrittenApplicationSummary !== 'string' ||
    typeof identityDocRef !== 'string' ||
    !applicantName.trim() ||
    !emailOrMobile.trim() ||
    !handwrittenApplicationSummary.trim() ||
    !identityDocRef.trim()
  ) {
    res.status(400).json({
      error: 'All recovery fields including handwritten application summary and ID document reference are required.',
    });
    return;
  }
  const rec: AccountRecoveryRequest = {
    id: generateId('rec'),
    applicantName: applicantName.trim(),
    emailOrMobile: emailOrMobile.trim(),
    handwrittenApplicationSummary: handwrittenApplicationSummary.trim(),
    identityDocRef: identityDocRef.trim(),
    status: 'PENDING_REVIEW',
    createdAt: new Date().toISOString(),
  };
  state.recoveryRequests.unshift(rec);
  appendAuditLog(state, {
    actorId: 'public',
    actorName: applicantName.trim(),
    actorRole: 'APPLICANT',
    action: 'ACCOUNT_RECOVERY_SUBMITTED',
    targetType: 'RECOVERY',
    targetId: rec.id,
    summary: `Submitted handwritten account recovery application for ${rec.emailOrMobile}.`,
  });
  saveState(state);
  res.status(201).json({ recoveryRequest: rec });
});

const webVitalsRateLimiter = createRateLimiter('web-vitals', 12, 60_000);

function parseBoundedMetric(value: unknown, min: number, max: number, decimals: number): number | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) {
    return undefined;
  }
  const factor = Math.pow(10, decimals);
  return Math.round(value * factor) / factor;
}

publicRoutes.post('/api/v1/public/web-vitals', webVitalsRateLimiter, (req, res) => {
  const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
  const surface =
    body.surface === 'CUSTOMER_PORTAL' || body.surface === 'SUPER_ADMIN' ? body.surface : 'PUBLIC_STORE';

  const rawPath = typeof body.path === 'string' ? body.path.trim() : '/';
  const safePath = /^\/[a-zA-Z0-9/_-]{0,80}$/.test(rawPath) ? rawPath : '/';

  const lcpMs = parseBoundedMetric(body.lcpMs, 0, 60_000, 1);
  const cls = parseBoundedMetric(body.cls, 0, 10, 4);
  const fidMs = parseBoundedMetric(body.fidMs, 0, 10_000, 1);
  const ttfbMs = parseBoundedMetric(body.ttfbMs, 0, 30_000, 1);

  if (lcpMs === undefined && cls === undefined && fidMs === undefined) {
    res.status(400).json({ error: 'At least one Core Web Vital metric (lcpMs, cls, or fidMs) is required.' });
    return;
  }

  const lcpRating =
    lcpMs === undefined ? null : lcpMs <= 2500 ? 'GOOD' : lcpMs <= 4000 ? 'NEEDS_IMPROVEMENT' : 'POOR';
  const clsRating =
    cls === undefined ? null : cls <= 0.1 ? 'GOOD' : cls <= 0.25 ? 'NEEDS_IMPROVEMENT' : 'POOR';
  const fidRating =
    fidMs === undefined ? null : fidMs <= 100 ? 'GOOD' : fidMs <= 300 ? 'NEEDS_IMPROVEMENT' : 'POOR';

  const ratings = [lcpRating, clsRating, fidRating].filter((r): r is 'GOOD' | 'NEEDS_IMPROVEMENT' | 'POOR' => r !== null);
  const overallRating = ratings.includes('POOR')
    ? 'POOR'
    : ratings.includes('NEEDS_IMPROVEMENT')
    ? 'NEEDS_IMPROVEMENT'
    : 'GOOD';

  const budgetPass95 =
    (lcpMs === undefined || lcpMs <= 2500) &&
    (cls === undefined || cls <= 0.1) &&
    (fidMs === undefined || fidMs <= 100);

  const metricParts = [
    lcpMs !== undefined ? `LCP: ${lcpMs}ms (${lcpRating})` : null,
    cls !== undefined ? `CLS: ${cls} (${clsRating})` : null,
    fidMs !== undefined ? `FID: ${fidMs}ms (${fidRating})` : null,
    ttfbMs !== undefined ? `TTFB: ${ttfbMs}ms` : null,
  ].filter(Boolean);

  const state = getState();
  const entry = appendAuditLog(state, {
    actorId: 'telemetry_vitals',
    actorName: 'Web Vitals Monitor',
    actorRole: 'SYSTEM',
    action: budgetPass95 ? 'WEB_VITALS_RECORDED' : 'WEB_VITALS_BUDGET_ALERT',
    targetType: 'PERFORMANCE',
    targetId: safePath,
    summary: `[${budgetPass95 ? 'PASS 95+' : 'REVIEW'}] ${safePath} (${surface}) — ${metricParts.join(', ')}`,
    afterSnapshot: JSON.stringify({
      surface,
      path: safePath,
      lcpMs: lcpMs ?? null,
      cls: cls ?? null,
      fidMs: fidMs ?? null,
      ttfbMs: ttfbMs ?? null,
      overallRating,
      budgetPass95,
    }),
  });
  saveState(state);

  res.status(202).json({
    recorded: true,
    auditSeq: entry.seq,
    overallRating,
    budgetPass95,
  });
});

const appClientCheckRateLimiter = createRateLimiter('app-client-check', 60, 60_000);

publicRoutes.post('/api/v1/app-client/check', appClientCheckRateLimiter, (req, res) => {
  const state = getState();
  if (state.maintenance.licenseApi) {
    res.status(503).json({
      error: state.maintenance.noticeMessage || 'License verification service is temporarily paused for maintenance.',
    });
    return;
  }

  const body = (req.body && typeof req.body === 'object' ? req.body : {}) as {
    productId?: unknown;
    machineId?: unknown;
    deviceName?: unknown;
    appVersion?: unknown;
    licenseKey?: unknown;
  };

  const productId = typeof body.productId === 'string' ? body.productId.trim() : '';
  const product = state.products.find((p) => p.id === productId);
  if (!product) {
    res.status(404).json({ error: 'Software product not found.' });
    return;
  }

  const machineId = typeof body.machineId === 'string' ? body.machineId.trim() : '';
  if (!/^[a-zA-Z0-9._:-]{6,128}$/.test(machineId)) {
    res.status(400).json({ error: 'Valid machineId (6-128 alphanumeric or hyphen characters) is required.' });
    return;
  }

  const deviceName =
    typeof body.deviceName === 'string' && body.deviceName.trim()
      ? body.deviceName.trim().slice(0, 64)
      : machineId.slice(0, 64);
  const appVersion =
    typeof body.appVersion === 'string' && body.appVersion.trim()
      ? body.appVersion.trim().slice(0, 32)
      : product.latestVersion;
  const licenseKeyInput = typeof body.licenseKey === 'string' ? body.licenseKey.trim().toUpperCase() : '';
  const nowIso = new Date().toISOString();

  // Optional authenticated customer context (never required for free trial check)
  let authedUserId: string | null = null;
  let authedOrgId: string | undefined;
  const bearer = getBearerToken(req);
  if (bearer) {
    const tokenPayload = verifyAuthToken(bearer);
    if (tokenPayload && !state.revokedSessionIds.includes(tokenPayload.sessionId)) {
      const user = state.users.find((u) => u.id === tokenPayload.userId);
      if (user) {
        authedUserId = user.id;
        if (user.organizationId) {
          const org = state.organizations.find((o) => o.id === user.organizationId);
          if (org && hasActiveOrgAccess(org, user)) {
            authedOrgId = org.id;
          }
        }
      }
    }
  }

  // Match license via explicit licenseKey or authenticated account ownership
  let matchedLicense = licenseKeyInput
    ? state.licenses.find(
        (l) => l.productId === product.id && l.readableLicenseId.toUpperCase() === licenseKeyInput,
      )
    : undefined;

  if (!matchedLicense && authedUserId && !licenseKeyInput) {
    const ownedLicenses = state.licenses.filter(
      (l) =>
        l.productId === product.id &&
        (authedOrgId ? l.organizationId === authedOrgId : !l.organizationId && l.accountId === authedUserId),
    );
    matchedLicense = ownedLicenses.find((l) => l.status === 'ACTIVE') ?? ownedLicenses[0];
  }

  let trial = state.deviceTrials.find((t) => t.productId === product.id && t.machineId === machineId);

  if (licenseKeyInput && !matchedLicense) {
    if (trial) {
      trial.lastSeenAt = nowIso;
      trial.deviceName = deviceName;
      trial.appVersion = appVersion;
      saveState(state);
    }
    res.json({
      productId: product.id,
      productName: product.name,
      machineId,
      ...buildAppEnforcementPayload({
        status: 'PAYMENT_REQUIRED',
        productId: product.id,
        productName: product.name,
        primaryDomain: state.domainConfig.primaryDomain,
        allowedOfflineFeatures: [],
        reason: `License key "${licenseKeyInput}" was not recognized for ${product.name}. Complete payment or enter a valid License ID to unlock.`,
      }),
    });
    return;
  }

  if (matchedLicense) {
    const sub = state.subscriptions.find((s) => s.id === matchedLicense.subscriptionId);
    const pkg = product.packages.find((pk) => pk.id === sub?.packageId);
    const subExpired = Boolean(sub?.expiresAt && Date.parse(sub.expiresAt) < Date.now());
    const licenseBlocked =
      matchedLicense.status !== 'ACTIVE' ||
      (sub && sub.status !== 'ACTIVE' && sub.status !== 'TRIAL') ||
      subExpired;

    if (licenseBlocked) {
      if (trial) {
        trial.lastSeenAt = nowIso;
        trial.deviceName = deviceName;
        trial.appVersion = appVersion;
        saveState(state);
      }
      res.json({
        productId: product.id,
        productName: product.name,
        machineId,
        ...buildAppEnforcementPayload({
          status: 'FULL_LOCK',
          productId: product.id,
          productName: product.name,
          primaryDomain: state.domainConfig.primaryDomain,
          allowedOfflineFeatures: [],
          reason: subExpired
            ? `${product.name} subscription expired. Renew payment to unlock the workspace. Your local data remains intact.`
            : `${product.name} license (${matchedLicense.readableLicenseId}) is ${matchedLicense.status}. Payment or reactivation is required to unlock.`,
        }),
      });
      return;
    }

    matchedLicense.lastOnlineValidationAt = nowIso;
    if (trial) {
      trial.status = 'PAID_CONVERTED';
      trial.forceLockedByAdmin = false;
      trial.lockReason = undefined;
      trial.linkedLicenseId = matchedLicense.id;
      trial.lastSeenAt = nowIso;
      trial.deviceName = deviceName;
      trial.appVersion = appVersion;
    }
    saveState(state);

    res.json({
      productId: product.id,
      productName: product.name,
      machineId,
      nextRequiredValidationDays: pkg?.validationIntervalDays ?? 14,
      graceLimitDays: matchedLicense.offlineGraceDays,
      ...buildAppEnforcementPayload({
        status: 'ONLINE_VALIDATED',
        productId: product.id,
        productName: product.name,
        primaryDomain: state.domainConfig.primaryDomain,
        allowedOfflineFeatures: pkg?.offlineAllowedFeatures ?? ['Full Licensed Features'],
        expiresAt: sub?.expiresAt,
        graceRemainingDays: matchedLicense.offlineGraceDays,
      }),
    });
    return;
  }

  // Unpaid download / trial lifecycle tracking per machineId
  if (!trial) {
    const trialDays = product.trialEnabled ? Math.max(0, product.trialDays) : 0;
    const expiresAt = new Date(Date.now() + trialDays * 86400_000).toISOString();
    trial = {
      id: generateId('trl'),
      productId: product.id,
      productName: product.name,
      machineId,
      deviceName,
      appVersion,
      startedAt: nowIso,
      expiresAt,
      lastSeenAt: nowIso,
      status: trialDays > 0 ? 'TRIAL_ACTIVE' : 'TRIAL_EXPIRED',
      forceLockedByAdmin: false,
    };
    state.deviceTrials.unshift(trial);
  } else {
    trial.lastSeenAt = nowIso;
    trial.deviceName = deviceName;
    trial.appVersion = appVersion;
  }

  const trialExpired = !product.trialEnabled || Date.now() > Date.parse(trial.expiresAt);
  if (trial.forceLockedByAdmin || trialExpired) {
    trial.status = trial.forceLockedByAdmin ? 'LOCKED_BY_ADMIN' : 'TRIAL_EXPIRED';
    saveState(state);

    res.json({
      productId: product.id,
      productName: product.name,
      machineId,
      trialId: trial.id,
      ...buildAppEnforcementPayload({
        status: 'PAYMENT_REQUIRED',
        productId: product.id,
        productName: product.name,
        primaryDomain: state.domainConfig.primaryDomain,
        allowedOfflineFeatures: [],
        expiresAt: trial.expiresAt,
        reason: trial.forceLockedByAdmin
          ? trial.lockReason ||
            `${product.name} has been locked by the backend administrator pending payment verification. Local cafe/restaurant data is preserved.`
          : `${product.name} free trial has ended. Complete payment to reopen the main workspace. None of your local data will be deleted.`,
      }),
    });
    return;
  }

  trial.status = 'TRIAL_ACTIVE';
  const trialDaysRemaining = Math.max(1, Math.ceil((Date.parse(trial.expiresAt) - Date.now()) / 86400_000));
  saveState(state);

  res.json({
    productId: product.id,
    productName: product.name,
    machineId,
    trialId: trial.id,
    ...buildAppEnforcementPayload({
      status: 'TRIAL_ACTIVE',
      productId: product.id,
      productName: product.name,
      primaryDomain: state.domainConfig.primaryDomain,
      allowedOfflineFeatures: product.packages[0]?.offlineAllowedFeatures ?? ['Full Trial Mode'],
      trialDaysRemaining,
      expiresAt: trial.expiresAt,
    }),
  });
});

