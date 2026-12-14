import crypto from 'crypto';
import express, { Router } from 'express';
import fs from 'fs';
import path from 'path';
import type {
  DiscountCoupon,
  PaymentAccount,
  PaymentAccountType,
  ReleaseStage,
  SoftwarePackage,
  SoftwareProduct,
  UpdateInstallPolicy,
} from '../../../src/types';
import {
  requireAdminPermission,
  requireAnyAdminPermission,
  requireAuth,
  resolveAdminActor,
  type AuthedRequest,
} from '../../middleware/auth';
import { finalizeUploadedInstaller } from '../../services/entitlements';
import { appendAuditLog, generateId, getState, saveState } from '../../store';
import {
  ALLOWED_INSTALLER_EXTENSIONS,
  cleanupExpiredChunkUploads,
  computeFileSha256,
  INSTALLERS_DIR,
  MAX_INSTALLER_BYTES,
  pendingChunkUploads,
  resolveSafeInstallerPath,
  resolveSafeUploadSessionDir,
  sanitizeInstallerFilename,
} from '../../utils/installers';
import {
  detectImageExtensionAndMime,
  extractLocalMediaFilename,
  isValidProductImageReference,
  MAX_GALLERY_IMAGES_PER_PRODUCT,
  MAX_MEDIA_BYTES,
  MEDIA_DIR,
  normalizeYoutubeWatchUrl,
  resolveSafeMediaPath,
} from '../../utils/media';

const ARTWORK_CHOICES = [
  '/src/assets/images/product_ledger_desktop_1795764161244.jpg',
  '/src/assets/images/product_cad_studio_1795764161392.jpg',
  '/src/assets/images/product_clinic_ops_1795764160941.jpg',
  '/src/assets/images/product_dhroon_pos_1797077138772.jpg',
];

export const adminCatalogRoutes = Router();

function unlinkInstallerIfUnreferenced(
  state: ReturnType<typeof getState>,
  storedName?: string,
): void {
  if (!storedName) return;
  const stillReferenced =
    state.products.some((p) => p.installerStoredName === storedName) ||
    state.releases.some((r) => r.installerStoredName === storedName);
  if (stillReferenced) return;
  const filePath = resolveSafeInstallerPath(storedName);
  if (filePath && fs.existsSync(filePath)) {
    try {
      fs.unlinkSync(filePath);
    } catch {
      // Ignore cleanup failure
    }
  }
}

function unlinkMediaIfUnreferenced(
  state: ReturnType<typeof getState>,
  mediaUrl?: string,
): void {
  if (!mediaUrl) return;
  const localName = extractLocalMediaFilename(mediaUrl);
  if (!localName) return;
  const canonicalUrl = `/api/v1/public/media/${localName}`;
  const stillReferenced = state.products.some(
    (p) =>
      p.imageUrl === canonicalUrl ||
      (Array.isArray(p.galleryImages) && p.galleryImages.includes(canonicalUrl)),
  );
  if (stillReferenced) return;
  const filePath = resolveSafeMediaPath(localName);
  if (filePath && fs.existsSync(filePath)) {
    try {
      fs.unlinkSync(filePath);
    } catch {
      // Ignore cleanup failure
    }
  }
}

// Bank & Mobile Banking Payment Accounts (shown at checkout on dhroon.digital)
adminCatalogRoutes.post(
  '/api/v1/admin/payment-accounts',
  requireAuth,
  requireAnyAdminPermission(['orders:verify', 'system:settings']),
  (req: AuthedRequest, res) => {
    const state = getState();
    const actor = resolveAdminActor(req)!;
    const {
      accountType,
      providerName,
      accountTitle,
      accountNumber,
      branchName,
      routingNumber,
      instructions,
    } = req.body as {
      accountType?: unknown;
      providerName?: unknown;
      accountTitle?: unknown;
      accountNumber?: unknown;
      branchName?: unknown;
      routingNumber?: unknown;
      instructions?: unknown;
    };

    const resolvedType: PaymentAccountType =
      accountType === 'MOBILE_BANKING' ? 'MOBILE_BANKING' : 'BANK';
    const provider = typeof providerName === 'string' ? providerName.trim().slice(0, 80) : '';
    const title = typeof accountTitle === 'string' ? accountTitle.trim().slice(0, 80) : '';
    const number = typeof accountNumber === 'string' ? accountNumber.trim().slice(0, 64) : '';
    if (provider.length < 2 || title.length < 2 || number.length < 4) {
      res.status(400).json({
        error: 'Provider/Bank name, Account title, and Account number (min 4 chars) are required.',
      });
      return;
    }

    const account: PaymentAccount = {
      id: generateId('payacct'),
      accountType: resolvedType,
      providerName: provider,
      accountTitle: title,
      accountNumber: number,
      branchName: typeof branchName === 'string' && branchName.trim() ? branchName.trim().slice(0, 80) : undefined,
      routingNumber:
        typeof routingNumber === 'string' && routingNumber.trim() ? routingNumber.trim().slice(0, 40) : undefined,
      instructions:
        typeof instructions === 'string' && instructions.trim() ? instructions.trim().slice(0, 240) : undefined,
      active: true,
      createdAt: new Date().toISOString(),
    };
    state.paymentAccounts.unshift(account);
    appendAuditLog(state, {
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.adminRole,
      action: 'PAYMENT_ACCOUNT_CREATED',
      targetType: 'PAYMENT_ACCOUNT',
      targetId: account.id,
      summary: `Added ${account.accountType} payment account: ${account.providerName} (${account.accountNumber}).`,
    });
    saveState(state);
    res.status(201).json({ paymentAccount: account });
  },
);

adminCatalogRoutes.patch(
  '/api/v1/admin/payment-accounts/:accountId',
  requireAuth,
  requireAnyAdminPermission(['orders:verify', 'system:settings']),
  (req: AuthedRequest, res) => {
    const state = getState();
    const actor = resolveAdminActor(req)!;
    const account = state.paymentAccounts.find((a) => a.id === req.params.accountId);
    if (!account) {
      res.status(404).json({ error: 'Payment account not found.' });
      return;
    }
    const { active, providerName, accountTitle, accountNumber, branchName, routingNumber, instructions } =
      req.body as {
        active?: boolean;
        providerName?: string;
        accountTitle?: string;
        accountNumber?: string;
        branchName?: string;
        routingNumber?: string;
        instructions?: string;
      };
    if (active !== undefined) account.active = Boolean(active);
    if (typeof providerName === 'string' && providerName.trim().length >= 2) {
      account.providerName = providerName.trim().slice(0, 80);
    }
    if (typeof accountTitle === 'string' && accountTitle.trim().length >= 2) {
      account.accountTitle = accountTitle.trim().slice(0, 80);
    }
    if (typeof accountNumber === 'string' && accountNumber.trim().length >= 4) {
      account.accountNumber = accountNumber.trim().slice(0, 64);
    }
    if (branchName !== undefined) {
      account.branchName = branchName.trim() ? branchName.trim().slice(0, 80) : undefined;
    }
    if (routingNumber !== undefined) {
      account.routingNumber = routingNumber.trim() ? routingNumber.trim().slice(0, 40) : undefined;
    }
    if (instructions !== undefined) {
      account.instructions = instructions.trim() ? instructions.trim().slice(0, 240) : undefined;
    }
    appendAuditLog(state, {
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.adminRole,
      action: account.active ? 'PAYMENT_ACCOUNT_ACTIVATED' : 'PAYMENT_ACCOUNT_PAUSED',
      targetType: 'PAYMENT_ACCOUNT',
      targetId: account.id,
      summary: `Updated payment account ${account.providerName} (${account.accountNumber}) — active=${account.active}.`,
    });
    saveState(state);
    res.json({ paymentAccount: account });
  },
);

