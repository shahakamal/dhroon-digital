import crypto from 'crypto';
import { Router } from 'express';
import type {
  AdminPermission,
  AdminRole,
  HardwareTolerance,
  KnowledgeArticle,
} from '../../../src/types';
import {
  requireAdminPermission,
  requireAnyAdminPermission,
  requireAuth,
  requireSuperAdmin,
  resolveAdminActor,
  type AuthedRequest,
} from '../../middleware/auth';
import {
  ADMIN_ROLE_DEFAULTS,
  ALL_ADMIN_PERMISSIONS,
  appendAuditLog,
  generateId,
  getState,
  hashPassword,
  sanitizeStaffAdmin,
  sanitizeUser,
  saveState,
  verifyAuditChain,
  type StoredStaffAdmin,
} from '../../store';

export const adminGovernanceRoutes = Router();

// License & Device Governance
adminGovernanceRoutes.post(
  '/api/v1/admin/licenses/:licenseId/state',
  requireAuth,
  requireAdminPermission('licenses:control'),
  (req: AuthedRequest, res) => {
    const state = getState();
    const actor = resolveAdminActor(req)!;
    const lic = state.licenses.find((l) => l.id === req.params.licenseId);
    if (!lic) {
      res.status(404).json({ error: 'License not found.' });
      return;
    }
    const { status, reason } = req.body as { status?: 'ACTIVE' | 'SUSPENDED' | 'REVOKED'; reason?: string };
    if (!status || !['ACTIVE', 'SUSPENDED', 'REVOKED'].includes(status)) {
      res.status(400).json({ error: 'Invalid license status.' });
      return;
    }
    const prev = lic.status;
    lic.status = status;
    appendAuditLog(state, {
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.adminRole,
      action: 'LICENSE_STATE_CHANGED',
      targetType: 'LICENSE',
      targetId: lic.id,
      summary: `Changed ${lic.readableLicenseId} state from ${prev} to ${status}. Reason: ${reason || 'Admin policy action'}.`,
      beforeSnapshot: JSON.stringify({ status: prev }),
      afterSnapshot: JSON.stringify({ status }),
    });
    saveState(state);
    res.json({ license: lic });
  },
);

adminGovernanceRoutes.post(
  '/api/v1/admin/licenses/:licenseId/reset-replacements',
  requireAuth,
  requireAdminPermission('licenses:control'),
  (req: AuthedRequest, res) => {
    const state = getState();
    const actor = resolveAdminActor(req)!;
    const lic = state.licenses.find((l) => l.id === req.params.licenseId);
    if (!lic) {
      res.status(404).json({ error: 'License not found.' });
      return;
    }
    const prevUsed = lic.replacementsUsedThisQuarter;
    lic.replacementsUsedThisQuarter = 0;
    lic.lastReplacementAt = undefined;
    appendAuditLog(state, {
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.adminRole,
      action: 'LICENSE_REPLACEMENT_QUOTA_RESET',
      targetType: 'LICENSE',
      targetId: lic.id,
      summary: `Reset quarterly replacement quota for ${lic.readableLicenseId} (was ${prevUsed}/${lic.replacementLimitPerQuarter}).`,
      beforeSnapshot: JSON.stringify({ replacementsUsedThisQuarter: prevUsed }),
      afterSnapshot: JSON.stringify({ replacementsUsedThisQuarter: 0 }),
    });
    saveState(state);
    res.json({ license: lic });
  },
);

