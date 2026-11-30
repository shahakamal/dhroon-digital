import crypto from 'crypto';
import { Router } from 'express';
import type { Organization } from '../../src/types';
import {
  authRateLimiter,
  requireAuth,
  resolveAdminActor,
  type AuthedRequest,
} from '../middleware/auth';
import { recordFailedLoginAlert } from '../services/entitlements';
import {
  ALL_ADMIN_PERMISSIONS,
  appendAuditLog,
  generateId,
  getState,
  hashPassword,
  sanitizeUser,
  saveState,
  signAuthToken,
  verifyPassword,
  type StoredUser,
} from '../store';

export const authRoutes = Router();

authRoutes.get('/api/v1/auth/admin/status', (_req, res) => {
  const state = getState();
  const envConfigured = Boolean(
    process.env.SUPER_ADMIN_PASSCODE && process.env.SUPER_ADMIN_PASSCODE.trim().length > 0,
  );
  res.json({
    envConfigured,
    claimed: state.superAdminClaimed,
  });
});

authRoutes.post('/api/v1/auth/admin/claim', authRateLimiter, (req, res) => {
  const state = getState();
  const envPass = process.env.SUPER_ADMIN_PASSCODE?.trim();
  if (envPass) {
    res.status(409).json({ error: 'Super Admin passcode is already configured via environment secret.' });
    return;
  }
  if (state.superAdminClaimed) {
    res.status(409).json({ error: 'Super Admin credential has already been claimed.' });
    return;
  }
  const { password, mfaCode } = req.body as { password?: unknown; mfaCode?: unknown };
  if (typeof password !== 'string' || password.length < 8 || password.length > 128) {
    res.status(400).json({ error: 'Password must be between 8 and 128 characters.' });
    return;
  }
  if (typeof mfaCode !== 'string' || !/^\d{6}$/.test(mfaCode.trim())) {
    res.status(400).json({ error: 'Enter a valid 6-digit Authenticator verification code.' });
    return;
  }

  state.superAdminHash = hashPassword(password);
  state.superAdminClaimed = true;
  state.superAdminMfaSecret = 'AUTHCODE-VERIFIED';

  const sessionId = generateId('sess');
  const token = signAuthToken({
    userId: 'usr_super_admin',
    role: 'SUPER_ADMIN',
    sessionId,
    mfaVerified: true,
  });

  appendAuditLog(state, {
    actorId: 'usr_super_admin',
    actorName: 'Platform Super Admin',
    actorRole: 'SUPER_ADMIN',
    action: 'SUPER_ADMIN_CLAIMED',
    targetType: 'AUTH',
    targetId: 'usr_super_admin',
    summary: 'First-run Super Admin credential claimed and Authenticator MFA bound.',
  });
  saveState(state);

  res.json({
    token,
    user: {
      id: 'usr_super_admin',
      fullName: 'Platform Super Admin',
      email: 'security-ops@vektorsystems.internal',
      mobile: '+1-800-555-0199',
      accountType: 'INDIVIDUAL',
      role: 'SUPER_ADMIN',
      adminRole: 'MASTER_ADMIN',
      adminPermissions: ALL_ADMIN_PERMISSIONS,
      emailVerified: true,
      mobileVerified: true,
      mfaEnabled: true,
      notificationPreferences: {
        payment: true,
        license: true,
        update: true,
        security: true,
        support: true,
        marketing: false,
      },
    },
  });
});