adminCatalogRoutes.delete(
  '/api/v1/admin/payment-accounts/:accountId',
  requireAuth,
  requireAnyAdminPermission(['orders:verify', 'system:settings']),
  (req: AuthedRequest, res) => {
    const state = getState();
    const actor = resolveAdminActor(req)!;
    const idx = state.paymentAccounts.findIndex((a) => a.id === req.params.accountId);
    if (idx === -1) {
      res.status(404).json({ error: 'Payment account not found.' });
      return;
    }
    const [removed] = state.paymentAccounts.splice(idx, 1);
    appendAuditLog(state, {
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.adminRole,
      action: 'PAYMENT_ACCOUNT_DELETED',
      targetType: 'PAYMENT_ACCOUNT',
      targetId: removed.id,
      summary: `Removed payment account ${removed.providerName} (${removed.accountNumber}).`,
    });
    saveState(state);
    res.json({ deleted: true });
  },
);

// Coupons & Tax/VAT Configuration
adminCatalogRoutes.post(
  '/api/v1/admin/coupons',
  requireAuth,
  requireAnyAdminPermission(['orders:verify', 'catalog:manage']),
  (req: AuthedRequest, res) => {
    const state = getState();
    const actor = resolveAdminActor(req)!;
    const { code, discountPercent, maxUses } = req.body as {
      code?: string;
      discountPercent?: number;
      maxUses?: number;
    };
    const normalized = code?.trim().toUpperCase() || '';
    if (!/^[A-Z0-9_-]{3,24}$/.test(normalized)) {
      res.status(400).json({ error: 'Promo code must be 3-24 characters (A-Z, 0-9, _ or -).' });
      return;
    }
    const pct = Number(discountPercent);
    if (!Number.isFinite(pct) || pct < 1 || pct > 90) {
      res.status(400).json({ error: 'Discount percentage must be between 1% and 90%.' });
      return;
    }
    if (state.coupons.some((c) => c.code === normalized)) {
      res.status(409).json({ error: `Promo code ${normalized} already exists.` });
      return;
    }
    const parsedMax = maxUses !== undefined && maxUses !== null && Number(maxUses) > 0 ? Math.floor(Number(maxUses)) : undefined;
    const coupon: DiscountCoupon = {
      id: generateId('cpn'),
      code: normalized,
      discountPercent: Math.round(pct * 100) / 100,
      active: true,
      maxUses: parsedMax,
      usedCount: 0,
      createdAt: new Date().toISOString(),
    };
    state.coupons.unshift(coupon);
    appendAuditLog(state, {
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.adminRole,
      action: 'COUPON_CREATED',
      targetType: 'COUPON',
      targetId: coupon.id,
      summary: `Created promo code ${coupon.code} (${coupon.discountPercent}% off${coupon.maxUses ? `, max ${coupon.maxUses} uses` : ''}).`,
    });
    saveState(state);
    res.status(201).json({ coupon });
  },
);

adminCatalogRoutes.patch(
  '/api/v1/admin/coupons/:couponId',
  requireAuth,
  requireAnyAdminPermission(['orders:verify', 'catalog:manage']),
  (req: AuthedRequest, res) => {
    const state = getState();
    const actor = resolveAdminActor(req)!;
    const coupon = state.coupons.find((c) => c.id === req.params.couponId);
    if (!coupon) {
      res.status(404).json({ error: 'Coupon not found.' });
      return;
    }
    const { active } = req.body as { active?: boolean };
    if (active === undefined) {
      res.status(400).json({ error: 'Active flag is required.' });
      return;
    }
    coupon.active = Boolean(active);
    appendAuditLog(state, {
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.adminRole,
      action: coupon.active ? 'COUPON_ACTIVATED' : 'COUPON_PAUSED',
      targetType: 'COUPON',
      targetId: coupon.id,
      summary: `${coupon.active ? 'Activated' : 'Paused'} promo code ${coupon.code}.`,
    });
    saveState(state);
    res.json({ coupon });
  },
);

adminCatalogRoutes.delete(
  '/api/v1/admin/coupons/:couponId',
  requireAuth,
  requireAnyAdminPermission(['orders:verify', 'catalog:manage']),
  (req: AuthedRequest, res) => {
    const state = getState();
    const actor = resolveAdminActor(req)!;
    const idx = state.coupons.findIndex((c) => c.id === req.params.couponId);
    if (idx === -1) {
      res.status(404).json({ error: 'Coupon not found.' });
      return;
    }
    const [removed] = state.coupons.splice(idx, 1);
    appendAuditLog(state, {
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.adminRole,
      action: 'COUPON_DELETED',
      targetType: 'COUPON',
      targetId: removed.id,
      summary: `Deleted promo code ${removed.code}.`,
    });
    saveState(state);
    res.json({ deleted: true });
  },
);

adminCatalogRoutes.patch(
  '/api/v1/admin/tax',
  requireAuth,
  requireAnyAdminPermission(['orders:verify', 'system:settings']),
  (req: AuthedRequest, res) => {
    const state = getState();
    const actor = resolveAdminActor(req)!;
    const { enabled, label, ratePercent, registrationNumber } = req.body as {
      enabled?: boolean;
      label?: string;
      ratePercent?: number;
      registrationNumber?: string;
    };
    const nextRate = ratePercent !== undefined ? Number(ratePercent) : state.taxConfig.ratePercent;
    if (!Number.isFinite(nextRate) || nextRate < 0 || nextRate > 50) {
      res.status(400).json({ error: 'Tax/VAT rate must be between 0% and 50%.' });
      return;
    }
    const nextLabel = (label ?? state.taxConfig.label).trim() || 'VAT';
    const before = { ...state.taxConfig };
    state.taxConfig = {
      enabled: enabled !== undefined ? Boolean(enabled) : state.taxConfig.enabled,
      label: nextLabel.slice(0, 24),
      ratePercent: Math.round(nextRate * 100) / 100,
      registrationNumber:
        registrationNumber !== undefined ? registrationNumber.trim().slice(0, 48) : state.taxConfig.registrationNumber,
    };
    appendAuditLog(state, {
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.adminRole,
      action: 'TAX_CONFIG_UPDATED',
      targetType: 'SYSTEM',
      targetId: 'tax_config',
      summary: `Updated ${state.taxConfig.label} settings: ${state.taxConfig.enabled ? `${state.taxConfig.ratePercent}% Enabled` : 'Disabled'}.`,
      beforeSnapshot: JSON.stringify(before),
      afterSnapshot: JSON.stringify(state.taxConfig),
    });
    saveState(state);
    res.json({ taxConfig: state.taxConfig });
  },
);

