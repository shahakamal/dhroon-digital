import crypto from 'crypto';
import express, { Router } from 'express';
import fs from 'fs';
import path from 'path';
import type {
  DiscountCoupon,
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

const ARTWORK_CHOICES = [
  '/src/assets/images/product_ledger_desktop_1795764161244.jpg',
  '/src/assets/images/product_cad_studio_1795764161392.jpg',
  '/src/assets/images/product_clinic_ops_1795764160941.jpg',
];

export const adminCatalogRoutes = Router();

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
    const slug = name
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    if (state.products.some((p) => p.slug === slug)) {
      res.status(409).json({ error: 'A software product with a similar name already exists.' });
      return;
    }

    const productId = generateId('prod');
    const ver = latestVersion?.trim() || '1.0.0';
    const cycle = initialPackage.billingCycle || 'ANNUAL';
    const billingType = cycle === 'ONCE' ? 'LIFETIME' : 'SUBSCRIPTION';
    const priceUsd = Math.max(1, Number(initialPackage.priceUsd ?? 99));
    const deviceLimit = Math.max(1, Number(initialPackage.deviceLimit ?? 2));
    const offlineGraceDays = Math.max(0, Number(initialPackage.offlineGraceDays ?? 14));
    const artIdx = Math.abs(Number(artworkIndex ?? state.products.length)) % ARTWORK_CHOICES.length;

    const firstPkg: SoftwarePackage = {
      id: generateId('pkg'),
      productId,
      name: initialPackage.name.trim(),
      targetAudience: initialPackage.targetAudience?.trim() || 'Windows Desktop Users',
      billingType,
      billingCycle: cycle,
      priceUsd,
      deviceLimit,
      userSeatLimit: Math.max(1, Number(initialPackage.userSeatLimit ?? 1)),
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
      trialEnabled: Boolean(trialEnabled),
      trialDays: Boolean(trialEnabled) ? Math.max(1, Number(trialDays ?? 14)) : 0,
      installerSizeMb: 96,
      installerSha256: crypto.createHash('sha256').update(`${productId}:${ver}`).digest('hex'),
      installerPublisherCert: 'CN=Vektor Desktop Systems Ltd, O=Vektor Systems, SHA256-EV',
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
    const { trialEnabled, trialDays, tagline, latestVersion, minimumSupportedVersion } = req.body as {
      trialEnabled?: boolean;
      trialDays?: number;
      tagline?: string;
      latestVersion?: string;
      minimumSupportedVersion?: string;
    };
    if (trialEnabled !== undefined) product.trialEnabled = Boolean(trialEnabled);
    if (trialDays !== undefined) product.trialDays = Math.max(0, Number(trialDays));
    if (tagline && tagline.trim()) product.tagline = tagline.trim();
    if (latestVersion && latestVersion.trim()) product.latestVersion = latestVersion.trim();
    if (minimumSupportedVersion && minimumSupportedVersion.trim()) {
      product.minimumSupportedVersion = minimumSupportedVersion.trim();
    }
    appendAuditLog(state, {
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.adminRole,
      action: 'PRODUCT_UPDATED',
      targetType: 'PRODUCT',
      targetId: product.id,
      summary: `Updated ${product.name} (trialEnabled=${product.trialEnabled}, trialDays=${product.trialDays}).`,
    });
    saveState(state);
    res.json({ product });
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
    const cycle = billingCycle || 'ANNUAL';
    const billingType = cycle === 'ONCE' ? 'LIFETIME' : 'SUBSCRIPTION';
    const limit = Math.max(1, Number(deviceLimit ?? 2));
    const grace = Math.max(0, Number(offlineGraceDays ?? 14));
    const pkg: SoftwarePackage = {
      id: generateId('pkg'),
      productId: product.id,
      name: name.trim(),
      targetAudience: targetAudience?.trim() || 'Windows Desktop Users',
      billingType,
      billingCycle: cycle,
      priceUsd: Math.max(1, Number(priceUsd ?? 99)),
      deviceLimit: limit,
      userSeatLimit: Math.max(1, Number(userSeatLimit ?? limit)),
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

// Chunked Software Application Installer Upload (up to 250 MB across Cloud Run proxy limit)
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
      res.status(400).json({ error: 'File size must be between 1 byte and 250 MB.' });
      return;
    }
    if (!Number.isInteger(chunksNum) || chunksNum < 1 || chunksNum > 200) {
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
    pendingChunkUploads.set(uploadId, {
      uploadId,
      productId: product.id,
      safeName: parsedFile.safeName,
      targetVersion,
      totalSize: sizeNum,
      totalChunks: chunksNum,
      receivedChunks: new Set<number>(),
      createdAtMs: Date.now(),
    });

    res.status(201).json({ uploadId, safeName: parsedFile.safeName });
  },
);

adminCatalogRoutes.post(
  '/api/v1/admin/products/:productId/installer/chunk',
  requireAuth,
  requireAnyAdminPermission(['catalog:manage', 'releases:publish']),
  express.raw({ type: '*/*', limit: '16mb' }),
  (req: AuthedRequest, res) => {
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
    fs.writeFileSync(chunkPath, req.body);
    session.receivedChunks.add(chunkIndex);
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
      const fd = fs.openSync(finalPath, 'w');
      try {
        for (let i = 0; i < session.totalChunks; i++) {
          const chunkPath = path.resolve(sessionDir, `chunk-${i}.part`);
          if (!chunkPath.startsWith(sessionDir + path.sep) || !fs.existsSync(chunkPath)) {
            throw new Error(`Missing chunk #${i}`);
          }
          const chunkBuf = fs.readFileSync(chunkPath);
          totalWritten += chunkBuf.length;
          if (totalWritten > MAX_INSTALLER_BYTES) {
            throw new Error('File exceeds 250 MB maximum size limit.');
          }
          fs.writeSync(fd, chunkBuf);
        }
      } finally {
        fs.closeSync(fd);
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

    if (prevStored && !state.releases.some((r) => r.installerStoredName === prevStored)) {
      const oldPath = resolveSafeInstallerPath(prevStored);
      if (oldPath && fs.existsSync(oldPath)) {
        try {
          fs.unlinkSync(oldPath);
        } catch {
          // Ignore cleanup failure
        }
      }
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
    if (!product || !version || !stage || !installPolicy) {
      res.status(400).json({ error: 'Product, version, stage, and install policy are required.' });
      return;
    }
    const release = {
      id: generateId('rel'),
      productId: product.id,
      productName: product.name,
      version: version.trim(),
      stage,
      installPolicy,
      rolloutPercent: stage === 'GA' ? 100 : stage === 'STAGED_ROLLOUT' ? 25 : 5,
      sha256: crypto.createHash('sha256').update(`${product.id}:${version}:${Date.now()}`).digest('hex'),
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
    if (stage) rel.stage = stage;
    if (installPolicy) rel.installPolicy = installPolicy;
    if (rolloutPercent !== undefined) rel.rolloutPercent = Math.max(0, Math.min(100, Number(rolloutPercent)));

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
    rel.errorRatePercent = Math.max(0, Math.min(100, Number(errorRatePercent ?? rel.errorRatePercent + 3.2)));
    rel.crashCount = Math.max(0, Math.floor(Number(crashCount ?? rel.crashCount + 18)));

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
        }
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