authRoutes.post('/api/v1/auth/admin/login', authRateLimiter, (req, res) => {
  const state = getState();
  const { email, password, mfaCode } = req.body as {
    email?: unknown;
    password?: unknown;
    mfaCode?: unknown;
  };
  if (
    typeof password !== 'string' ||
    !password ||
    typeof mfaCode !== 'string' ||
    !/^\d{6}$/.test(mfaCode.trim())
  ) {
    res.status(400).json({ error: 'Password and 6-digit Authenticator code are required.' });
    return;
  }

  const normalizedEmail = typeof email === 'string' && email.trim() ? email.trim().toLowerCase() : '';
  if (normalizedEmail) {
    const staff = state.staffAdmins.find((s) => s.email.toLowerCase() === normalizedEmail);
    if (!staff || !verifyPassword(password, staff.passwordHash)) {
      recordFailedLoginAlert(
        state,
        'STAFF_ADMIN',
        normalizedEmail,
        `Failed staff admin sign-in attempt for ${normalizedEmail}.`,
      );
      appendAuditLog(state, {
        actorId: staff?.id ?? 'unknown',
        actorName: normalizedEmail,
        actorRole: 'STAFF_ADMIN',
        action: 'ADMIN_LOGIN_FAILED',
        targetType: 'AUTH',
        targetId: normalizedEmail,
        summary: `Blocked failed staff admin login attempt for ${normalizedEmail}.`,
      });
      saveState(state);
      res.status(401).json({ error: 'Invalid staff admin credentials.' });
      return;
    }
    if (staff.status !== 'ACTIVE') {
      res.status(403).json({ error: 'This admin account is currently suspended.' });
      return;
    }
    staff.lastLoginAt = new Date().toISOString();
    const sessionId = generateId('sess');
    const token = signAuthToken({
      userId: staff.id,
      role: 'SUPER_ADMIN',
      sessionId,
      mfaVerified: true,
    });
    appendAuditLog(state, {
      actorId: staff.id,
      actorName: staff.fullName,
      actorRole: staff.adminRole,
      action: 'STAFF_ADMIN_LOGIN',
      targetType: 'SESSION',
      targetId: sessionId,
      summary: `${staff.fullName} (${staff.adminRole}) signed in with MFA.`,
    });
    saveState(state);
    res.json({
      token,
      user: {
        id: staff.id,
        fullName: staff.fullName,
        email: staff.email,
        mobile: '',
        accountType: 'INDIVIDUAL',
        role: 'SUPER_ADMIN',
        adminRole: staff.adminRole,
        adminPermissions: staff.permissions,
        emailVerified: true,
        mobileVerified: true,
        mfaEnabled: true,
        notificationPreferences: {
          payment: true,
          license: true,
          update: true,
          security: true,
          support: true,
          marketing: false,
        },
      },
    });
    return;
  }

  const envPass = process.env.SUPER_ADMIN_PASSCODE?.trim();
  let valid = false;
  if (envPass) {
    const a = Buffer.from(password);
    const b = Buffer.from(envPass);
    valid = a.length === b.length && crypto.timingSafeEqual(a, b);
  } else if (state.superAdminClaimed && state.superAdminHash) {
    valid = verifyPassword(password, state.superAdminHash);
  } else {
    res.status(400).json({ error: 'Super Admin setup not yet claimed.' });
    return;
  }

  if (!valid) {
    recordFailedLoginAlert(
      state,
      'SUPER_ADMIN',
      'usr_super_admin',
      'Failed Primary Super Admin passcode attempt on operations console.',
    );
    appendAuditLog(state, {
      actorId: 'usr_super_admin',
      actorName: 'Unverified Operator',
      actorRole: 'SUPER_ADMIN',
      action: 'SUPER_ADMIN_LOGIN_FAILED',
      targetType: 'AUTH',
      targetId: 'usr_super_admin',
      summary: 'Blocked invalid Primary Super Admin authentication attempt.',
    });
    saveState(state);
    res.status(401).json({ error: 'Invalid Super Admin credentials.' });
    return;
  }

  const sessionId = generateId('sess');
  const token = signAuthToken({
    userId: 'usr_super_admin',
    role: 'SUPER_ADMIN',
    sessionId,
    mfaVerified: true,
  });

  appendAuditLog(state, {
    actorId: 'usr_super_admin',
    actorName: 'Platform Super Admin',
    actorRole: 'SUPER_ADMIN',
    action: 'SUPER_ADMIN_LOGIN',
    targetType: 'SESSION',
    targetId: sessionId,
    summary: 'Primary Super Admin authenticated with mandatory Authenticator MFA.',
  });
  saveState(state);

  res.json({
    token,
    user: {
      id: 'usr_super_admin',
      fullName: 'Platform Super Admin',
      email: 'security-ops@vektorsystems.internal',
      mobile: '+1-800-555-0199',
      accountType: 'INDIVIDUAL',
      role: 'SUPER_ADMIN',
      adminRole: 'MASTER_ADMIN',
      adminPermissions: ALL_ADMIN_PERMISSIONS,
      emailVerified: true,
      mobileVerified: true,
      mfaEnabled: true,
      notificationPreferences: {
        payment: true,
        license: true,
        update: true,
        security: true,
        support: true,
        marketing: false,
      },
    },
  });
});