// Catalog Products & Packages
adminCatalogRoutes.patch(
  '/api/v1/admin/packages/:packageId',
  requireAuth,
  requireAdminPermission('catalog:manage'),
  (req: AuthedRequest, res) => {
    const state = getState();
    const actor = resolveAdminActor(req)!;
    let targetPkg = null;
    for (const p of state.products) {
      const found = p.packages.find((pk) => pk.id === req.params.packageId);
      if (found) {
        targetPkg = found;
        break;
      }
    }
    if (!targetPkg) {
      res.status(404).json({ error: 'Package not found.' });
      return;
    }
    const { priceUsd, deviceLimit, offlineGraceDays } = req.body as {
      priceUsd?: unknown;
      deviceLimit?: unknown;
      offlineGraceDays?: unknown;
    };
    const before = {
      priceUsd: targetPkg.priceUsd,
      deviceLimit: targetPkg.deviceLimit,
      offlineGraceDays: targetPkg.offlineGraceDays,
    };
    if (priceUsd !== undefined) {
      const pVal = Number(priceUsd);
      if (!Number.isFinite(pVal) || pVal <= 0 || pVal > 1_000_000) {
        res.status(400).json({ error: 'Package price must be a finite amount greater than 0.' });
        return;
      }
      targetPkg.priceUsd = Math.round(pVal * 100) / 100;
    }
    if (deviceLimit !== undefined) {
      const dVal = Number(deviceLimit);
      if (!Number.isInteger(dVal) || dVal < 1 || dVal > 10_000) {
        res.status(400).json({ error: 'Device limit must be a positive integer.' });
        return;
      }
      targetPkg.deviceLimit = dVal;
    }
    if (offlineGraceDays !== undefined) {
      const gVal = Number(offlineGraceDays);
      if (!Number.isInteger(gVal) || gVal < 0 || gVal > 3650) {
        res.status(400).json({ error: 'Offline grace days must be between 0 and 3650.' });
        return;
      }
      targetPkg.offlineGraceDays = gVal;
    }

    appendAuditLog(state, {
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.adminRole,
      action: 'PACKAGE_UPDATED',
      targetType: 'PACKAGE',
      targetId: targetPkg.id,
      summary: `Updated catalog package ${targetPkg.name}; existing purchase snapshots remain unchanged.`,
      beforeSnapshot: JSON.stringify(before),
      afterSnapshot: JSON.stringify({
        priceUsd: targetPkg.priceUsd,
        deviceLimit: targetPkg.deviceLimit,
        offlineGraceDays: targetPkg.offlineGraceDays,
      }),
    });
    saveState(state);
    res.json({ package: targetPkg });
  },
);

adminCatalogRoutes.delete(
  '/api/v1/admin/packages/:packageId',
  requireAuth,
  requireAdminPermission('catalog:manage'),
  (req: AuthedRequest, res) => {
    const state = getState();
    const actor = resolveAdminActor(req)!;
    let parentProduct: SoftwareProduct | undefined;
    let pkgIndex = -1;
    for (const p of state.products) {
      const idx = p.packages.findIndex((pk) => pk.id === req.params.packageId);
      if (idx !== -1) {
        parentProduct = p;
        pkgIndex = idx;
        break;
      }
    }
    if (!parentProduct || pkgIndex === -1) {
      res.status(404).json({ error: 'Package not found.' });
      return;
    }
    if (parentProduct.packages.length <= 1) {
      res.status(400).json({
        error: 'Each software product must keep at least 1 pricing package. Delete the app instead if removing it completely.',
      });
      return;
    }
    const [removed] = parentProduct.packages.splice(pkgIndex, 1);
    appendAuditLog(state, {
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.adminRole,
      action: 'PACKAGE_DELETED',
      targetType: 'PACKAGE',
      targetId: removed.id,
      summary: `Deleted package ${removed.name} from ${parentProduct.name}.`,
    });
    saveState(state);
    res.json({ deleted: true, packageId: removed.id });
  },
);

adminCatalogRoutes.post(
  '/api/v1/admin/products',
  requireAuth,
  requireAdminPermission('catalog:manage'),
  (req: AuthedRequest, res) => {
    const state = getState();
    const actor = resolveAdminActor(req)!;
    const {
      name,
      category,
      tagline,
      description,
      latestVersion,
      trialEnabled,
      trialDays,
      artworkIndex,
      youtubeUrl,
      initialPackage,
    } = req.body as {
      name?: string;
      category?: string;
      tagline?: string;
      description?: string;
      latestVersion?: string;
      trialEnabled?: boolean;
      trialDays?: number;
      artworkIndex?: number;
      youtubeUrl?: string;
      initialPackage?: {
        name?: string;
        targetAudience?: string;
        billingCycle?: 'MONTHLY' | 'ANNUAL' | 'ONCE';
        priceUsd?: number;
        deviceLimit?: number;
        userSeatLimit?: number;
        offlineGraceDays?: number;
        features?: string[];
      };
    };

    if (!name || name.trim().length < 2 || !category || !tagline || !initialPackage?.name) {
      res.status(400).json({ error: 'Product name, category, tagline, and initial package name are required.' });
      return;
    }

    let normalizedYoutube: string | undefined;
    if (typeof youtubeUrl === 'string' && youtubeUrl.trim()) {
      const parsedYt = normalizeYoutubeWatchUrl(youtubeUrl);
      if (!parsedYt) {
        res.status(400).json({
          error: 'Invalid YouTube link. Please provide a valid youtube.com or youtu.be video link.',
        });
        return;
      }
      normalizedYoutube = parsedYt;
    }

    const productId = generateId('prod');
    const rawSlug = name
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    const slug = rawSlug || `app-${productId.slice(-6)}`;
    if (state.products.some((p) => p.slug === slug)) {
      res.status(409).json({ error: 'A software product with a similar name already exists.' });
      return;
    }
    const ver = latestVersion?.trim() || '1.0.0';
    const rawCycle = initialPackage.billingCycle ?? 'ANNUAL';
    if (!['MONTHLY', 'ANNUAL', 'ONCE'].includes(rawCycle)) {
      res.status(400).json({ error: 'Billing cycle must be MONTHLY, ANNUAL, or ONCE.' });
      return;
    }
    const cycle = rawCycle as 'MONTHLY' | 'ANNUAL' | 'ONCE';
    const billingType = cycle === 'ONCE' ? 'LIFETIME' : 'SUBSCRIPTION';
    const rawPrice = Number(initialPackage.priceUsd ?? 99);
    const rawLimit = Number(initialPackage.deviceLimit ?? 2);
    const rawGrace = Number(initialPackage.offlineGraceDays ?? 14);
    const rawSeatLimit = Number(initialPackage.userSeatLimit ?? 1);
    const rawTrialDays = Number(trialDays ?? 14);
    if (!Number.isFinite(rawPrice) || rawPrice <= 0 || rawPrice > 1_000_000) {
      res.status(400).json({ error: 'Initial package price must be greater than 0.' });
      return;
    }
    if (!Number.isInteger(rawLimit) || rawLimit < 1 || rawLimit > 10_000) {
      res.status(400).json({ error: 'Device limit must be a positive integer.' });
      return;
    }
    if (!Number.isInteger(rawGrace) || rawGrace < 0 || rawGrace > 3650) {
      res.status(400).json({ error: 'Offline grace days must be between 0 and 3650.' });
      return;
    }
    const priceUsd = Math.round(rawPrice * 100) / 100;
    const deviceLimit = rawLimit;
    const offlineGraceDays = rawGrace;
    const userSeatLimit = Number.isFinite(rawSeatLimit) ? Math.max(1, Math.floor(rawSeatLimit)) : 1;
    const parsedTrialDays = Number.isFinite(rawTrialDays) ? Math.max(1, Math.min(365, Math.floor(rawTrialDays))) : 14;
    const rawArtIdx = Number(artworkIndex ?? state.products.length);
    const artIdx = (Number.isFinite(rawArtIdx) ? Math.abs(Math.floor(rawArtIdx)) : 0) % ARTWORK_CHOICES.length;

    const firstPkg: SoftwarePackage = {
      id: generateId('pkg'),
      productId,
      name: initialPackage.name.trim(),
      targetAudience: initialPackage.targetAudience?.trim() || 'Windows Desktop Users',
      billingType,
      billingCycle: cycle,
      priceUsd,
      deviceLimit,
      userSeatLimit,
      validationIntervalDays: 14,
      offlineGraceDays,
      lifetimeFreeUpdateMonths: billingType === 'LIFETIME' ? 12 : undefined,
      offlineAllowedFeatures: ['Core Desktop Workspace', 'Local SQL Storage'],
      features:
        initialPackage.features && initialPackage.features.length > 0
          ? initialPackage.features
          : [`${deviceLimit} Windows PCs`, `${offlineGraceDays}-day offline grace`, 'Signed updates included'],
    };

    const newProduct: SoftwareProduct = {
      id: productId,
      slug,
      name: name.trim(),
      category: category.trim(),
      tagline: tagline.trim(),
      description: description?.trim() || tagline.trim(),
      latestVersion: ver,
      minimumSupportedVersion: ver,
      imageUrl: ARTWORK_CHOICES[artIdx],
      galleryImages: [],
      youtubeUrl: normalizedYoutube,
      trialEnabled: Boolean(trialEnabled),
      trialDays: Boolean(trialEnabled) ? parsedTrialDays : 0,
      installerSizeMb: 96,
      installerSha256: crypto.createHash('sha256').update(`${productId}:${ver}`).digest('hex'),
      installerPublisherCert: 'CN=Dhroon Digital Systems Ltd, O=Dhroon Digital, SHA256-EV',
      packages: [firstPkg],
    };

    state.products.push(newProduct);
    appendAuditLog(state, {
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.adminRole,
      action: 'PRODUCT_CREATED',
      targetType: 'PRODUCT',
      targetId: newProduct.id,
      summary: `Published new software product ${newProduct.name} (${newProduct.category}) with package ${firstPkg.name} ($${firstPkg.priceUsd}).`,
    });
    saveState(state);
    res.status(201).json({ product: newProduct });
  },
);