adminGovernanceRoutes.patch(
  '/api/v1/admin/licenses/:licenseId/tolerance',
  requireAuth,
  requireAdminPermission('licenses:control'),
  (req: AuthedRequest, res) => {
    const state = getState();
    const actor = resolveAdminActor(req)!;
    const lic = state.licenses.find((l) => l.id === req.params.licenseId);
    if (!lic) {
      res.status(404).json({ error: 'License not found.' });
      return;
    }
    const { hardwareChangeTolerance } = req.body as { hardwareChangeTolerance?: HardwareTolerance };
    if (!hardwareChangeTolerance || !['STRICT', 'MODERATE', 'FLEXIBLE'].includes(hardwareChangeTolerance)) {
      res.status(400).json({ error: 'Tolerance must be STRICT, MODERATE, or FLEXIBLE.' });
      return;
    }
    const prev = lic.hardwareChangeTolerance;
    lic.hardwareChangeTolerance = hardwareChangeTolerance;
    appendAuditLog(state, {
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.adminRole,
      action: 'LICENSE_TOLERANCE_UPDATED',
      targetType: 'LICENSE',
      targetId: lic.id,
      summary: `Updated hardware tolerance for ${lic.readableLicenseId} from ${prev} to ${hardwareChangeTolerance}.`,
      beforeSnapshot: JSON.stringify({ hardwareChangeTolerance: prev }),
      afterSnapshot: JSON.stringify({ hardwareChangeTolerance }),
    });
    saveState(state);
    res.json({ license: lic });
  },
);

adminGovernanceRoutes.post(
  '/api/v1/admin/licenses/:licenseId/devices/:deviceId/deactivate',
  requireAuth,
  requireAdminPermission('licenses:control'),
  (req: AuthedRequest, res) => {
    const state = getState();
    const actor = resolveAdminActor(req)!;
    const lic = state.licenses.find((l) => l.id === req.params.licenseId);
    if (!lic) {
      res.status(404).json({ error: 'License not found.' });
      return;
    }
    const device = lic.devices.find((d) => d.id === req.params.deviceId);
    if (!device) {
      res.status(404).json({ error: 'Bound workstation not found.' });
      return;
    }
    if (device.status === 'DEACTIVATED') {
      res.status(400).json({ error: 'Workstation is already deactivated.' });
      return;
    }
    device.status = 'DEACTIVATED';
    device.deactivatedAt = new Date().toISOString();
    appendAuditLog(state, {
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.adminRole,
      action: 'ADMIN_DEVICE_DEACTIVATED',
      targetType: 'LICENSE',
      targetId: lic.id,
      summary: `Deactivated workstation ${device.deviceName} (${device.deviceId}) on license ${lic.readableLicenseId}.`,
    });
    saveState(state);
    res.json({ license: lic });
  },
);

adminGovernanceRoutes.post(
  '/api/v1/admin/app-trials/:trialId/control',
  requireAuth,
  requireAdminPermission('licenses:control'),
  (req: AuthedRequest, res) => {
    const state = getState();
    const actor = resolveAdminActor(req)!;
    const trial = state.deviceTrials.find((t) => t.id === req.params.trialId);
    if (!trial) {
      res.status(404).json({ error: 'App client device record not found.' });
      return;
    }

    const { action, reason, extendDays } = req.body as {
      action?: unknown;
      reason?: unknown;
      extendDays?: unknown;
    };

    if (action !== 'LOCK' && action !== 'UNLOCK') {
      res.status(400).json({ error: 'Action must be LOCK or UNLOCK.' });
      return;
    }

    const prevStatus = trial.status;
    if (action === 'LOCK') {
      const cleanReason =
        typeof reason === 'string' && reason.trim()
          ? reason.trim().slice(0, 240)
          : `Payment required by ${actor.name}. Complete payment to reopen ${trial.productName}.`;
      trial.forceLockedByAdmin = true;
      trial.status = 'LOCKED_BY_ADMIN';
      trial.lockReason = cleanReason;
      appendAuditLog(state, {
        actorId: actor.id,
        actorName: actor.name,
        actorRole: actor.adminRole,
        action: 'APP_TRIAL_FORCE_LOCKED',
        targetType: 'DEVICE_TRIAL',
        targetId: trial.id,
        summary: `Triggered payment popup & workspace lock on ${trial.productName} (${trial.deviceName} / ${trial.machineId}).`,
        beforeSnapshot: JSON.stringify({ status: prevStatus }),
        afterSnapshot: JSON.stringify({ status: trial.status, forceLockedByAdmin: true }),
      });
    } else {
      const daysToAdd =
        typeof extendDays === 'number' && Number.isFinite(extendDays) && extendDays > 0
          ? Math.min(90, Math.floor(extendDays))
          : 14;
      const baseMs = Math.max(Date.now(), Date.parse(trial.expiresAt) || Date.now());
      if (Date.parse(trial.expiresAt) <= Date.now() || (typeof extendDays === 'number' && extendDays > 0)) {
        trial.expiresAt = new Date(baseMs + daysToAdd * 86400_000).toISOString();
      }
      trial.forceLockedByAdmin = false;
      trial.lockReason = undefined;
      trial.status = trial.linkedLicenseId ? 'PAID_CONVERTED' : 'TRIAL_ACTIVE';
      appendAuditLog(state, {
        actorId: actor.id,
        actorName: actor.name,
        actorRole: actor.adminRole,
        action: 'APP_TRIAL_UNLOCKED',
        targetType: 'DEVICE_TRIAL',
        targetId: trial.id,
        summary: `Unlocked ${trial.productName} on ${trial.deviceName} (${trial.machineId}) with +${daysToAdd}d active window.`,
        beforeSnapshot: JSON.stringify({ status: prevStatus }),
        afterSnapshot: JSON.stringify({ status: trial.status, expiresAt: trial.expiresAt }),
      });
    }

    saveState(state);
    res.json({ deviceTrial: trial });
  },
);

