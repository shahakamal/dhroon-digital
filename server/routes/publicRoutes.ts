import crypto from 'crypto';
import express, { Router } from 'express';
import fs from 'fs';
import type { AccountRecoveryRequest, DeviceTrialRecord, RecoveryAttachment } from '../../src/types';
import {
  createRateLimiter,
  getBearerToken,
  hasActiveOrgAccess,
  publicActionRateLimiter,
} from '../middleware/auth';
import { buildAppEnforcementPayload, detectRequestSurface } from '../services/entitlements';
import { normalizeMobileNumber, verifyMobileVerificationProof } from '../services/mobileOtp';
import { getPayledgerPublicStatus } from '../services/payledger';
import {
  appendAuditLog,
  generateId,
  getState,
  saveState,
  signAppEntitlementToken,
  verifyAuthToken,
} from '../store';
import {
  resolveSafeInstallerPath,
  sanitizePublicProduct,
  sanitizePublicRelease,
} from '../utils/installers';
import { getMimeForMediaFile, resolveSafeMediaPath } from '../utils/media';
import {
  detectRecoveryFileType,
  MAX_RECOVERY_FILES_PER_REQUEST,
  MAX_RECOVERY_FILE_BYTES,
  RECOVERY_ATTACHMENTS_DIR,
  resolveSafeRecoveryAttachmentPath,
  sanitizeAttachmentDisplayName,
  signRecoveryAttachmentProof,
  verifyRecoveryAttachmentProof,
} from '../utils/recoveryAttachments';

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
  const nowMs = Date.now();
  const startMs = state.publicBanner.startsAt ? Date.parse(state.publicBanner.startsAt) : NaN;
  const endMs = state.publicBanner.endsAt ? Date.parse(state.publicBanner.endsAt) : NaN;
  const withinSchedule =
    (Number.isNaN(startMs) || nowMs >= startMs) && (Number.isNaN(endMs) || nowMs <= endMs);
  const effectiveBanner = {
    ...state.publicBanner,
    enabled: Boolean(state.publicBanner.enabled && state.publicBanner.message && withinSchedule),
  };

  res.setHeader('Cache-Control', 'no-store');
  res.json({
    products: state.products.map(sanitizePublicProduct),
    releases: state.releases
      .filter((r) => r.stage === 'GA' || r.stage === 'STAGED_ROLLOUT')
      .map(sanitizePublicRelease),
    maintenance: state.maintenance,
    domainConfig: state.domainConfig,
    publicBanner: effectiveBanner,
    paymentAccounts: state.paymentAccounts.filter((a) => a.active),
    payledger: getPayledgerPublicStatus(),
    taxConfig: state.taxConfig,
    knowledgeBase: state.knowledgeBase.filter((k) => k.published),
    requestSurface,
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

publicRoutes.get('/api/v1/public/media/:fileName', (req, res) => {
  const rawName = String(req.params.fileName || '').trim();
  const safePath = resolveSafeMediaPath(rawName);
  if (!safePath || !fs.existsSync(safePath)) {
    res.status(404).json({ error: 'Media file not found.' });
    return;
  }
  const mime = getMimeForMediaFile(rawName);
  res.setHeader('Content-Type', mime);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'public, max-age=86400');
  res.sendFile(safePath);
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

publicRoutes.post(
  '/api/v1/public/account-recovery/attachments',
  publicActionRateLimiter,
  express.raw({ type: '*/*', limit: '11mb' }),
  (req, res) => {
    const rawMobile = typeof req.headers['x-mobile'] === 'string' ? req.headers['x-mobile'] : '';
    const verificationToken =
      typeof req.headers['x-mobile-verification-token'] === 'string'
        ? req.headers['x-mobile-verification-token']
        : '';
    const normalizedMobile = normalizeMobileNumber(rawMobile);
    if (
      !normalizedMobile ||
      !verifyMobileVerificationProof(verificationToken, normalizedMobile, 'ACCOUNT_RECOVERY')
    ) {
      res.status(401).json({
        error: 'Verify your mobile number via OTP before uploading recovery documents.',
      });
      return;
    }

    if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
      res.status(400).json({ error: 'Uploaded file is empty.' });
      return;
    }
    if (req.body.length > MAX_RECOVERY_FILE_BYTES) {
      res.status(400).json({ error: 'Each file must be 10 MB or smaller.' });
      return;
    }

    const detected = detectRecoveryFileType(req.body);
    if (!detected) {
      res.status(400).json({
        error: 'Unsupported file format. Only PNG, JPG, and PDF files are allowed.',
      });
      return;
    }

    const rawHeaderName =
      typeof req.headers['x-file-name'] === 'string' ? req.headers['x-file-name'] : undefined;
    const fileName = sanitizeAttachmentDisplayName(rawHeaderName, detected.ext);

    if (!fs.existsSync(RECOVERY_ATTACHMENTS_DIR)) {
      fs.mkdirSync(RECOVERY_ATTACHMENTS_DIR, { recursive: true });
    }
    const id = generateId('att');
    const storedName = `${id}-${Date.now()}-${crypto.randomBytes(5).toString('hex')}${detected.ext}`;
    const safePath = resolveSafeRecoveryAttachmentPath(storedName);
    if (!safePath) {
      res.status(400).json({ error: 'Invalid storage path.' });
      return;
    }

    fs.writeFileSync(safePath, req.body);

    const attachment: RecoveryAttachment = {
      id,
      fileName,
      storedName,
      mimeType: detected.mime,
      sizeBytes: req.body.length,
      uploadedAt: new Date().toISOString(),
    };
    const attachmentToken = signRecoveryAttachmentProof(normalizedMobile, attachment);
    res.status(201).json({ attachmentToken, attachment });
  },
);

publicRoutes.post('/api/v1/public/account-recovery', publicActionRateLimiter, (req, res) => {
  const state = getState();
  const {
    applicantName,
    emailOrMobile,
    mobile,
    mobileVerificationToken,
    handwrittenApplicationSummary,
    identityDocRef,
    attachmentTokens,
  } = req.body as {
    applicantName?: unknown;
    emailOrMobile?: unknown;
    mobile?: unknown;
    mobileVerificationToken?: unknown;
    handwrittenApplicationSummary?: unknown;
    identityDocRef?: unknown;
    attachmentTokens?: unknown;
  };
  const rawContact = typeof mobile === 'string' && mobile.trim() ? mobile : emailOrMobile;
  if (
    typeof applicantName !== 'string' ||
    typeof rawContact !== 'string' ||
    typeof handwrittenApplicationSummary !== 'string' ||
    typeof identityDocRef !== 'string' ||
    !applicantName.trim() ||
    !rawContact.trim() ||
    !handwrittenApplicationSummary.trim() ||
    !identityDocRef.trim()
  ) {
    res.status(400).json({
      error: 'All recovery fields including mobile number, handwritten application summary, and ID document reference are required.',
    });
    return;
  }
  const cleanMobile = rawContact.trim();
  if (cleanMobile.includes('@')) {
    res.status(400).json({
      error: 'Please enter a valid mobile number (email addresses are not accepted here).',
    });
    return;
  }
  const normalizedMobile = normalizeMobileNumber(cleanMobile);
  if (!normalizedMobile) {
    res.status(400).json({
      error: 'Enter a valid mobile number with country code (e.g. +8801711004821).',
    });
    return;
  }
  if (!verifyMobileVerificationProof(mobileVerificationToken, normalizedMobile, 'ACCOUNT_RECOVERY')) {
    res.status(400).json({
      error: 'Please verify your mobile number with the 6-digit OTP before submitting.',
    });
    return;
  }

  const verifiedAttachments: RecoveryAttachment[] = [];
  if (attachmentTokens !== undefined) {
    if (!Array.isArray(attachmentTokens)) {
      res.status(400).json({ error: 'Invalid attachment reference list.' });
      return;
    }
    if (attachmentTokens.length > MAX_RECOVERY_FILES_PER_REQUEST) {
      res.status(400).json({
        error: `You can attach up to ${MAX_RECOVERY_FILES_PER_REQUEST} files per recovery application.`,
      });
      return;
    }
    const seenIds = new Set<string>();
    for (const token of attachmentTokens) {
      const att = verifyRecoveryAttachmentProof(token, normalizedMobile);
      if (!att) {
        res.status(400).json({
          error: 'One or more uploaded attachments are invalid or expired. Please re-attach your files and submit again.',
        });
        return;
      }
      const safePath = resolveSafeRecoveryAttachmentPath(att.storedName);
      if (!safePath || !fs.existsSync(safePath)) {
        res.status(400).json({
          error: 'An uploaded attachment could not be found on the server. Please re-upload it.',
        });
        return;
      }
      if (!seenIds.has(att.id)) {
        seenIds.add(att.id);
        verifiedAttachments.push(att);
      }
    }
  }

  const rec: AccountRecoveryRequest = {
    id: generateId('rec'),
    applicantName: applicantName.trim(),
    emailOrMobile: normalizedMobile,
    handwrittenApplicationSummary: handwrittenApplicationSummary.trim(),
    identityDocRef: identityDocRef.trim(),
    ...(verifiedAttachments.length > 0 ? { attachments: verifiedAttachments } : {}),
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
    summary: `Submitted handwritten account recovery application for ${rec.emailOrMobile}${
      verifiedAttachments.length > 0 ? ` (${verifiedAttachments.length} attachment${verifiedAttachments.length > 1 ? 's' : ''})` : ''
    }.`,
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
    product?: unknown;
    machineId?: unknown;
    deviceName?: unknown;
    appVersion?: unknown;
    osVersion?: unknown;
    licenseKey?: unknown;
  };

  const rawProductRef =
    typeof body.productId === 'string' && body.productId.trim()
      ? body.productId.trim()
      : typeof body.product === 'string' && body.product.trim()
      ? body.product.trim()
      : '';
  const normalizedProductRef = rawProductRef.toLowerCase();
  const product =
    state.products.find((p) => p.id.toLowerCase() === normalizedProductRef) ??
    state.products.find((p) => p.slug.toLowerCase() === normalizedProductRef) ??
    state.products.find((p) => p.name.toLowerCase() === normalizedProductRef);
  if (!product) {
    res.status(404).json({ error: 'Software product not found.' });
    return;
  }

  const rawMachineSource =
    typeof body.machineId === 'string' && body.machineId.trim()
      ? body.machineId.trim()
      : typeof body.deviceName === 'string' && body.deviceName.trim()
      ? body.deviceName.trim()
      : '';
  const machineId = rawMachineSource
    .replace(/\s+/g, '-')
    .replace(/[^a-zA-Z0-9._:-]/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 128);
  if (machineId.length < 3) {
    res.status(400).json({ error: 'Valid machineId or deviceName (at least 3 characters) is required.' });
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
  const osVersion =
    typeof body.osVersion === 'string' && body.osVersion.trim()
      ? body.osVersion.trim().slice(0, 64)
      : 'Desktop Client';
  const licenseKeyInput = typeof body.licenseKey === 'string' ? body.licenseKey.trim().toUpperCase() : '';
  const nowIso = new Date().toISOString();

  // Authenticated customer account (REQUIRED to start or use free trial)
  let authedUser: ReturnType<typeof getState>['users'][number] | null = null;
  let authedUserId: string | null = null;
  let authedOrgId: string | undefined;
  let sessionExpired = false;
  const buildSignedMeta = (extra: Record<string, unknown>, accountIdOverride?: string | null) => ({
    serverTime: nowIso,
    entitlementToken: signAppEntitlementToken({
      productId: product.id,
      machineId,
      accountId: accountIdOverride !== undefined ? accountIdOverride : authedUserId,
      issuedAt: nowIso,
      ...extra,
    }),
  });
  const bearer = getBearerToken(req);
  if (bearer) {
    const tokenPayload = verifyAuthToken(bearer);
    if (tokenPayload && !state.revokedSessionIds.includes(tokenPayload.sessionId)) {
      const user = state.users.find((u) => u.id === tokenPayload.userId);
      if (user) {
        if (user.status === 'SUSPENDED') {
          const payload = buildAppEnforcementPayload({
            status: 'FULL_LOCK',
            productId: product.id,
            productName: product.name,
            primaryDomain: state.domainConfig.primaryDomain,
            allowedOfflineFeatures: [],
            reason: user.suspendedReason
              ? `Account suspended: ${user.suspendedReason}`
              : 'This account has been suspended by an administrator. Contact support to restore access.',
          });
          res.json({
            unlocked: false,
            accountRequired: false,
            accountSuspended: true,
            licenseKey: null,
            licenseId: null,
            productId: product.id,
            productName: product.name,
            machineId,
            ...buildSignedMeta({ status: payload.status, unlocked: false }, user.id),
            ...payload,
          });
          return;
        }
        authedUser = user;
        authedUserId = user.id;
        if (user.organizationId) {
          const org = state.organizations.find((o) => o.id === user.organizationId);
          if (org && hasActiveOrgAccess(org, user)) {
            authedOrgId = org.id;
          }
        }
      } else {
        sessionExpired = true;
      }
    } else {
      sessionExpired = true;
    }
  }

  // Match paid license strictly by cryptographic readableLicenseId (VK-...) or authenticated ownership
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

  let machineTrial = state.deviceTrials.find(
    (t) =>
      t.productId === product.id &&
      (t.machineId === machineId || (t.seenMachineIds?.includes(machineId) ?? false)),
  );

  if (licenseKeyInput && !matchedLicense) {
    if (machineTrial) {
      machineTrial.lastSeenAt = nowIso;
      machineTrial.deviceName = deviceName;
      machineTrial.appVersion = appVersion;
      saveState(state);
    }
    const payload = buildAppEnforcementPayload({
      status: 'PAYMENT_REQUIRED',
      productId: product.id,
      productName: product.name,
      primaryDomain: state.domainConfig.primaryDomain,
      allowedOfflineFeatures: [],
      reason: `License key "${licenseKeyInput}" was not recognized for ${product.name}. Sign in with your dhroon.digital account or enter a valid License ID to unlock.`,
    });
    res.json({
      unlocked: false,
      accountRequired: !authedUser,
      licenseKey: null,
      licenseId: null,
      productId: product.id,
      productName: product.name,
      machineId,
      ...buildSignedMeta({ status: payload.status, unlocked: false }),
      ...payload,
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
      if (machineTrial) {
        machineTrial.lastSeenAt = nowIso;
        machineTrial.deviceName = deviceName;
        machineTrial.appVersion = appVersion;
        saveState(state);
      }
      const payload = buildAppEnforcementPayload({
        status: 'FULL_LOCK',
        productId: product.id,
        productName: product.name,
        primaryDomain: state.domainConfig.primaryDomain,
        allowedOfflineFeatures: [],
        reason: subExpired
          ? `${product.name} subscription expired. Renew payment to unlock the workspace. Your local data remains intact.`
          : `${product.name} license (${matchedLicense.readableLicenseId}) is ${matchedLicense.status}. Payment or reactivation is required to unlock.`,
      });
      res.json({
        unlocked: false,
        accountRequired: false,
        licenseKey: matchedLicense.readableLicenseId,
        licenseId: matchedLicense.id,
        productId: product.id,
        productName: product.name,
        machineId,
        ...buildSignedMeta({ status: payload.status, unlocked: false, licenseId: matchedLicense.id }),
        ...payload,
      });
      return;
    }

    // Auto-bind this computer seat strictly within deviceLimit
    const shortMachineKey = machineId.slice(0, 32);
    const activeDevices = matchedLicense.devices.filter((d) => d.status === 'ACTIVE');
    const existingDevice = activeDevices.find(
      (d) => d.deviceId.toLowerCase() === shortMachineKey.toLowerCase(),
    );

    if (existingDevice) {
      existingDevice.lastValidatedAt = nowIso;
    } else {
      if (activeDevices.length >= matchedLicense.deviceLimit) {
        const payload = buildAppEnforcementPayload({
          status: 'FULL_LOCK',
          productId: product.id,
          productName: product.name,
          primaryDomain: state.domainConfig.primaryDomain,
          allowedOfflineFeatures: [],
          reason: `Device limit reached (${activeDevices.length}/${matchedLicense.deviceLimit}) for ${matchedLicense.readableLicenseId}. Deactivate an old PC in Customer Portal or upgrade your plan.`,
        });
        res.json({
          unlocked: false,
          accountRequired: false,
          licenseKey: matchedLicense.readableLicenseId,
          licenseId: matchedLicense.id,
          activeDevices: activeDevices.length,
          deviceLimit: matchedLicense.deviceLimit,
          productId: product.id,
          productName: product.name,
          machineId,
          ...buildSignedMeta({ status: payload.status, unlocked: false, licenseId: matchedLicense.id }),
          ...payload,
        });
        return;
      }

      matchedLicense.devices.push({
        id: generateId('dev'),
        deviceId: shortMachineKey,
        deviceName: deviceName.toUpperCase(),
        osVersion,
        hardwareFingerprint: `HWFP-${crypto.randomBytes(2).toString('hex').toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`,
        status: 'ACTIVE',
        activatedAt: nowIso,
        lastValidatedAt: nowIso,
      });
    }

    matchedLicense.lastOnlineValidationAt = nowIso;
    if (machineTrial) {
      machineTrial.status = 'PAID_CONVERTED';
      machineTrial.forceLockedByAdmin = false;
      machineTrial.lockReason = undefined;
      machineTrial.linkedLicenseId = matchedLicense.id;
      machineTrial.lastSeenAt = nowIso;
      machineTrial.deviceName = deviceName;
      machineTrial.appVersion = appVersion;
    }
    saveState(state);

    const updatedActiveCount = matchedLicense.devices.filter((d) => d.status === 'ACTIVE').length;
    const payload = buildAppEnforcementPayload({
      status: 'ONLINE_VALIDATED',
      productId: product.id,
      productName: product.name,
      primaryDomain: state.domainConfig.primaryDomain,
      allowedOfflineFeatures: pkg?.offlineAllowedFeatures ?? ['Full Licensed Features'],
      expiresAt: sub?.expiresAt,
      graceRemainingDays: matchedLicense.offlineGraceDays,
    });
    res.json({
      unlocked: true,
      accountRequired: false,
      licenseKey: matchedLicense.readableLicenseId,
      licenseId: matchedLicense.id,
      activeDevices: updatedActiveCount,
      deviceLimit: matchedLicense.deviceLimit,
      productId: product.id,
      productName: product.name,
      machineId,
      nextRequiredValidationDays: pkg?.validationIntervalDays ?? 14,
      graceLimitDays: matchedLicense.offlineGraceDays,
      ...buildSignedMeta({
        status: payload.status,
        unlocked: true,
        licenseId: matchedLicense.id,
        expiresAt: sub?.expiresAt ?? null,
      }),
      ...payload,
    });
    return;
  }

  // NO ACCOUNT = NO ACCESS (Hard Lock: user MUST create/sign into a dhroon.digital account to get 14-day trial)
  if (!authedUser) {
    const cleanDomain = (state.domainConfig.primaryDomain || 'dhroon.digital').replace(/^https?:\/\//i, '').replace(/\/+$/, '');
    const payload = buildAppEnforcementPayload({
      status: 'PAYMENT_REQUIRED',
      productId: product.id,
      productName: product.name,
      primaryDomain: state.domainConfig.primaryDomain,
      allowedOfflineFeatures: [],
      reason: `A verified ${cleanDomain} account is required before opening ${product.name}. Create a free account or sign in to start your 1-time 14-day trial.`,
    });
    payload.accountRequired = true;
    payload.popup.title = 'Dhroon Digital Account Required';
    payload.popup.ctaLabel = 'Create Account / Sign In';
    payload.persistentBanner.text = `${product.name} is locked until you sign in with a ${cleanDomain} account. Create an account to start your 14-day trial, or complete payment to unlock.`;

    res.json({
      unlocked: false,
      accountRequired: true,
      sessionExpired,
      licenseKey: null,
      licenseId: null,
      productId: product.id,
      productName: product.name,
      machineId,
      ...buildSignedMeta({ status: payload.status, unlocked: false, accountRequired: true }),
      ...payload,
    });
    return;
  }

  // ANTI-BYPASS RULE 1: One 14-day free trial per physical machineId (prevents creating multiple fake accounts on same PC)
  if (machineTrial && machineTrial.accountId && machineTrial.accountId !== authedUser.id) {
    machineTrial.lastSeenAt = nowIso;
    saveState(state);
    const payload = buildAppEnforcementPayload({
      status: 'PAYMENT_REQUIRED',
      productId: product.id,
      productName: product.name,
      primaryDomain: state.domainConfig.primaryDomain,
      allowedOfflineFeatures: [],
      expiresAt: machineTrial.expiresAt,
      reason: `This computer has already used its 1-time 14-day free trial under another account. Complete payment on dhroon.digital to unlock ${product.name}.`,
    });
    res.json({
      unlocked: false,
      accountRequired: false,
      licenseKey: null,
      licenseId: null,
      productId: product.id,
      productName: product.name,
      machineId,
      trialId: machineTrial.id,
      ...buildSignedMeta({ status: payload.status, unlocked: false }),
      ...payload,
    });
    return;
  }

  // ANTI-BYPASS RULE 2: One 14-day free trial per dhroon.digital account (changing machineId never resets the 14-day clock)
  const accountTrial = state.deviceTrials.find(
    (t) => t.productId === product.id && t.accountId === authedUser!.id,
  );
  const canonicalTrial = accountTrial ?? machineTrial;

  if (!canonicalTrial) {
    const trialDays = product.trialEnabled ? Math.max(0, product.trialDays) : 0;
    const expiresAt = new Date(Date.now() + trialDays * 86400_000).toISOString();
    machineTrial = {
      id: generateId('trl'),
      productId: product.id,
      productName: product.name,
      accountId: authedUser.id,
      accountEmail: authedUser.email,
      machineId,
      seenMachineIds: [machineId],
      deviceName,
      appVersion,
      startedAt: nowIso,
      expiresAt,
      lastSeenAt: nowIso,
      status: trialDays > 0 ? 'TRIAL_ACTIVE' : 'TRIAL_EXPIRED',
      forceLockedByAdmin: false,
    };
    state.deviceTrials.unshift(machineTrial);
  } else {
    if (!canonicalTrial.accountId) {
      canonicalTrial.accountId = authedUser.id;
      canonicalTrial.accountEmail = authedUser.email;
    }
    const seen = new Set(canonicalTrial.seenMachineIds ?? [canonicalTrial.machineId]);
    seen.add(machineId);
    canonicalTrial.seenMachineIds = Array.from(seen).slice(0, 20);
    canonicalTrial.lastSeenAt = nowIso;
    canonicalTrial.deviceName = deviceName;
    canonicalTrial.appVersion = appVersion;
    machineTrial = canonicalTrial;
  }

  const trialExpired = !product.trialEnabled || Date.now() > Date.parse(machineTrial.expiresAt);
  if (machineTrial.forceLockedByAdmin || trialExpired) {
    machineTrial.status = machineTrial.forceLockedByAdmin ? 'LOCKED_BY_ADMIN' : 'TRIAL_EXPIRED';
    saveState(state);

    const payload = buildAppEnforcementPayload({
      status: 'PAYMENT_REQUIRED',
      productId: product.id,
      productName: product.name,
      primaryDomain: state.domainConfig.primaryDomain,
      allowedOfflineFeatures: [],
      expiresAt: machineTrial.expiresAt,
      reason: machineTrial.forceLockedByAdmin
        ? machineTrial.lockReason ||
          `${product.name} has been locked by the backend administrator pending payment verification. Local cafe/restaurant data is preserved.`
        : `Your 14-day free trial on ${authedUser.email} has ended. Complete payment to reopen the main workspace. None of your local data will be deleted.`,
    });
    res.json({
      unlocked: false,
      accountRequired: false,
      licenseKey: null,
      licenseId: null,
      productId: product.id,
      productName: product.name,
      machineId,
      trialId: machineTrial.id,
      ...buildSignedMeta({ status: payload.status, unlocked: false, expiresAt: machineTrial.expiresAt }),
      ...payload,
    });
    return;
  }

  machineTrial.status = 'TRIAL_ACTIVE';
  const trialDaysRemaining = Math.max(1, Math.ceil((Date.parse(machineTrial.expiresAt) - Date.now()) / 86400_000));
  saveState(state);

  const payload = buildAppEnforcementPayload({
    status: 'TRIAL_ACTIVE',
    productId: product.id,
    productName: product.name,
    primaryDomain: state.domainConfig.primaryDomain,
    allowedOfflineFeatures: product.packages[0]?.offlineAllowedFeatures ?? ['Full Trial Mode'],
    trialDaysRemaining,
    expiresAt: machineTrial.expiresAt,
  });
  res.json({
    unlocked: true,
    accountRequired: false,
    licenseKey: null,
    licenseId: null,
    productId: product.id,
    productName: product.name,
    machineId,
    trialId: machineTrial.id,
    ...buildSignedMeta({ status: payload.status, unlocked: true, expiresAt: machineTrial.expiresAt }),
    ...payload,
  });
});

