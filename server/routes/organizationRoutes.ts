import { Router } from 'express';
import { hasActiveOrgAccess, requireAuth, type AuthedRequest } from '../middleware/auth';
import { appendAuditLog, generateId, getState, saveState } from '../store';

export const organizationRoutes = Router();

organizationRoutes.post('/api/v1/organizations/:id/branches', requireAuth, (req: AuthedRequest, res) => {
  const state = getState();
  const user = state.users.find((u) => u.id === req.auth!.userId);
  const org = state.organizations.find((o) => o.id === req.params.id);
  if (!user || !org || !hasActiveOrgAccess(org, user)) {
    res.status(403).json({ error: 'Organization access denied.' });
    return;
  }
  if (user.role !== 'ORG_CEO' && user.role !== 'ORG_ADMIN') {
    res.status(403).json({ error: 'Only CEO or delegated Admin can manage organization structure.' });
    return;
  }
  const { name, city } = req.body as { name?: unknown; city?: unknown };
  if (typeof name !== 'string' || typeof city !== 'string' || !name.trim() || !city.trim()) {
    res.status(400).json({ error: 'Branch name and city are required.' });
    return;
  }
  const branch = { id: generateId('br'), name: name.trim(), city: city.trim(), status: 'ACTIVE' as const };
  org.branches.push(branch);
  org.activityLogs.unshift({
    id: generateId('act'),
    timestamp: new Date().toISOString(),
    actorName: user.fullName,
    actorRole: user.role,
    category: 'STRUCTURE',
    summary: `Created branch ${branch.name} (${branch.city}).`,
    scopeBranchId: branch.id,
    riskLevel: 'LOW',
  });
  saveState(state);
  res.status(201).json({ branch, organization: org });
});

organizationRoutes.post('/api/v1/organizations/:id/departments', requireAuth, (req: AuthedRequest, res) => {
  const state = getState();
  const user = state.users.find((u) => u.id === req.auth!.userId);
  const org = state.organizations.find((o) => o.id === req.params.id);
  if (!user || !org || !hasActiveOrgAccess(org, user) || (user.role !== 'ORG_CEO' && user.role !== 'ORG_ADMIN')) {
    res.status(403).json({ error: 'Organization structure permission denied.' });
    return;
  }
  const { branchId, name } = req.body as { branchId?: unknown; name?: unknown };
  if (
    typeof branchId !== 'string' ||
    typeof name !== 'string' ||
    !name.trim() ||
    !org.branches.some((b) => b.id === branchId)
  ) {
    res.status(400).json({ error: 'Valid branch and department name are required.' });
    return;
  }
  const dept = { id: generateId('dept'), branchId, name: name.trim(), status: 'ACTIVE' as const };
  org.departments.push(dept);
  saveState(state);
  res.status(201).json({ department: dept, organization: org });
});

organizationRoutes.post('/api/v1/organizations/:id/teams', requireAuth, (req: AuthedRequest, res) => {
  const state = getState();
  const user = state.users.find((u) => u.id === req.auth!.userId);
  const org = state.organizations.find((o) => o.id === req.params.id);
  if (!user || !org || !hasActiveOrgAccess(org, user) || (user.role !== 'ORG_CEO' && user.role !== 'ORG_ADMIN')) {
    res.status(403).json({ error: 'Organization structure permission denied.' });
    return;
  }
  const { departmentId, name } = req.body as { departmentId?: unknown; name?: unknown };
  if (
    typeof departmentId !== 'string' ||
    typeof name !== 'string' ||
    !name.trim() ||
    !org.departments.some((d) => d.id === departmentId)
  ) {
    res.status(400).json({ error: 'Valid department and team name are required.' });
    return;
  }
  const team = { id: generateId('team'), departmentId, name: name.trim() };
  org.teams.push(team);
  saveState(state);
  res.status(201).json({ team, organization: org });
});

organizationRoutes.post('/api/v1/organizations/:id/documents', requireAuth, (req: AuthedRequest, res) => {
  const state = getState();
  const user = state.users.find((u) => u.id === req.auth!.userId);
  const org = state.organizations.find((o) => o.id === req.params.id);
  if (!user || !org || !hasActiveOrgAccess(org, user) || user.role !== 'ORG_CEO') {
    res.status(403).json({ error: 'Only the Organization CEO may submit verification documents.' });
    return;
  }
  const { docType, fileName } = req.body as {
    docType?: 'TRADE_LICENSE' | 'OWNER_NID' | 'BUSINESS_ADDRESS_PROOF';
    fileName?: unknown;
  };
  if (
    !docType ||
    !['TRADE_LICENSE', 'OWNER_NID', 'BUSINESS_ADDRESS_PROOF'].includes(docType) ||
    typeof fileName !== 'string' ||
    fileName.trim().length < 3
  ) {
    res.status(400).json({ error: 'Document type and reference file name are required.' });
    return;
  }
  const doc = {
    id: generateId('doc'),
    docType,
    fileName: fileName.trim().slice(0, 128),
    submittedAt: new Date().toISOString(),
    status: 'PENDING' as const,
  };
  org.documents.push(doc);
  org.verificationStatus = 'PENDING_REVIEW';
  saveState(state);
  res.status(201).json({ document: doc, organization: org });
});