// Organization Verification, CEO Succession & Closure
adminGovernanceRoutes.post(
  '/api/v1/admin/organizations/:orgId/verify',
  requireAuth,
  requireAdminPermission('orgs:verify'),
  (req: AuthedRequest, res) => {
    const state = getState();
    const actor = resolveAdminActor(req)!;
    const org = state.organizations.find((o) => o.id === req.params.orgId);
    if (!org) {
      res.status(404).json({ error: 'Organization not found.' });
      return;
    }
    const { decision } = req.body as { decision?: 'VERIFIED' | 'REJECTED' };
    if (!decision || !['VERIFIED', 'REJECTED'].includes(decision)) {
      res.status(400).json({ error: 'Invalid verification decision.' });
      return;
    }
    org.verificationStatus = decision;
    appendAuditLog(state, {
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.adminRole,
      action: 'ORG_VERIFICATION_DECISION',
      targetType: 'ORGANIZATION',
      targetId: org.id,
      summary: `${actor.name} marked ${org.name} verification as ${decision}.`,
    });
    saveState(state);
    res.json({ organization: org });
  },
);

adminGovernanceRoutes.post(
  '/api/v1/admin/organizations/:orgId/succession/:reqId/decision',
  requireAuth,
  requireAdminPermission('orgs:verify'),
  (req: AuthedRequest, res) => {
    const state = getState();
    const actor = resolveAdminActor(req)!;
    const org = state.organizations.find((o) => o.id === req.params.orgId);
    const succ = org?.successionRequests.find((s) => s.id === req.params.reqId);
    if (!org || !succ || succ.status !== 'PENDING_SUPER_ADMIN') {
      res.status(404).json({ error: 'Pending succession request not found.' });
      return;
    }
    const { decision } = req.body as { decision?: 'APPROVED' | 'REJECTED' };
    if (!decision || !['APPROVED', 'REJECTED'].includes(decision)) {
      res.status(400).json({ error: 'Invalid decision.' });
      return;
    }
    succ.status = decision;
    succ.reviewedBy = actor.name;
    succ.reviewedAt = new Date().toISOString();

    if (decision === 'APPROVED') {
      const prevCeo = org.ceoName;
      org.ceoName = succ.proposedNewCeoName;
      org.contactEmail = succ.proposedNewCeoEmail;
      appendAuditLog(state, {
        actorId: actor.id,
        actorName: actor.name,
        actorRole: actor.adminRole,
        action: 'CEO_SUCCESSION_APPROVED',
        targetType: 'ORGANIZATION',
        targetId: org.id,
        summary: `Transferred sole CEO authority of ${org.name} from ${prevCeo} to ${succ.proposedNewCeoName}.`,
      });
    } else {
      appendAuditLog(state, {
        actorId: actor.id,
        actorName: actor.name,
        actorRole: actor.adminRole,
        action: 'CEO_SUCCESSION_REJECTED',
        targetType: 'ORGANIZATION',
        targetId: org.id,
        summary: `Rejected CEO succession request ${succ.id} for ${org.name}.`,
      });
    }
    saveState(state);
    res.json({ organization: org, successionRequest: succ });
  },
);