adminCatalogRoutes.patch(
  '/api/v1/admin/products/:productId',
  requireAuth,
  requireAdminPermission('catalog:manage'),
  (req: AuthedRequest, res) => {
    const state = getState();
    const actor = resolveAdminActor(req)!;
    const product = state.products.find((p) => p.id === req.params.productId);
    if (!product) {
      res.status(404).json({ error: 'Software product not found.' });
      return;
    }
    const {
      trialEnabled,
      trialDays,
      tagline,
      description,
      latestVersion,
      minimumSupportedVersion,
      youtubeUrl,
      imageUrl,
      galleryImages,
    } = req.body as {
      trialEnabled?: boolean;
      trialDays?: number;
      tagline?: string;
      description?: string;
      latestVersion?: string;
      minimumSupportedVersion?: string;
      youtubeUrl?: string | null;
      imageUrl?: string;
      galleryImages?: string[];
    };

    if (youtubeUrl !== undefined) {
      if (youtubeUrl === null || (typeof youtubeUrl === 'string' && !youtubeUrl.trim())) {
        delete product.youtubeUrl;
      } else {
        const normalizedYt = normalizeYoutubeWatchUrl(youtubeUrl);
        if (!normalizedYt) {
          res.status(400).json({
            error: 'Invalid YouTube link. Please enter a valid youtube.com or youtu.be video link.',
          });
          return;
        }
        product.youtubeUrl = normalizedYt;
      }
    }

    const removedMediaUrls: string[] = [];
    if (imageUrl !== undefined) {
      const validCover = isValidProductImageReference(imageUrl);
      if (!validCover) {
        res.status(400).json({ error: 'Invalid cover image URL. Only HTTPS or uploaded media URLs are supported.' });
        return;
      }
      if (product.imageUrl !== validCover) {
        const prevCover = product.imageUrl;
        product.imageUrl = validCover;
        if (galleryImages === undefined) {
          const withoutNewCover = (product.galleryImages ?? []).filter((u) => u !== validCover);
          if (
            prevCover &&
            isValidProductImageReference(prevCover) &&
            !withoutNewCover.includes(prevCover) &&
            withoutNewCover.length < MAX_GALLERY_IMAGES_PER_PRODUCT
          ) {
            product.galleryImages = [prevCover, ...withoutNewCover];
          } else {
            product.galleryImages = withoutNewCover;
            removedMediaUrls.push(prevCover);
          }
        } else {
          removedMediaUrls.push(prevCover);
        }
      }
    }

    if (galleryImages !== undefined) {
      if (!Array.isArray(galleryImages) || galleryImages.length > MAX_GALLERY_IMAGES_PER_PRODUCT) {
        res.status(400).json({ error: `Gallery supports up to ${MAX_GALLERY_IMAGES_PER_PRODUCT} images per app.` });
        return;
      }
      const sanitizedGallery: string[] = [];
      for (const rawImg of galleryImages) {
        const validImg = isValidProductImageReference(rawImg);
        if (!validImg) {
          res.status(400).json({ error: 'One or more gallery image URLs are invalid.' });
          return;
        }
        if (validImg !== product.imageUrl && !sanitizedGallery.includes(validImg)) {
          sanitizedGallery.push(validImg);
        }
      }
      const prevGallery = product.galleryImages ?? [];
      for (const oldUrl of prevGallery) {
        if (!sanitizedGallery.includes(oldUrl)) {
          removedMediaUrls.push(oldUrl);
        }
      }
      product.galleryImages = sanitizedGallery;
    }

    if (trialEnabled !== undefined) product.trialEnabled = Boolean(trialEnabled);
    if (trialDays !== undefined) {
      const parsedTrialDays = Number(trialDays);
      if (Number.isFinite(parsedTrialDays)) {
        product.trialDays = Math.max(0, Math.min(365, Math.floor(parsedTrialDays)));
      }
    }
    if (tagline && tagline.trim()) product.tagline = tagline.trim();
    if (description && description.trim()) product.description = description.trim();
    if (latestVersion && latestVersion.trim()) product.latestVersion = latestVersion.trim();
    if (minimumSupportedVersion && minimumSupportedVersion.trim()) {
      product.minimumSupportedVersion = minimumSupportedVersion.trim();
    }

    for (const oldUrl of removedMediaUrls) {
      unlinkMediaIfUnreferenced(state, oldUrl);
    }

    appendAuditLog(state, {
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.adminRole,
      action: 'PRODUCT_UPDATED',
      targetType: 'PRODUCT',
      targetId: product.id,
      summary: `Updated ${product.name} (trialEnabled=${product.trialEnabled}, media=${product.galleryImages?.length ?? 0}, video=${product.youtubeUrl ? 'set' : 'none'}).`,
    });
    saveState(state);
    res.json({ product });
  },
);

adminCatalogRoutes.post(
  '/api/v1/admin/products/:productId/media',
  requireAuth,
  requireAdminPermission('catalog:manage'),
  express.raw({ type: '*/*', limit: '12mb' }),
  (req: AuthedRequest, res) => {
    const state = getState();
    const actor = resolveAdminActor(req)!;
    const product = state.products.find((p) => p.id === req.params.productId);
    if (!product) {
      res.status(404).json({ error: 'Software product not found.' });
      return;
    }
    if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
      res.status(400).json({ error: 'Empty image file payload.' });
      return;
    }
    if (req.body.length > MAX_MEDIA_BYTES) {
      res.status(400).json({ error: 'Image size must not exceed 10 MB.' });
      return;
    }
    const detected = detectImageExtensionAndMime(
      req.body,
      typeof req.headers['x-file-name'] === 'string' ? req.headers['x-file-name'] : undefined,
    );
    if (!detected) {
      res.status(400).json({
        error: 'Unsupported image format. Please upload a valid PNG, JPG, WEBP, or GIF image.',
      });
      return;
    }

    const roleHeader = String(req.headers['x-media-role'] || 'gallery').trim().toLowerCase();
    const isCover = roleHeader === 'cover';
    const currentGallery = product.galleryImages ?? [];
    if (!isCover && currentGallery.length >= MAX_GALLERY_IMAGES_PER_PRODUCT) {
      res.status(400).json({
        error: `Maximum ${MAX_GALLERY_IMAGES_PER_PRODUCT} gallery photos reached for this software. Delete an old photo first.`,
      });
      return;
    }

    if (!fs.existsSync(MEDIA_DIR)) {
      fs.mkdirSync(MEDIA_DIR, { recursive: true });
    }
    const storedName = `${product.id}-${Date.now()}-${crypto.randomBytes(5).toString('hex')}${detected.ext}`;
    const safePath = resolveSafeMediaPath(storedName);
    if (!safePath) {
      res.status(400).json({ error: 'Invalid media storage path.' });
      return;
    }
    fs.writeFileSync(safePath, req.body);
    const mediaUrl = `/api/v1/public/media/${storedName}`;

    if (isCover) {
      const prevCover = product.imageUrl;
      product.imageUrl = mediaUrl;
      if (prevCover && !currentGallery.includes(prevCover)) {
        unlinkMediaIfUnreferenced(state, prevCover);
      }
    } else {
      product.galleryImages = [...currentGallery, mediaUrl];
    }

    appendAuditLog(state, {
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.adminRole,
      action: 'PRODUCT_MEDIA_ADDED',
      targetType: 'PRODUCT',
      targetId: product.id,
      summary: `Uploaded ${isCover ? 'cover' : 'gallery'} image for ${product.name}.`,
    });
    saveState(state);
    res.status(201).json({ product, mediaUrl });
  },
);