organizationRoutes.post('/api/v1/organizations/:id/members/invite', requireAuth, (req: AuthedRequest, res) => {
  const state = getState();
  const user = state.users.find((u) => u.id === req.auth!.userId);
  const org = state.organizations.find((o) => o.id === req.params.id);
  if (!user || !org || !hasActiveOrgAccess(org, user) || (user.role !== 'ORG_CEO' && user.role !== 'ORG_ADMIN')) {
    res.status(403).json({ error: 'Only CEO or active permitted Admin may invite members.' });
    return;
  }
  const activeOrInvitedCount = org.members.filter((m) => m.status !== 'REMOVED').length;
  const totalSeatLimit = org.baseSeatLimit + org.purchasedExtraSeats;
  if (activeOrInvitedCount >= totalSeatLimit) {
    res.status(409).json({
      error: `Organization seat limit reached (${activeOrInvitedCount}/${totalSeatLimit}). Purchase additional seats first.`,
    });
    return;
  }

  const { fullName, email, mobile, roleId, branchId } = req.body as {
    fullName?: unknown;
    email?: unknown;
    mobile?: unknown;
    roleId?: unknown;
    branchId?: unknown;
  };
  const role = typeof roleId === 'string' ? org.roles.find((r) => r.id === roleId) : undefined;
  if (
    typeof fullName !== 'string' ||
    typeof email !== 'string' ||
    typeof mobile !== 'string' ||
    !fullName.trim() ||
    !email.trim() ||
    !mobile.trim() ||
    !role
  ) {
    res.status(400).json({ error: 'Full name, email, mobile, and role are required.' });
    return;
  }
  if (user.role !== 'ORG_CEO' && role.isSensitive) {
    res.status(403).json({ error: 'Delegated Admin cannot assign sensitive roles; CEO approval required.' });
    return;
  }
  const normalizedEmail = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    res.status(400).json({ error: 'Please enter a valid member email address.' });
    return;
  }
  const existingMember = org.members.find((m) => m.email.toLowerCase() === normalizedEmail);
  if (existingMember) {
    res.status(409).json({
      error:
        existingMember.status === 'REMOVED'
          ? 'This email belongs to a removed member. Use Reinvite on their row to restore access.'
          : 'A staff member with this email already exists in the organization.',
    });
    return;
  }
  const validBranch =
    typeof branchId === 'string' && org.branches.some((b) => b.id === branchId)
      ? branchId
      : org.branches[0]?.id;

  const member = {
    id: generateId('mem'),
    fullName: fullName.trim(),
    email: normalizedEmail,
    mobile: mobile.trim(),
    roleId: role.id,
    roleName: role.name,
    scope: role.scope,
    branchId: validBranch,
    status: 'INVITED' as const,
    invitedAt: new Date().toISOString(),
  };
  org.members.push(member);
  org.activityLogs.unshift({
    id: generateId('act'),
    timestamp: new Date().toISOString(),
    actorName: user.fullName,
    actorRole: user.role,
    category: 'MEMBER',
    summary: `Invited ${member.fullName} as ${role.name} (${role.scope} scope).`,
    scopeBranchId: member.branchId,
    riskLevel: role.isSensitive ? 'MEDIUM' : 'LOW',
  });
  appendAuditLog(state, {
    actorId: user.id,
    actorName: user.fullName,
    actorRole: user.role,
    action: 'ORG_MEMBER_INVITED',
    targetType: 'ORGANIZATION',
    targetId: org.id,
    summary: `Invited ${member.email} to ${org.name} with role ${role.name}.`,
  });
  saveState(state);
  res.status(201).json({ member, organization: org });
});