adminGovernanceRoutes.post(
  '/api/v1/admin/organizations/:orgId/closure/:closureId/decision',
  requireAuth,
  requireAdminPermission('orgs:verify'),
  (req: AuthedRequest, res) => {
    const state = getState();
    const actor = resolveAdminActor(req)!;
    const org = state.organizations.find((o) => o.id === req.params.orgId);
    const closure = org?.closureRequests.find((c) => c.id === req.params.closureId);
    if (!org || !closure || closure.status !== 'PENDING_SUPER_ADMIN') {
      res.status(404).json({ error: 'Pending closure request not found.' });
      return;
    }
    const { decision } = req.body as { decision?: 'APPROVED' | 'REJECTED' };
    if (!decision || !['APPROVED', 'REJECTED'].includes(decision)) {
      res.status(400).json({ error: 'Invalid decision.' });
      return;
    }
    closure.status = decision;
    closure.reviewedBy = actor.name;
    appendAuditLog(state, {
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.adminRole,
      action: `ORG_CLOSURE_${decision}`,
      targetType: 'ORGANIZATION',
      targetId: org.id,
      summary: `${actor.name} ${decision.toLowerCase()} controlled closure for ${org.name}.`,
    });
    saveState(state);
    res.json({ organization: org, closureRequest: closure });
  },
);

// Staff Admin RBAC Team
adminGovernanceRoutes.post(
  '/api/v1/admin/staff',
  requireAuth,
  requireAdminPermission('admins:manage'),
  (req: AuthedRequest, res) => {
    const state = getState();
    const actor = resolveAdminActor(req)!;
    const { fullName, email, password, adminRole, permissions } = req.body as {
      fullName?: string;
      email?: string;
      password?: string;
      adminRole?: AdminRole;
      permissions?: AdminPermission[];
    };

    if (!fullName || fullName.trim().length < 2 || !email || !password || password.length < 8) {
      res.status(400).json({ error: 'Full name, valid email, and password (8+ chars) are required.' });
      return;
    }
    const normalizedEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      res.status(400).json({ error: 'Enter a valid email address.' });
      return;
    }
    if (state.staffAdmins.some((s) => s.email.toLowerCase() === normalizedEmail)) {
      res.status(409).json({ error: 'An admin with this email already exists.' });
      return;
    }
    const validRole: AdminRole =
      adminRole && ['MASTER_ADMIN', 'FINANCE_AUDITOR', 'SUPPORT_AGENT', 'RELEASE_MANAGER'].includes(adminRole)
        ? adminRole
        : 'SUPPORT_AGENT';

    const assignedPermissions: AdminPermission[] =
      Array.isArray(permissions) && permissions.length > 0
        ? permissions.filter((p): p is AdminPermission => ALL_ADMIN_PERMISSIONS.includes(p))
        : [...ADMIN_ROLE_DEFAULTS[validRole]];

    const newAdmin: StoredStaffAdmin = {
      id: generateId('adm'),
      fullName: fullName.trim(),
      email: normalizedEmail,
      adminRole: validRole,
      permissions: assignedPermissions,
      status: 'ACTIVE',
      createdAt: new Date().toISOString(),
      passwordHash: hashPassword(password),
    };
    state.staffAdmins.unshift(newAdmin);
    appendAuditLog(state, {
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.adminRole,
      action: 'STAFF_ADMIN_CREATED',
      targetType: 'STAFF_ADMIN',
      targetId: newAdmin.id,
      summary: `Created staff admin ${newAdmin.fullName} (${newAdmin.email}) with role ${newAdmin.adminRole}.`,
    });
    saveState(state);
    res.status(201).json({ staffAdmin: sanitizeStaffAdmin(newAdmin) });
  },
);