adminCatalogRoutes.delete(
  '/api/v1/admin/products/:productId/media',
  requireAuth,
  requireAdminPermission('catalog:manage'),
  (req: AuthedRequest, res) => {
    const state = getState();
    const actor = resolveAdminActor(req)!;
    const product = state.products.find((p) => p.id === req.params.productId);
    if (!product) {
      res.status(404).json({ error: 'Software product not found.' });
      return;
    }
    const { imageUrl } = (req.body || {}) as { imageUrl?: unknown };
    if (typeof imageUrl !== 'string' || !imageUrl.trim()) {
      res.status(400).json({ error: 'imageUrl is required.' });
      return;
    }
    const targetUrl = imageUrl.trim();
    const currentGallery = product.galleryImages ?? [];
    let modified = false;

    if (currentGallery.includes(targetUrl)) {
      product.galleryImages = currentGallery.filter((u) => u !== targetUrl);
      modified = true;
    }
    if (product.imageUrl === targetUrl) {
      const nextFallback =
        (product.galleryImages && product.galleryImages.length > 0
          ? product.galleryImages[0]
          : ARTWORK_CHOICES[0]);
      product.imageUrl = nextFallback;
      modified = true;
    }

    if (!modified) {
      res.status(404).json({ error: 'Specified image was not found on this product.' });
      return;
    }

    unlinkMediaIfUnreferenced(state, targetUrl);
    appendAuditLog(state, {
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.adminRole,
      action: 'PRODUCT_MEDIA_REMOVED',
      targetType: 'PRODUCT',
      targetId: product.id,
      summary: `Removed image from ${product.name}.`,
    });
    saveState(state);
    res.json({ product });
  },
);

adminCatalogRoutes.delete(
  '/api/v1/admin/products/:productId',
  requireAuth,
  requireAdminPermission('catalog:manage'),
  (req: AuthedRequest, res) => {
    const state = getState();
    const actor = resolveAdminActor(req)!;
    const idx = state.products.findIndex((p) => p.id === req.params.productId);
    if (idx === -1) {
      res.status(404).json({ error: 'Software product not found.' });
      return;
    }
    const [removed] = state.products.splice(idx, 1);

    const candidateStoredFiles = new Set<string>();
    if (removed.installerStoredName) {
      candidateStoredFiles.add(removed.installerStoredName);
    }
    state.releases = state.releases.filter((rel) => {
      if (rel.productId === removed.id) {
        if (rel.installerStoredName) {
          candidateStoredFiles.add(rel.installerStoredName);
        }
        return false;
      }
      return true;
    });

    for (const [uploadId, session] of pendingChunkUploads.entries()) {
      if (session.productId === removed.id) {
        pendingChunkUploads.delete(uploadId);
        const dir = resolveSafeUploadSessionDir(uploadId);
        if (dir && fs.existsSync(dir)) {
          try {
            fs.rmSync(dir, { recursive: true, force: true });
          } catch {
            // Ignore cleanup failure
          }
        }
      }
    }

    for (const storedName of candidateStoredFiles) {
      unlinkInstallerIfUnreferenced(state, storedName);
    }

    const candidateMedia = new Set<string>();
    if (removed.imageUrl) candidateMedia.add(removed.imageUrl);
    for (const img of removed.galleryImages ?? []) candidateMedia.add(img);
    for (const mediaUrl of candidateMedia) {
      unlinkMediaIfUnreferenced(state, mediaUrl);
    }

    appendAuditLog(state, {
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.adminRole,
      action: 'PRODUCT_DELETED',
      targetType: 'PRODUCT',
      targetId: removed.id,
      summary: `Deleted software product ${removed.name} (${removed.packages.length} packages) and its installer binaries.`,
    });
    saveState(state);
    res.json({ deleted: true, productId: removed.id });
  },
);

adminCatalogRoutes.post(
  '/api/v1/admin/products/:productId/packages',
  requireAuth,
  requireAdminPermission('catalog:manage'),
  (req: AuthedRequest, res) => {
    const state = getState();
    const actor = resolveAdminActor(req)!;
    const product = state.products.find((p) => p.id === req.params.productId);
    if (!product) {
      res.status(404).json({ error: 'Software product not found.' });
      return;
    }
    const {
      name,
      targetAudience,
      billingCycle,
      priceUsd,
      deviceLimit,
      userSeatLimit,
      offlineGraceDays,
      features,
    } = req.body as {
      name?: string;
      targetAudience?: string;
      billingCycle?: 'MONTHLY' | 'ANNUAL' | 'ONCE';
      priceUsd?: number;
      deviceLimit?: number;
      userSeatLimit?: number;
      offlineGraceDays?: number;
      features?: string[];
    };
    if (!name || name.trim().length < 2) {
      res.status(400).json({ error: 'Package name is required.' });
      return;
    }
    const rawCycle = billingCycle ?? 'ANNUAL';
    if (!['MONTHLY', 'ANNUAL', 'ONCE'].includes(rawCycle)) {
      res.status(400).json({ error: 'Billing cycle must be MONTHLY, ANNUAL, or ONCE.' });
      return;
    }
    const cycle = rawCycle as 'MONTHLY' | 'ANNUAL' | 'ONCE';
    const billingType = cycle === 'ONCE' ? 'LIFETIME' : 'SUBSCRIPTION';
    const rawLimit = Number(deviceLimit ?? 2);
    const rawGrace = Number(offlineGraceDays ?? 14);
    const rawPrice = Number(priceUsd ?? 99);
    const rawSeatLimit = Number(userSeatLimit ?? rawLimit);
    if (!Number.isFinite(rawPrice) || rawPrice <= 0 || rawPrice > 1_000_000) {
      res.status(400).json({ error: 'Package price must be greater than 0.' });
      return;
    }
    if (!Number.isInteger(rawLimit) || rawLimit < 1 || rawLimit > 10_000) {
      res.status(400).json({ error: 'Device limit must be a positive integer.' });
      return;
    }
    if (!Number.isInteger(rawGrace) || rawGrace < 0 || rawGrace > 3650) {
      res.status(400).json({ error: 'Offline grace days must be between 0 and 3650.' });
      return;
    }
    const limit = rawLimit;
    const grace = rawGrace;
    const parsedPrice = Math.round(rawPrice * 100) / 100;
    const parsedSeats = Number.isFinite(rawSeatLimit) ? Math.max(1, Math.floor(rawSeatLimit)) : limit;
    const pkg: SoftwarePackage = {
      id: generateId('pkg'),
      productId: product.id,
      name: name.trim(),
      targetAudience: targetAudience?.trim() || 'Windows Desktop Users',
      billingType,
      billingCycle: cycle,
      priceUsd: parsedPrice,
      deviceLimit: limit,
      userSeatLimit: parsedSeats,
      validationIntervalDays: 14,
      offlineGraceDays: grace,
      lifetimeFreeUpdateMonths: billingType === 'LIFETIME' ? 12 : undefined,
      offlineAllowedFeatures: ['Core Desktop Workspace', 'Local SQL Storage'],
      features:
        features && features.length > 0
          ? features
          : [`${limit} Windows PCs`, `${grace}-day offline grace`, 'Signed updates'],
    };
    product.packages.push(pkg);
    appendAuditLog(state, {
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.adminRole,
      action: 'PACKAGE_CREATED',
      targetType: 'PACKAGE',
      targetId: pkg.id,
      summary: `Added package ${pkg.name} ($${pkg.priceUsd}/${pkg.billingCycle}) to ${product.name}.`,
    });
    saveState(state);
    res.status(201).json({ package: pkg, product });
  },
);