organizationRoutes.post('/api/v1/organizations/:id/members/:memberId/status', requireAuth, (req: AuthedRequest, res) => {
  const state = getState();
  const user = state.users.find((u) => u.id === req.auth!.userId);
  const org = state.organizations.find((o) => o.id === req.params.id);
  if (!user || !org || !hasActiveOrgAccess(org, user)) {
    res.status(403).json({ error: 'Organization access denied.' });
    return;
  }
  const member = org.members.find((m) => m.id === req.params.memberId);
  if (!member) {
    res.status(404).json({ error: 'Member not found.' });
    return;
  }
  if (member.userId === org.ceoUserId) {
    res.status(400).json({ error: 'CEO membership cannot be suspended or removed directly; use CEO Succession workflow.' });
    return;
  }
  const { action, reason } = req.body as {
    action?: 'ACTIVATE' | 'SUSPEND' | 'UNSUSPEND' | 'REMOVE' | 'REINVITE';
    reason?: string;
  };
  const role = org.roles.find((r) => r.id === member.roleId);
  const isSensitiveTarget = Boolean(role?.isSensitive);

  if (user.role !== 'ORG_CEO') {
    if (user.role !== 'ORG_ADMIN') {
      res.status(403).json({ error: 'Insufficient organization permissions.' });
      return;
    }
    if (isSensitiveTarget && (action === 'REMOVE' || action === 'SUSPEND' || action === 'REINVITE')) {
      res.status(403).json({ error: 'Removing, suspending, or reinviting sensitive roles requires CEO approval.' });
      return;
    }
    if (member.priorRemovalFlag && action === 'REINVITE') {
      res.status(403).json({ error: 'Rejoining previously removed or suspended member requires CEO approval.' });
      return;
    }
  }

  const beforeStatus = member.status;
  if (action === 'ACTIVATE' || action === 'UNSUSPEND') {
    member.status = 'ACTIVE';
    member.suspensionReason = undefined;
    member.activatedAt = member.activatedAt ?? new Date().toISOString();
  } else if (action === 'SUSPEND') {
    member.status = 'SUSPENDED';
    member.suspensionReason = reason?.trim() || 'Administrative temporary suspension';
    member.priorRemovalFlag = true;
  } else if (action === 'REMOVE') {
    member.status = 'REMOVED';
    member.priorRemovalFlag = true;
  } else if (action === 'REINVITE') {
    member.status = 'PENDING_VERIFICATION';
    member.invitedAt = new Date().toISOString();
  } else {
    res.status(400).json({ error: 'Invalid lifecycle action.' });
    return;
  }

  org.activityLogs.unshift({
    id: generateId('act'),
    timestamp: new Date().toISOString(),
    actorName: user.fullName,
    actorRole: user.role,
    category: 'MEMBER',
    summary: `Member ${member.fullName}: ${beforeStatus} → ${member.status}${action === 'REMOVE' ? ' (business data retained under Organization ownership)' : ''}.`,
    scopeBranchId: member.branchId,
    riskLevel: action === 'REMOVE' || action === 'SUSPEND' ? 'MEDIUM' : 'LOW',
  });
  appendAuditLog(state, {
    actorId: user.id,
    actorName: user.fullName,
    actorRole: user.role,
    action: `ORG_MEMBER_${action}`,
    targetType: 'ORG_MEMBER',
    targetId: member.id,
    summary: `${user.fullName} changed ${member.fullName} status from ${beforeStatus} to ${member.status}.`,
    beforeSnapshot: JSON.stringify({ status: beforeStatus }),
    afterSnapshot: JSON.stringify({ status: member.status }),
  });
  saveState(state);
  res.json({ member, organization: org });
});

organizationRoutes.post('/api/v1/organizations/:id/roles/:roleId/permissions', requireAuth, (req: AuthedRequest, res) => {
  const state = getState();
  const user = state.users.find((u) => u.id === req.auth!.userId);
  const org = state.organizations.find((o) => o.id === req.params.id);
  if (!user || !org || !hasActiveOrgAccess(org, user)) {
    res.status(403).json({ error: 'Organization access denied.' });
    return;
  }
  if (user.role !== 'ORG_CEO') {
    res.status(403).json({
      error: 'Permission escalation blocked: Delegated Admins cannot modify role permissions. Only the CEO can grant or revoke permissions.',
    });
    return;
  }
  const role = org.roles.find((r) => r.id === req.params.roleId);
  if (!role) {
    res.status(404).json({ error: 'Role not found.' });
    return;
  }
  const { permissions, scope } = req.body as { permissions?: unknown; scope?: unknown };
  if (
    !permissions ||
    !Array.isArray(permissions) ||
    !permissions.every((p) => typeof p === 'string' && p.trim().length > 0 && p.length <= 64)
  ) {
    res.status(400).json({ error: 'Valid permissions array is required.' });
    return;
  }
  const validScopes = ['ORGANIZATION', 'BRANCH', 'DEPARTMENT', 'TEAM', 'OWN_RECORD'] as const;
  if (scope !== undefined && (typeof scope !== 'string' || !validScopes.includes(scope as (typeof validScopes)[number]))) {
    res.status(400).json({ error: 'Invalid role scope.' });
    return;
  }
  const before = { permissions: role.permissions, scope: role.scope };
  role.permissions = permissions.map((p) => p.trim());
  if (typeof scope === 'string') {
    role.scope = scope as (typeof validScopes)[number];
  }

  appendAuditLog(state, {
    actorId: user.id,
    actorName: user.fullName,
    actorRole: user.role,
    action: 'ORG_ROLE_PERMISSIONS_UPDATED',
    targetType: 'ORG_ROLE',
    targetId: role.id,
    summary: `CEO updated permissions for role ${role.name} (${role.scope}).`,
    beforeSnapshot: JSON.stringify(before),
    afterSnapshot: JSON.stringify({ permissions: role.permissions, scope: role.scope }),
  });
  saveState(state);
  res.json({ role, organization: org });
});