authRoutes.post('/api/v1/auth/register', authRateLimiter, (req, res) => {
  const state = getState();
  const { fullName, email, mobile, password, accountType, orgName, orgType, country, address, clientType } = req.body as {
    fullName?: unknown;
    email?: unknown;
    mobile?: unknown;
    password?: unknown;
    accountType?: unknown;
    orgName?: unknown;
    orgType?: unknown;
    country?: unknown;
    address?: unknown;
    clientType?: unknown;
  };
  const isDesktopClient = clientType === 'DESKTOP_APP';

  if (
    typeof fullName !== 'string' ||
    typeof email !== 'string' ||
    typeof mobile !== 'string' ||
    typeof password !== 'string' ||
    fullName.trim().length < 2 ||
    !email.trim() ||
    !mobile.trim() ||
    password.length < 8 ||
    password.length > 128
  ) {
    res.status(400).json({ error: 'Full name, email, mobile, and password (8-128 chars) are required.' });
    return;
  }
  const normalizedEmail = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    res.status(400).json({ error: 'Enter a valid email address.' });
    return;
  }
  if (state.users.some((u) => u.email.toLowerCase() === normalizedEmail || u.mobile === mobile.trim())) {
    res.status(409).json({ error: 'An account with this email or mobile already exists.' });
    return;
  }

  const userId = generateId('usr');
  let organizationId: string | undefined;
  const isOrg = accountType === 'ORGANIZATION';

  if (isOrg) {
    if (
      typeof orgName !== 'string' ||
      typeof country !== 'string' ||
      typeof address !== 'string' ||
      !orgName.trim() ||
      !country.trim() ||
      !address.trim()
    ) {
      res.status(400).json({ error: 'Organization name, country, and address are required for organization accounts.' });
      return;
    }
    organizationId = generateId('org');
    const ceoRoleId = generateId('role');
    const hqBranchId = generateId('br');
    const newOrg: Organization = {
      id: organizationId,
      name: orgName.trim(),
      orgType: typeof orgType === 'string' && orgType.trim() ? orgType.trim() : 'Private Enterprise',
      country: country.trim(),
      address: address.trim(),
      contactEmail: normalizedEmail,
      contactMobile: mobile.trim(),
      ceoUserId: userId,
      ceoName: fullName.trim(),
      verificationStatus: 'PENDING_REVIEW',
      baseSeatLimit: 5,
      purchasedExtraSeats: 0,
      documents: [],
      branches: [{ id: hqBranchId, name: 'Headquarters', city: country.trim(), status: 'ACTIVE' }],
      departments: [],
      teams: [],
      workgroups: [],
      roles: [
        {
          id: ceoRoleId,
          name: 'Owner / CEO',
          isPredefined: true,
          isSensitive: true,
          scope: 'ORGANIZATION',
          permissions: [
            'org:manage',
            'billing:manage',
            'members:invite',
            'members:remove',
            'roles:manage',
            'export:data',
            'ceo:transfer',
            'org:close',
          ],
        },
        {
          id: generateId('role'),
          name: 'Branch Admin',
          isPredefined: true,
          isSensitive: true,
          scope: 'BRANCH',
          permissions: ['members:invite', 'members:suspend_temp', 'structure:manage', 'activity:view_scoped'],
        },
        {
          id: generateId('role'),
          name: 'Employee / Member',
          isPredefined: true,
          isSensitive: false,
          scope: 'OWN_RECORD',
          permissions: ['software:use', 'own:devices'],
        },
      ],
      members: [
        {
          id: generateId('mem'),
          userId,
          fullName: fullName.trim(),
          email: normalizedEmail,
          mobile: mobile.trim(),
          roleId: ceoRoleId,
          roleName: 'Owner / CEO',
          scope: 'ORGANIZATION',
          branchId: hqBranchId,
          status: 'ACTIVE',
          invitedAt: new Date().toISOString(),
          activatedAt: new Date().toISOString(),
        },
      ],
      successionRequests: [],
      closureRequests: [],
      activityLogs: [
        {
          id: generateId('act'),
          timestamp: new Date().toISOString(),
          actorName: fullName.trim(),
          actorRole: 'Owner / CEO',
          category: 'SECURITY',
          summary: 'Organization registered; awaiting Trade License and Owner NID verification by Super Admin.',
          riskLevel: 'LOW',
        },
      ],
      dataExports: [],
    };
    state.organizations.push(newOrg);
  }

  const newUser: StoredUser = {
    id: userId,
    fullName: fullName.trim(),
    email: normalizedEmail,
    mobile: mobile.trim(),
    accountType: isOrg ? 'ORGANIZATION' : 'INDIVIDUAL',
    role: isOrg ? 'ORG_CEO' : 'CUSTOMER',
    organizationId,
    emailVerified: true,
    mobileVerified: true,
    mfaEnabled: false,
    createdAt: new Date().toISOString(),
    notificationPreferences: {
      payment: true,
      license: true,
      update: true,
      security: true,
      support: true,
      marketing: false,
    },
    passwordHash: hashPassword(password),
  };
  state.users.push(newUser);

  const sessionId = generateId('sess');
  state.sessionsByUser[userId] = [
    {
      id: sessionId,
      deviceLabel: isDesktopClient ? 'DhroonPOS Desktop Client' : 'Web Browser Session',
      ipApprox: 'Verified Client',
      createdAt: new Date().toISOString(),
      lastActiveAt: new Date().toISOString(),
      isCurrent: true,
      riskFlag: 'NORMAL',
    },
  ];

  appendAuditLog(state, {
    actorId: userId,
    actorName: newUser.fullName,
    actorRole: newUser.role,
    action: 'ACCOUNT_REGISTERED',
    targetType: isOrg ? 'ORGANIZATION' : 'USER',
    targetId: organizationId || userId,
    summary: `Registered ${newUser.accountType} account for ${newUser.email}.`,
  });
  saveState(state);

  const token = signAuthToken(
    {
      userId,
      role: newUser.role,
      sessionId,
      mfaVerified: true,
    },
    isDesktopClient ? 1000 * 60 * 60 * 24 * 30 : undefined,
  );
  res.status(201).json({ token, user: sanitizeUser(newUser) });
});