// Chunked Software Application Installer Upload (up to 10 GB across proxy chunk limits)
adminCatalogRoutes.post(
  '/api/v1/admin/products/:productId/installer/init',
  requireAuth,
  requireAnyAdminPermission(['catalog:manage', 'releases:publish']),
  (req: AuthedRequest, res) => {
    cleanupExpiredChunkUploads();
    const state = getState();
    const product = state.products.find((p) => p.id === req.params.productId);
    if (!product) {
      res.status(404).json({ error: 'Software product not found.' });
      return;
    }
    const { fileName, totalSize, totalChunks, version } = req.body as {
      fileName?: string;
      totalSize?: number;
      totalChunks?: number;
      version?: string;
    };
    const parsedFile = sanitizeInstallerFilename(fileName);
    if (!parsedFile) {
      res.status(400).json({
        error: `Unsupported file format. Allowed: ${ALLOWED_INSTALLER_EXTENSIONS.join(', ')}`,
      });
      return;
    }
    const sizeNum = Number(totalSize ?? 0);
    const chunksNum = Number(totalChunks ?? 0);
    if (!Number.isFinite(sizeNum) || sizeNum <= 0 || sizeNum > MAX_INSTALLER_BYTES) {
      res.status(400).json({ error: 'File size must be between 1 byte and 10 GB.' });
      return;
    }
    if (!Number.isInteger(chunksNum) || chunksNum < 1 || chunksNum > 10_000) {
      res.status(400).json({ error: 'Invalid chunk count.' });
      return;
    }

    const uploadId = crypto.randomBytes(12).toString('hex');
    const sessionDir = resolveSafeUploadSessionDir(uploadId);
    if (!sessionDir) {
      res.status(400).json({ error: 'Invalid upload session directory.' });
      return;
    }
    fs.mkdirSync(sessionDir, { recursive: true });

    const targetVersion =
      typeof version === 'string' && version.trim() ? version.trim().slice(0, 32) : product.latestVersion;
    const nowMs = Date.now();
    pendingChunkUploads.set(uploadId, {
      uploadId,
      productId: product.id,
      safeName: parsedFile.safeName,
      targetVersion,
      totalSize: sizeNum,
      totalChunks: chunksNum,
      receivedChunks: new Set<number>(),
      createdAtMs: nowMs,
      lastActivityMs: nowMs,
    });

    res.status(201).json({ uploadId, safeName: parsedFile.safeName });
  },
);

adminCatalogRoutes.post(
  '/api/v1/admin/products/:productId/installer/chunk',
  requireAuth,
  requireAnyAdminPermission(['catalog:manage', 'releases:publish']),
  express.raw({ type: '*/*', limit: '16mb' }),
  async (req: AuthedRequest, res) => {
    const uploadId = String(req.headers['x-upload-id'] ?? '').trim();
    const chunkIndex = Number(req.headers['x-chunk-index']);
    const session = pendingChunkUploads.get(uploadId);
    if (!session || session.productId !== req.params.productId) {
      res.status(404).json({ error: 'Upload session not found or expired. Please retry.' });
      return;
    }
    if (!Number.isInteger(chunkIndex) || chunkIndex < 0 || chunkIndex >= session.totalChunks) {
      res.status(400).json({ error: 'Invalid chunk index.' });
      return;
    }
    if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
      res.status(400).json({ error: 'Empty chunk payload.' });
      return;
    }
    const sessionDir = resolveSafeUploadSessionDir(uploadId);
    if (!sessionDir) {
      res.status(400).json({ error: 'Invalid upload directory.' });
      return;
    }
    const chunkPath = path.resolve(sessionDir, `chunk-${chunkIndex}.part`);
    if (!chunkPath.startsWith(sessionDir + path.sep)) {
      res.status(400).json({ error: 'Invalid chunk path.' });
      return;
    }
    await fs.promises.writeFile(chunkPath, req.body);
    session.receivedChunks.add(chunkIndex);
    session.lastActivityMs = Date.now();
    res.json({ received: session.receivedChunks.size, totalChunks: session.totalChunks });
  },
);

adminCatalogRoutes.post(
  '/api/v1/admin/products/:productId/installer/complete',
  requireAuth,
  requireAnyAdminPermission(['catalog:manage', 'releases:publish']),
  async (req: AuthedRequest, res) => {
    const state = getState();
    const actor = resolveAdminActor(req)!;
    const product = state.products.find((p) => p.id === req.params.productId);
    if (!product) {
      res.status(404).json({ error: 'Software product not found.' });
      return;
    }
    const { uploadId } = req.body as { uploadId?: string };
    if (!uploadId) {
      res.status(400).json({ error: 'uploadId is required.' });
      return;
    }
    const session = pendingChunkUploads.get(uploadId);
    if (!session || session.productId !== product.id) {
      res.status(404).json({ error: 'Upload session expired or not found.' });
      return;
    }
    if (session.receivedChunks.size !== session.totalChunks) {
      res.status(400).json({
        error: `Incomplete upload: received ${session.receivedChunks.size} of ${session.totalChunks} chunks.`,
      });
      return;
    }

    const sessionDir = resolveSafeUploadSessionDir(uploadId);
    if (!sessionDir) {
      res.status(400).json({ error: 'Invalid upload directory.' });
      return;
    }
    if (!fs.existsSync(INSTALLERS_DIR)) {
      fs.mkdirSync(INSTALLERS_DIR, { recursive: true });
    }
    const storedName = `${product.id}-${Date.now()}-${crypto.randomBytes(4).toString('hex')}-${session.safeName}`;
    const finalPath = resolveSafeInstallerPath(storedName);
    if (!finalPath) {
      res.status(400).json({ error: 'Invalid storage path.' });
      return;
    }

    try {
      let totalWritten = 0;
      const fh = await fs.promises.open(finalPath, 'w');
      try {
        for (let i = 0; i < session.totalChunks; i++) {
          const chunkPath = path.resolve(sessionDir, `chunk-${i}.part`);
          if (!chunkPath.startsWith(sessionDir + path.sep) || !fs.existsSync(chunkPath)) {
            throw new Error(`Missing chunk #${i}`);
          }
          const chunkBuf = await fs.promises.readFile(chunkPath);
          totalWritten += chunkBuf.length;
          if (totalWritten > MAX_INSTALLER_BYTES) {
            throw new Error('File exceeds 10 GB maximum size limit.');
          }
          await fh.write(chunkBuf, 0, chunkBuf.length);
          // Delete processed chunk immediately to halve peak disk usage during 10 GB assembly
          await fs.promises.unlink(chunkPath).catch(() => {});
        }
      } finally {
        await fh.close();
      }

      const sha256 = await computeFileSha256(finalPath);
      finalizeUploadedInstaller(state, actor, product, {
        safeName: session.safeName,
        storedName,
        byteLength: totalWritten,
        sha256,
        targetVersion: session.targetVersion,
      });

      pendingChunkUploads.delete(uploadId);
      fs.rmSync(sessionDir, { recursive: true, force: true });
      res.status(201).json({ product });
    } catch (err) {
      pendingChunkUploads.delete(uploadId);
      try {
        if (fs.existsSync(finalPath)) fs.unlinkSync(finalPath);
      } catch {
        // Ignore cleanup
      }
      try {
        if (fs.existsSync(sessionDir)) fs.rmSync(sessionDir, { recursive: true, force: true });
      } catch {
        // Ignore cleanup
      }
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to assemble uploaded file.' });
    }
  },
);