adminGovernanceRoutes.patch(
  '/api/v1/admin/staff/:staffId',
  requireAuth,
  requireAdminPermission('admins:manage'),
  (req: AuthedRequest, res) => {
    const state = getState();
    const actor = resolveAdminActor(req)!;
    const staff = state.staffAdmins.find((s) => s.id === req.params.staffId);
    if (!staff) {
      res.status(404).json({ error: 'Staff admin not found.' });
      return;
    }
    if (staff.id === actor.id) {
      res.status(400).json({ error: 'You cannot suspend or modify your own admin account.' });
      return;
    }
    const { status, adminRole, permissions } = req.body as {
      status?: 'ACTIVE' | 'SUSPENDED';
      adminRole?: AdminRole;
      permissions?: AdminPermission[];
    };
    if (status && ['ACTIVE', 'SUSPENDED'].includes(status)) {
      staff.status = status;
    }
    if (adminRole && ['MASTER_ADMIN', 'FINANCE_AUDITOR', 'SUPPORT_AGENT', 'RELEASE_MANAGER'].includes(adminRole)) {
      staff.adminRole = adminRole;
      if (!permissions) {
        staff.permissions = [...ADMIN_ROLE_DEFAULTS[adminRole]];
      }
    }
    if (Array.isArray(permissions)) {
      staff.permissions = permissions.filter((p): p is AdminPermission => ALL_ADMIN_PERMISSIONS.includes(p));
    }
    appendAuditLog(state, {
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.adminRole,
      action: 'STAFF_ADMIN_UPDATED',
      targetType: 'STAFF_ADMIN',
      targetId: staff.id,
      summary: `Updated ${staff.fullName}: role=${staff.adminRole}, status=${staff.status}.`,
    });
    saveState(state);
    res.json({ staffAdmin: sanitizeStaffAdmin(staff) });
  },
);

adminGovernanceRoutes.delete(
  '/api/v1/admin/staff/:staffId',
  requireAuth,
  requireAdminPermission('admins:manage'),
  (req: AuthedRequest, res) => {
    const state = getState();
    const actor = resolveAdminActor(req)!;
    const idx = state.staffAdmins.findIndex((s) => s.id === req.params.staffId);
    if (idx === -1) {
      res.status(404).json({ error: 'Staff admin not found.' });
      return;
    }
    if (state.staffAdmins[idx].id === actor.id) {
      res.status(400).json({ error: 'You cannot remove your own active admin session.' });
      return;
    }
    const [removed] = state.staffAdmins.splice(idx, 1);
    appendAuditLog(state, {
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.adminRole,
      action: 'STAFF_ADMIN_REMOVED',
      targetType: 'STAFF_ADMIN',
      targetId: removed.id,
      summary: `Removed staff admin ${removed.fullName} (${removed.email}).`,
    });
    saveState(state);
    res.json({ removedId: removed.id });
  },
);

// Public Banner & Knowledge Base FAQ
adminGovernanceRoutes.patch(
  '/api/v1/admin/banner',
  requireAuth,
  requireAdminPermission('system:settings'),
  (req: AuthedRequest, res) => {
    const state = getState();
    const actor = resolveAdminActor(req)!;
    const { enabled, tone, message } = req.body as {
      enabled?: boolean;
      tone?: 'INFO' | 'WARNING' | 'CRITICAL';
      message?: string;
    };
    const nextTone = tone && ['INFO', 'WARNING', 'CRITICAL'].includes(tone) ? tone : state.publicBanner.tone;
    state.publicBanner = {
      enabled: enabled !== undefined ? Boolean(enabled) : state.publicBanner.enabled,
      tone: nextTone,
      message: message !== undefined ? message.trim().slice(0, 280) : state.publicBanner.message,
      updatedAt: new Date().toISOString(),
    };
    appendAuditLog(state, {
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.adminRole,
      action: 'PUBLIC_BANNER_UPDATED',
      targetType: 'SYSTEM',
      targetId: 'public_banner',
      summary: `Updated public banner (${state.publicBanner.enabled ? state.publicBanner.tone : 'DISABLED'}): ${state.publicBanner.message}`,
    });
    saveState(state);
    res.json({ publicBanner: state.publicBanner });
  },
);