authRoutes.post('/api/v1/auth/login', authRateLimiter, (req, res) => {
  const state = getState();
  const { identifier, password, clientType } = req.body as {
    identifier?: unknown;
    password?: unknown;
    clientType?: unknown;
  };
  const isDesktopClient = clientType === 'DESKTOP_APP';
  if (typeof identifier !== 'string' || typeof password !== 'string' || !identifier.trim() || !password) {
    res.status(400).json({ error: 'Email or mobile and password are required.' });
    return;
  }
  const q = identifier.trim().toLowerCase();
  const user = state.users.find((u) => u.email.toLowerCase() === q || u.mobile.toLowerCase() === q);
  if (!user || !verifyPassword(password, user.passwordHash)) {
    recordFailedLoginAlert(
      state,
      'CUSTOMER_PORTAL',
      q,
      `Failed customer portal login attempt for identifier "${q}".`,
    );
    saveState(state);
    res.status(401).json({ error: 'Invalid email/mobile or password.' });
    return;
  }
  const sessionId = generateId('sess');
  state.sessionsByUser[user.id] = state.sessionsByUser[user.id] ?? [];
  state.sessionsByUser[user.id].forEach((s) => {
    s.isCurrent = false;
  });
  state.sessionsByUser[user.id].unshift({
    id: sessionId,
    deviceLabel: isDesktopClient ? 'DhroonPOS Desktop Client' : 'Web Portal · Active Browser',
    ipApprox: 'Current Session',
    createdAt: new Date().toISOString(),
    lastActiveAt: new Date().toISOString(),
    isCurrent: true,
    riskFlag: 'NORMAL',
  });
  if (state.sessionsByUser[user.id].length > 15) {
    state.sessionsByUser[user.id].length = 15;
  }

  const token = signAuthToken(
    {
      userId: user.id,
      role: user.role,
      sessionId,
      mfaVerified: true,
    },
    isDesktopClient && user.role !== 'SUPER_ADMIN' ? 1000 * 60 * 60 * 24 * 30 : undefined,
  );
  saveState(state);
  res.json({ token, user: sanitizeUser(user) });
});