adminCatalogRoutes.post(
  '/api/v1/admin/products/:productId/installer',
  requireAuth,
  requireAnyAdminPermission(['catalog:manage', 'releases:publish']),
  express.raw({ type: '*/*', limit: '30mb' }),
  (req: AuthedRequest, res) => {
    const state = getState();
    const actor = resolveAdminActor(req)!;
    const product = state.products.find((p) => p.id === req.params.productId);
    if (!product) {
      res.status(404).json({ error: 'Software product not found.' });
      return;
    }
    if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
      res.status(400).json({ error: 'Empty or missing installer file payload.' });
      return;
    }
    const parsedFile = sanitizeInstallerFilename(req.headers['x-file-name'] as string | undefined);
    if (!parsedFile) {
      res.status(400).json({
        error: `Unsupported or invalid file name. Allowed formats: ${ALLOWED_INSTALLER_EXTENSIONS.join(', ')}`,
      });
      return;
    }

    const rawVersionHeader = typeof req.headers['x-version'] === 'string' ? req.headers['x-version'].trim() : '';
    const targetVersion = rawVersionHeader ? rawVersionHeader.slice(0, 32) : product.latestVersion;

    if (!fs.existsSync(INSTALLERS_DIR)) {
      fs.mkdirSync(INSTALLERS_DIR, { recursive: true });
    }
    const storedName = `${product.id}-${Date.now()}-${crypto.randomBytes(4).toString('hex')}-${parsedFile.safeName}`;
    const safePath = resolveSafeInstallerPath(storedName);
    if (!safePath) {
      res.status(400).json({ error: 'Invalid storage path.' });
      return;
    }

    fs.writeFileSync(safePath, req.body);
    const sha256 = crypto.createHash('sha256').update(req.body).digest('hex');
    finalizeUploadedInstaller(state, actor, product, {
      safeName: parsedFile.safeName,
      storedName,
      byteLength: req.body.length,
      sha256,
      targetVersion,
    });
    res.status(201).json({ product });
  },
);

adminCatalogRoutes.delete(
  '/api/v1/admin/products/:productId/installer',
  requireAuth,
  requireAnyAdminPermission(['catalog:manage', 'releases:publish']),
  (req: AuthedRequest, res) => {
    const state = getState();
    const actor = resolveAdminActor(req)!;
    const product = state.products.find((p) => p.id === req.params.productId);
    if (!product) {
      res.status(404).json({ error: 'Software product not found.' });
      return;
    }
    const prevStored = product.installerStoredName;
    const prevFileName = product.installerFileName;

    delete product.installerFileName;
    delete product.installerStoredName;
    delete product.installerUploadedAt;
    delete product.installerUploadedBy;
    product.installerSizeMb = 0;

    if (prevStored) {
      for (const rel of state.releases) {
        if (rel.productId === product.id && rel.installerStoredName === prevStored) {
          delete rel.installerFileName;
          delete rel.installerStoredName;
          delete rel.installerSizeMb;
        }
      }
      unlinkInstallerIfUnreferenced(state, prevStored);
    }

    appendAuditLog(state, {
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.adminRole,
      action: 'INSTALLER_REMOVED',
      targetType: 'PRODUCT',
      targetId: product.id,
      summary: `Removed uploaded installer ${prevFileName ?? 'binary'} from ${product.name}.`,
    });
    saveState(state);
    res.json({ product });
  },
);

// Release Stage, Crash Telemetry & Rollback
adminCatalogRoutes.post(
  '/api/v1/admin/releases',
  requireAuth,
  requireAdminPermission('releases:publish'),
  (req: AuthedRequest, res) => {
    const state = getState();
    const actor = resolveAdminActor(req)!;
    const { productId, version, stage, installPolicy, releaseNotes } = req.body as {
      productId?: string;
      version?: string;
      stage?: ReleaseStage;
      installPolicy?: UpdateInstallPolicy;
      releaseNotes?: string;
    };
    const product = state.products.find((p) => p.id === productId);
    const validStages: ReleaseStage[] = ['DEVELOPMENT', 'INTERNAL_TESTING', 'BETA', 'STAGED_ROLLOUT', 'GA'];
    const validPolicies: UpdateInstallPolicy[] = ['MANUAL_APPROVAL', 'SCHEDULED', 'AUTOMATIC'];
    if (!product || !version || !version.trim() || !stage || !validStages.includes(stage) || !installPolicy || !validPolicies.includes(installPolicy)) {
      res.status(400).json({ error: 'Valid product, version, stage, and install policy are required.' });
      return;
    }
    const release = {
      id: generateId('rel'),
      productId: product.id,
      productName: product.name,
      version: version.trim().slice(0, 32),
      stage,
      installPolicy,
      rolloutPercent: stage === 'GA' ? 100 : stage === 'STAGED_ROLLOUT' ? 25 : 5,
      sha256: crypto.createHash('sha256').update(`${product.id}:${version.trim()}:${Date.now()}`).digest('hex'),
      signedByCert: product.installerPublisherCert,
      errorRatePercent: 0,
      crashCount: 0,
      releaseNotes: releaseNotes?.trim() || 'Security and stability maintenance build.',
      createdAt: new Date().toISOString(),
    };
    state.releases.unshift(release);
    if (stage === 'GA') {
      product.latestVersion = release.version;
      product.installerSha256 = release.sha256;
    }
    appendAuditLog(state, {
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.adminRole,
      action: 'RELEASE_PUBLISHED',
      targetType: 'RELEASE',
      targetId: release.id,
      summary: `Created signed release ${product.name} v${release.version} in ${stage} (${installPolicy}).`,
    });
    saveState(state);
    res.status(201).json({ release });
  },
);