adminGovernanceRoutes.post(
  '/api/v1/admin/knowledge',
  requireAuth,
  requireAnyAdminPermission(['support:manage', 'catalog:manage']),
  (req: AuthedRequest, res) => {
    const state = getState();
    const actor = resolveAdminActor(req)!;
    const { title, category, productName, summary, steps, published } = req.body as {
      title?: string;
      category?: KnowledgeArticle['category'];
      productName?: string;
      summary?: string;
      steps?: string[];
      published?: boolean;
    };
    if (!title || title.trim().length < 4 || !summary || summary.trim().length < 8) {
      res.status(400).json({ error: 'Article title and summary are required.' });
      return;
    }
    const validCat: KnowledgeArticle['category'] =
      category && ['LICENSING', 'OFFLINE', 'BILLING', 'UPDATES', 'ORGANIZATION'].includes(category)
        ? category
        : 'LICENSING';
    const cleanSteps = Array.isArray(steps) ? steps.map((s) => s.trim()).filter(Boolean) : [];
    const article: KnowledgeArticle = {
      id: generateId('kb'),
      title: title.trim(),
      category: validCat,
      productName: productName?.trim() || undefined,
      summary: summary.trim(),
      steps: cleanSteps.length > 0 ? cleanSteps : [summary.trim()],
      published: published !== undefined ? Boolean(published) : true,
      updatedAt: new Date().toISOString(),
    };
    state.knowledgeBase.unshift(article);
    appendAuditLog(state, {
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.adminRole,
      action: 'KB_ARTICLE_CREATED',
      targetType: 'KNOWLEDGE_BASE',
      targetId: article.id,
      summary: `Created knowledge base article "${article.title}" (${article.category}).`,
    });
    saveState(state);
    res.status(201).json({ article });
  },
);

adminGovernanceRoutes.patch(
  '/api/v1/admin/knowledge/:articleId',
  requireAuth,
  requireAnyAdminPermission(['support:manage', 'catalog:manage']),
  (req: AuthedRequest, res) => {
    const state = getState();
    const actor = resolveAdminActor(req)!;
    const article = state.knowledgeBase.find((k) => k.id === req.params.articleId);
    if (!article) {
      res.status(404).json({ error: 'Knowledge base article not found.' });
      return;
    }
    const { published, title, summary } = req.body as {
      published?: boolean;
      title?: string;
      summary?: string;
    };
    if (published !== undefined) article.published = Boolean(published);
    if (title && title.trim()) article.title = title.trim();
    if (summary && summary.trim()) article.summary = summary.trim();
    article.updatedAt = new Date().toISOString();
    appendAuditLog(state, {
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.adminRole,
      action: 'KB_ARTICLE_UPDATED',
      targetType: 'KNOWLEDGE_BASE',
      targetId: article.id,
      summary: `Updated knowledge base article "${article.title}" (published=${article.published}).`,
    });
    saveState(state);
    res.json({ article });
  },
);

adminGovernanceRoutes.delete(
  '/api/v1/admin/knowledge/:articleId',
  requireAuth,
  requireAnyAdminPermission(['support:manage', 'catalog:manage']),
  (req: AuthedRequest, res) => {
    const state = getState();
    const actor = resolveAdminActor(req)!;
    const idx = state.knowledgeBase.findIndex((k) => k.id === req.params.articleId);
    if (idx === -1) {
      res.status(404).json({ error: 'Knowledge base article not found.' });
      return;
    }
    const [removed] = state.knowledgeBase.splice(idx, 1);
    appendAuditLog(state, {
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.adminRole,
      action: 'KB_ARTICLE_DELETED',
      targetType: 'KNOWLEDGE_BASE',
      targetId: removed.id,
      summary: `Deleted knowledge base article "${removed.title}".`,
    });
    saveState(state);
    res.json({ deleted: true });
  },
);