organizationRoutes.post('/api/v1/organizations/:id/seats/purchase', requireAuth, (req: AuthedRequest, res) => {
  const state = getState();
  const user = state.users.find((u) => u.id === req.auth!.userId);
  const org = state.organizations.find((o) => o.id === req.params.id);
  if (!user || !org || !hasActiveOrgAccess(org, user) || user.role !== 'ORG_CEO') {
    res.status(403).json({ error: 'Only the active Organization CEO can purchase additional user seats.' });
    return;
  }
  const { extraSeats } = req.body as { extraSeats?: unknown };
  const seats = Number(extraSeats ?? 0);
  if (!Number.isInteger(seats) || seats < 1 || seats > 100) {
    res.status(400).json({ error: 'Specify between 1 and 100 additional seats.' });
    return;
  }
  org.purchasedExtraSeats += seats;
  org.activityLogs.unshift({
    id: generateId('act'),
    timestamp: new Date().toISOString(),
    actorName: user.fullName,
    actorRole: 'Owner / CEO',
    category: 'BILLING',
    summary: `Purchased ${seats} additional user seats (new seat cap: ${org.baseSeatLimit + org.purchasedExtraSeats}).`,
    riskLevel: 'LOW',
  });
  saveState(state);
  res.json({ organization: org });
});

organizationRoutes.post('/api/v1/organizations/:id/data-export', requireAuth, (req: AuthedRequest, res) => {
  const state = getState();
  const user = state.users.find((u) => u.id === req.auth!.userId);
  const org = state.organizations.find((o) => o.id === req.params.id);
  if (!user || !org || !hasActiveOrgAccess(org, user)) {
    res.status(403).json({ error: 'Organization access denied.' });
    return;
  }
  if (user.role !== 'ORG_CEO') {
    res.status(403).json({ error: 'Data export is restricted to the Organization CEO by default.' });
    return;
  }
  const { scope, reason, reauthConfirmed } = req.body as {
    scope?: unknown;
    reason?: unknown;
    reauthConfirmed?: unknown;
  };
  if (reauthConfirmed !== true || typeof reason !== 'string' || reason.trim().length < 5) {
    res.status(400).json({ error: 'Re-authentication confirmation and export reason are mandatory.' });
    return;
  }
  const exportRec = {
    id: generateId('exp'),
    requestedBy: `${user.fullName} (CEO)`,
    scope: typeof scope === 'string' && scope.trim() ? scope.trim().slice(0, 120) : 'Full Organization Data Snapshot',
    reason: reason.trim().slice(0, 400),
    reauthenticated: true,
    status: 'COMPLETED' as const,
    createdAt: new Date().toISOString(),
  };
  org.dataExports.unshift(exportRec);
  org.activityLogs.unshift({
    id: generateId('act'),
    timestamp: new Date().toISOString(),
    actorName: user.fullName,
    actorRole: 'Owner / CEO',
    category: 'EXPORT',
    summary: `Exported "${exportRec.scope}" — Reason: ${exportRec.reason}.`,
    riskLevel: 'MEDIUM',
  });
  appendAuditLog(state, {
    actorId: user.id,
    actorName: user.fullName,
    actorRole: user.role,
    action: 'ORG_DATA_EXPORTED',
    targetType: 'ORGANIZATION',
    targetId: org.id,
    summary: `CEO completed audited data export (${exportRec.scope}).`,
  });
  saveState(state);
  res.status(201).json({ exportRecord: exportRec, organization: org });
});