adminCatalogRoutes.patch(
  '/api/v1/admin/releases/:releaseId',
  requireAuth,
  requireAdminPermission('releases:publish'),
  (req: AuthedRequest, res) => {
    const state = getState();
    const actor = resolveAdminActor(req)!;
    const rel = state.releases.find((r) => r.id === req.params.releaseId);
    if (!rel) {
      res.status(404).json({ error: 'Release not found.' });
      return;
    }
    const { stage, installPolicy, rolloutPercent } = req.body as {
      stage?: ReleaseStage;
      installPolicy?: UpdateInstallPolicy;
      rolloutPercent?: number;
    };
    const validStages: ReleaseStage[] = ['DEVELOPMENT', 'INTERNAL_TESTING', 'BETA', 'STAGED_ROLLOUT', 'GA', 'ROLLED_BACK'];
    const validPolicies: UpdateInstallPolicy[] = ['MANUAL_APPROVAL', 'SCHEDULED', 'AUTOMATIC'];
    if (stage !== undefined && !validStages.includes(stage)) {
      res.status(400).json({ error: 'Invalid release stage.' });
      return;
    }
    if (installPolicy !== undefined && !validPolicies.includes(installPolicy)) {
      res.status(400).json({ error: 'Invalid install policy.' });
      return;
    }
    if (stage) {
      rel.stage = stage;
      if (rolloutPercent === undefined) {
        if (stage === 'GA') rel.rolloutPercent = 100;
        else if (stage === 'STAGED_ROLLOUT') rel.rolloutPercent = 25;
        else if (stage === 'ROLLED_BACK') rel.rolloutPercent = 0;
        else if (rel.rolloutPercent === 100 || rel.rolloutPercent === 0) rel.rolloutPercent = 5;
      }
      if (stage === 'GA') {
        const product = state.products.find((p) => p.id === rel.productId);
        if (product) {
          product.latestVersion = rel.version;
          product.installerSha256 = rel.sha256;
          if (rel.installerFileName && rel.installerStoredName) {
            product.installerFileName = rel.installerFileName;
            product.installerStoredName = rel.installerStoredName;
            if (rel.installerSizeMb) product.installerSizeMb = rel.installerSizeMb;
          }
        }
      }
    }
    if (installPolicy) rel.installPolicy = installPolicy;
    if (rolloutPercent !== undefined) {
      const pct = Number(rolloutPercent);
      if (Number.isFinite(pct)) {
        rel.rolloutPercent = Math.max(0, Math.min(100, pct));
      }
    }

    appendAuditLog(state, {
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.adminRole,
      action: 'RELEASE_UPDATED',
      targetType: 'RELEASE',
      targetId: rel.id,
      summary: `Updated ${rel.productName} v${rel.version}: stage=${rel.stage}, rollout=${rel.rolloutPercent}%, policy=${rel.installPolicy}.`,
    });
    saveState(state);
    res.json({ release: rel });
  },
);

adminCatalogRoutes.post(
  '/api/v1/admin/releases/:releaseId/crash-report',
  requireAuth,
  requireAdminPermission('releases:publish'),
  (req: AuthedRequest, res) => {
    const state = getState();
    const actor = resolveAdminActor(req)!;
    const rel = state.releases.find((r) => r.id === req.params.releaseId);
    if (!rel) {
      res.status(404).json({ error: 'Release not found.' });
      return;
    }
    const { errorRatePercent, crashCount } = req.body as {
      errorRatePercent?: number;
      crashCount?: number;
    };
    const nextRate = errorRatePercent !== undefined ? Number(errorRatePercent) : rel.errorRatePercent + 3.2;
    const nextCrash = crashCount !== undefined ? Number(crashCount) : rel.crashCount + 18;
    if (!Number.isFinite(nextRate) || !Number.isFinite(nextCrash)) {
      res.status(400).json({ error: 'Invalid crash telemetry values.' });
      return;
    }
    rel.errorRatePercent = Math.max(0, Math.min(100, Math.round(nextRate * 100) / 100));
    rel.crashCount = Math.max(0, Math.floor(nextCrash));

    if (rel.errorRatePercent >= 1.5 || rel.crashCount >= 10) {
      state.securityAlerts.unshift({
        id: generateId('sec'),
        type: 'HIGH_CRASH_RATE',
        severity: rel.errorRatePercent >= 5 || rel.crashCount >= 25 ? 'CRITICAL' : 'HIGH',
        targetIdentifier: `${rel.productName} v${rel.version}`,
        surface: 'SYSTEM',
        summary: `High crash rate detected on ${rel.productName} v${rel.version} (${rel.errorRatePercent}% error rate, ${rel.crashCount} crashes). Consider one-click rollback.`,
        createdAt: new Date().toISOString(),
        acknowledged: false,
      });
    }

    appendAuditLog(state, {
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.adminRole,
      action: 'RELEASE_CRASH_TELEMETRY_RECORDED',
      targetType: 'RELEASE',
      targetId: rel.id,
      summary: `Recorded crash telemetry on ${rel.productName} v${rel.version}: ${rel.errorRatePercent}% (${rel.crashCount} crashes).`,
    });
    saveState(state);
    res.json({ release: rel });
  },
);

adminCatalogRoutes.post(
  '/api/v1/admin/releases/:releaseId/rollback',
  requireAuth,
  requireAdminPermission('releases:publish'),
  (req: AuthedRequest, res) => {
    const state = getState();
    const actor = resolveAdminActor(req)!;
    const rel = state.releases.find((r) => r.id === req.params.releaseId);
    if (!rel) {
      res.status(404).json({ error: 'Release not found.' });
      return;
    }
    if (rel.stage === 'ROLLED_BACK') {
      res.status(400).json({ error: `Release v${rel.version} is already rolled back.` });
      return;
    }

    const nowIso = new Date().toISOString();
    const product = state.products.find((p) => p.id === rel.productId);
    const fallbackRelease = state.releases.find(
      (r) => r.id !== rel.id && r.productId === rel.productId && (r.stage === 'GA' || r.stage === 'STAGED_ROLLOUT'),
    );
    const restoreVersion = fallbackRelease?.version || product?.minimumSupportedVersion || rel.version;

    rel.stage = 'ROLLED_BACK';
    rel.rolloutPercent = 0;
    rel.installPolicy = 'MANUAL_APPROVAL';
    rel.rolledBackAt = nowIso;
    rel.rolledBackToVersion = restoreVersion;

    if (fallbackRelease) {
      fallbackRelease.stage = 'GA';
      fallbackRelease.rolloutPercent = 100;
    }
    if (product && product.latestVersion === rel.version) {
      product.latestVersion = restoreVersion;
      if (fallbackRelease) {
        product.installerSha256 = fallbackRelease.sha256;
        if (fallbackRelease.installerFileName && fallbackRelease.installerStoredName) {
          product.installerFileName = fallbackRelease.installerFileName;
          product.installerStoredName = fallbackRelease.installerStoredName;
          if (fallbackRelease.installerSizeMb) {
            product.installerSizeMb = fallbackRelease.installerSizeMb;
          }
        } else {
          delete product.installerFileName;
          delete product.installerStoredName;
          delete product.installerUploadedAt;
          delete product.installerUploadedBy;
          product.installerSizeMb = 0;
        }
      } else {
        delete product.installerFileName;
        delete product.installerStoredName;
        delete product.installerUploadedAt;
        delete product.installerUploadedBy;
        product.installerSizeMb = 0;
        product.installerSha256 = crypto
          .createHash('sha256')
          .update(`${product.id}:${restoreVersion}`)
          .digest('hex');
      }
    }

    appendAuditLog(state, {
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.adminRole,
      action: 'RELEASE_ROLLED_BACK',
      targetType: 'RELEASE',
      targetId: rel.id,
      summary: `Rolled back ${rel.productName} from v${rel.version} (crashes: ${rel.crashCount}) to stable v${restoreVersion}.`,
    });
    saveState(state);
    res.json({ release: rel, restoredVersion: restoreVersion, product });
  },
);

adminCatalogRoutes.delete(
  '/api/v1/admin/releases/:releaseId',
  requireAuth,
  requireAdminPermission('releases:publish'),
  (req: AuthedRequest, res) => {
    const state = getState();
    const actor = resolveAdminActor(req)!;
    const idx = state.releases.findIndex((r) => r.id === req.params.releaseId);
    if (idx === -1) {
      res.status(404).json({ error: 'Release not found.' });
      return;
    }
    const [removed] = state.releases.splice(idx, 1);
    if (removed.installerStoredName) {
      unlinkInstallerIfUnreferenced(state, removed.installerStoredName);
    }
    appendAuditLog(state, {
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.adminRole,
      action: 'RELEASE_DELETED',
      targetType: 'RELEASE',
      targetId: removed.id,
      summary: `Deleted release ${removed.productName} v${removed.version}.`,
    });
    saveState(state);
    res.json({ deleted: true, releaseId: removed.id });
  },
);