// Security Alerts, Audit Chain Verification, Backup, Maintenance & Domains
adminGovernanceRoutes.post(
  '/api/v1/admin/security-alerts/:alertId/acknowledge',
  requireAuth,
  requireAnyAdminPermission(['system:settings', 'admins:manage']),
  (req: AuthedRequest, res) => {
    const state = getState();
    const actor = resolveAdminActor(req)!;
    const alert = state.securityAlerts.find((a) => a.id === req.params.alertId);
    if (!alert) {
      res.status(404).json({ error: 'Security alert not found.' });
      return;
    }
    alert.acknowledged = true;
    alert.acknowledgedBy = actor.name;
    alert.acknowledgedAt = new Date().toISOString();
    appendAuditLog(state, {
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.adminRole,
      action: 'SECURITY_ALERT_ACKNOWLEDGED',
      targetType: 'SECURITY_ALERT',
      targetId: alert.id,
      summary: `Acknowledged ${alert.type} alert (${alert.targetIdentifier}).`,
    });
    saveState(state);
    res.json({ alert });
  },
);

adminGovernanceRoutes.post('/api/v1/admin/audit/verify', requireAuth, requireSuperAdmin, (req: AuthedRequest, res) => {
  const state = getState();
  const actor = resolveAdminActor(req)!;
  const verification = verifyAuditChain(state.auditLogs);
  if (!verification.valid) {
    state.securityAlerts.unshift({
      id: generateId('sec'),
      type: 'TAMPER_CHECK',
      severity: 'CRITICAL',
      targetIdentifier: `audit_seq_${verification.brokenAtSeq ?? 'unknown'}`,
      surface: 'SYSTEM',
      summary: `Tamper detection triggered: SHA-256 chain mismatch at entry #${verification.brokenAtSeq ?? 'unknown'}.`,
      createdAt: new Date().toISOString(),
      acknowledged: false,
    });
  } else {
    appendAuditLog(state, {
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.adminRole,
      action: 'AUDIT_CHAIN_VERIFIED',
      targetType: 'SYSTEM',
      targetId: 'audit_chain',
      summary: `Verified SHA-256 tamper-evident audit chain (${verification.checkedCount} entries intact).`,
    });
  }
  saveState(state);
  res.json({ verification });
});

adminGovernanceRoutes.get(
  '/api/v1/admin/backup/export',
  requireAuth,
  requireAdminPermission('system:settings'),
  (req: AuthedRequest, res) => {
    const state = getState();
    const actor = resolveAdminActor(req)!;
    const exportedAt = new Date().toISOString();
    state.backupConfig.lastExportedAt = exportedAt;
    state.backupConfig.lastExportedBy = actor.name;

    appendAuditLog(state, {
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.adminRole,
      action: 'AUTOMATED_BACKUP_EXPORTED',
      targetType: 'SYSTEM',
      targetId: 'platform_backup',
      summary: `Exported sanitized platform backup snapshot (password hashes and MFA secrets excluded).`,
    });
    saveState(state);

    const snapshot = {
      schemaVersion: '2026.1',
      exportedAt,
      exportedBy: actor.name,
      domainConfig: state.domainConfig,
      maintenance: state.maintenance,
      publicBanner: state.publicBanner,
      taxConfig: state.taxConfig,
      backupConfig: state.backupConfig,
      products: state.products,
      releases: state.releases,
      coupons: state.coupons,
      knowledgeBase: state.knowledgeBase,
      users: state.users.map(sanitizeUser),
      staffAdmins: state.staffAdmins.map(sanitizeStaffAdmin),
      organizations: state.organizations,
      orders: state.orders,
      subscriptions: state.subscriptions,
      licenses: state.licenses,
      refundRequests: state.refundRequests,
      supportTickets: state.supportTickets,
      recoveryRequests: state.recoveryRequests,
      securityAlerts: state.securityAlerts,
      auditLogs: state.auditLogs,
    };

    const payloadJson = JSON.stringify(snapshot, null, 2);
    const integrityHash = crypto.createHash('sha256').update(payloadJson).digest('hex');

    res.json({
      exportedAt,
      exportedBy: actor.name,
      integrityHash,
      snapshot,
    });
  },
);