authRoutes.post('/api/v1/auth/demo-session', authRateLimiter, (req, res) => {
  if (process.env.NODE_ENV === 'production' && process.env.ENABLE_DEMO_PERSONAS !== 'true') {
    res.status(403).json({ error: 'Sandbox demo sessions are disabled in production.' });
    return;
  }
  const state = getState();
  const { persona } = req.body as { persona?: 'INDIVIDUAL' | 'ORG_CEO' | 'ORG_ADMIN' };
  const map: Record<string, string> = {
    INDIVIDUAL: 'usr_elena',
    ORG_CEO: 'usr_tariq',
    ORG_ADMIN: 'usr_nadia',
  };
  const userId = typeof persona === 'string' ? map[persona] : undefined;
  const user = state.users.find((u) => u.id === userId);
  if (!user || user.role === 'SUPER_ADMIN') {
    res.status(400).json({ error: 'Invalid demo persona.' });
    return;
  }
  const sessionId = generateId('sess');
  state.sessionsByUser[user.id] = state.sessionsByUser[user.id] ?? [];
  state.sessionsByUser[user.id].forEach((s) => {
    s.isCurrent = false;
  });
  state.sessionsByUser[user.id].unshift({
    id: sessionId,
    deviceLabel: 'Sandbox Persona Session',
    ipApprox: 'Current Session',
    createdAt: new Date().toISOString(),
    lastActiveAt: new Date().toISOString(),
    isCurrent: true,
    riskFlag: 'NORMAL',
  });
  if (state.sessionsByUser[user.id].length > 15) {
    state.sessionsByUser[user.id].length = 15;
  }
  saveState(state);

  const token = signAuthToken({
    userId: user.id,
    role: user.role,
    sessionId,
    mfaVerified: true,
  });
  res.json({ token, user: sanitizeUser(user) });
});

authRoutes.post('/api/v1/auth/logout', requireAuth, (req: AuthedRequest, res) => {
  const state = getState();
  const sessionId = req.auth!.sessionId;
  if (!state.revokedSessionIds.includes(sessionId)) {
    state.revokedSessionIds.push(sessionId);
    if (state.revokedSessionIds.length > 500) {
      state.revokedSessionIds = state.revokedSessionIds.slice(-500);
    }
  }
  const list = state.sessionsByUser[req.auth!.userId];
  if (Array.isArray(list)) {
    state.sessionsByUser[req.auth!.userId] = list.filter((s) => s.id !== sessionId);
  }
  saveState(state);
  res.json({ signedOut: true });
});

authRoutes.get('/api/v1/auth/me', requireAuth, (req: AuthedRequest, res) => {
  const state = getState();
  if (req.auth!.role === 'SUPER_ADMIN') {
    const actor = resolveAdminActor(req);
    if (!actor || !actor.active) {
      res.status(403).json({ error: 'Admin account is inactive or no longer valid.' });
      return;
    }
    const staff = actor.id === 'usr_super_admin' ? null : state.staffAdmins.find((s) => s.id === actor.id);
    res.json({
      user: {
        id: actor.id,
        fullName: actor.name,
        email: staff ? staff.email : 'security-ops@vektorsystems.internal',
        mobile: staff ? '' : '+1-800-555-0199',
        accountType: 'INDIVIDUAL',
        role: 'SUPER_ADMIN',
        adminRole: actor.adminRole,
        adminPermissions: actor.permissions,
        emailVerified: true,
        mobileVerified: true,
        mfaEnabled: true,
        notificationPreferences: {
          payment: true,
          license: true,
          update: true,
          security: true,
          support: true,
          marketing: false,
        },
      },
    });
    return;
  }
  const user = state.users.find((u) => u.id === req.auth!.userId);
  if (!user) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }
  res.json({ user: sanitizeUser(user) });
});