organizationRoutes.post('/api/v1/organizations/:id/succession', requireAuth, (req: AuthedRequest, res) => {
  const state = getState();
  const user = state.users.find((u) => u.id === req.auth!.userId);
  const org = state.organizations.find((o) => o.id === req.params.id);
  if (!user || !org || !hasActiveOrgAccess(org, user)) {
    res.status(403).json({ error: 'Organization access denied.' });
    return;
  }
  const { type, proposedNewCeoName, proposedNewCeoEmail, supportingDocRef, reason } = req.body as {
    type?: unknown;
    proposedNewCeoName?: unknown;
    proposedNewCeoEmail?: unknown;
    supportingDocRef?: unknown;
    reason?: unknown;
  };
  const reqType = type === 'EXCEPTIONAL_SUCCESSION' ? 'EXCEPTIONAL_SUCCESSION' : 'CEO_TRANSFER';
  if (reqType === 'CEO_TRANSFER' && user.role !== 'ORG_CEO') {
    res.status(403).json({ error: 'Only the current CEO may initiate a voluntary CEO Transfer.' });
    return;
  }
  if (
    typeof proposedNewCeoName !== 'string' ||
    typeof proposedNewCeoEmail !== 'string' ||
    typeof supportingDocRef !== 'string' ||
    typeof reason !== 'string' ||
    !proposedNewCeoName.trim() ||
    !proposedNewCeoEmail.trim() ||
    !supportingDocRef.trim() ||
    !reason.trim()
  ) {
    res.status(400).json({ error: 'Proposed CEO details, business document reference, and reason are required.' });
    return;
  }
  const reqObj = {
    id: generateId('succ'),
    type: reqType as 'CEO_TRANSFER' | 'EXCEPTIONAL_SUCCESSION',
    reason: reason.trim().slice(0, 500),
    proposedNewCeoName: proposedNewCeoName.trim().slice(0, 120),
    proposedNewCeoEmail: proposedNewCeoEmail.trim().toLowerCase().slice(0, 120),
    supportingDocRef: supportingDocRef.trim().slice(0, 120),
    status: 'PENDING_SUPER_ADMIN' as const,
    createdAt: new Date().toISOString(),
  };
  org.successionRequests.unshift(reqObj);
  appendAuditLog(state, {
    actorId: user.id,
    actorName: user.fullName,
    actorRole: user.role,
    action: 'CEO_SUCCESSION_REQUESTED',
    targetType: 'ORGANIZATION',
    targetId: org.id,
    summary: `Submitted ${reqObj.type} naming ${reqObj.proposedNewCeoName} (${reqObj.proposedNewCeoEmail}). Pending Super Admin approval.`,
  });
  saveState(state);
  res.status(201).json({ successionRequest: reqObj, organization: org });
});

organizationRoutes.post('/api/v1/organizations/:id/closure', requireAuth, (req: AuthedRequest, res) => {
  const state = getState();
  const user = state.users.find((u) => u.id === req.auth!.userId);
  const org = state.organizations.find((o) => o.id === req.params.id);
  if (!user || !org || !hasActiveOrgAccess(org, user) || user.role !== 'ORG_CEO') {
    res.status(403).json({ error: 'Only the active Organization CEO may initiate organization closure.' });
    return;
  }
  const { reason, exportWindowDays } = req.body as { reason?: unknown; exportWindowDays?: unknown };
  if (typeof reason !== 'string' || reason.trim().length < 8) {
    res.status(400).json({ error: 'A detailed closure reason is required.' });
    return;
  }
  const rawDays = Number(exportWindowDays ?? 30);
  const boundedDays = Number.isFinite(rawDays) && rawDays >= 1 && rawDays <= 365 ? Math.round(rawDays) : 30;
  const closure = {
    id: generateId('cls'),
    reason: reason.trim().slice(0, 500),
    exportWindowDays: boundedDays,
    outstandingPaymentsSettled: !state.orders.some(
      (o) => o.organizationId === org.id && o.status === 'PENDING_VERIFICATION',
    ),
    status: 'PENDING_SUPER_ADMIN' as const,
    createdAt: new Date().toISOString(),
  };
  org.closureRequests.unshift(closure);
  appendAuditLog(state, {
    actorId: user.id,
    actorName: user.fullName,
    actorRole: user.role,
    action: 'ORG_CLOSURE_REQUESTED',
    targetType: 'ORGANIZATION',
    targetId: org.id,
    summary: `CEO requested controlled closure with ${closure.exportWindowDays}-day data export window.`,
  });
  saveState(state);
  res.status(201).json({ closureRequest: closure, organization: org });
});