adminGovernanceRoutes.patch(
  '/api/v1/admin/backup/config',
  requireAuth,
  requireAdminPermission('system:settings'),
  (req: AuthedRequest, res) => {
    const state = getState();
    const actor = resolveAdminActor(req)!;
    const { autoScheduleEnabled, intervalHours } = req.body as {
      autoScheduleEnabled?: boolean;
      intervalHours?: number;
    };
    if (autoScheduleEnabled !== undefined) {
      state.backupConfig.autoScheduleEnabled = Boolean(autoScheduleEnabled);
    }
    if (intervalHours !== undefined) {
      const hrs = Math.max(1, Math.min(720, Math.floor(Number(intervalHours))));
      state.backupConfig.intervalHours = hrs;
    }
    appendAuditLog(state, {
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.adminRole,
      action: 'BACKUP_SCHEDULE_UPDATED',
      targetType: 'SYSTEM',
      targetId: 'backup_config',
      summary: `Updated automated backup schedule: ${state.backupConfig.autoScheduleEnabled ? `Every ${state.backupConfig.intervalHours}h` : 'Disabled'}.`,
    });
    saveState(state);
    res.json({ backupConfig: state.backupConfig });
  },
);

adminGovernanceRoutes.patch(
  '/api/v1/admin/maintenance',
  requireAuth,
  requireAdminPermission('system:settings'),
  (req: AuthedRequest, res) => {
    const state = getState();
    const actor = resolveAdminActor(req)!;
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    state.maintenance = {
      website: typeof body.website === 'boolean' ? body.website : state.maintenance.website,
      customerDashboard:
        typeof body.customerDashboard === 'boolean' ? body.customerDashboard : state.maintenance.customerDashboard,
      licenseApi: typeof body.licenseApi === 'boolean' ? body.licenseApi : state.maintenance.licenseApi,
      updateServer: typeof body.updateServer === 'boolean' ? body.updateServer : state.maintenance.updateServer,
      noticeMessage:
        typeof body.noticeMessage === 'string'
          ? body.noticeMessage.trim().slice(0, 400)
          : state.maintenance.noticeMessage,
    };
    appendAuditLog(state, {
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.adminRole,
      action: 'MAINTENANCE_MODE_UPDATED',
      targetType: 'SYSTEM',
      targetId: 'maintenance',
      summary: `Updated maintenance flags: Website=${state.maintenance.website}, Dashboard=${state.maintenance.customerDashboard}, LicenseAPI=${state.maintenance.licenseApi}, UpdateServer=${state.maintenance.updateServer}.`,
    });
    saveState(state);
    res.json({ maintenance: state.maintenance });
  },
);

adminGovernanceRoutes.patch(
  '/api/v1/admin/domains',
  requireAuth,
  requireAdminPermission('system:settings'),
  (req: AuthedRequest, res) => {
    const state = getState();
    const actor = resolveAdminActor(req)!;
    const { primaryDomain, superAdminDomain } = req.body as {
      primaryDomain?: string;
      superAdminDomain?: string;
    };
    const hostRegex = /^[a-z0-9.-]+\.[a-z]{2,}$/i;
    const nextPrimary = primaryDomain?.trim().toLowerCase() ?? state.domainConfig.primaryDomain;
    const nextAdmin = superAdminDomain?.trim().toLowerCase() ?? state.domainConfig.superAdminDomain;
    if (!hostRegex.test(nextPrimary) || !hostRegex.test(nextAdmin) || nextPrimary === nextAdmin) {
      res.status(400).json({
        error: 'Provide valid distinct hostnames (e.g. dhroon.digital and superadmin.dhroon.digital).',
      });
      return;
    }
    const before = { ...state.domainConfig };
    state.domainConfig = {
      primaryDomain: nextPrimary,
      superAdminDomain: nextAdmin,
    };
    appendAuditLog(state, {
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.adminRole,
      action: 'DOMAIN_ROUTING_UPDATED',
      targetType: 'SYSTEM',
      targetId: 'domain_config',
      summary: `Updated domain routing: Store=${nextPrimary}, SuperAdmin=${nextAdmin}.`,
      beforeSnapshot: JSON.stringify(before),
      afterSnapshot: JSON.stringify(state.domainConfig),
    });
    saveState(state);
    res.json({ domainConfig: state.domainConfig });
  },
);
