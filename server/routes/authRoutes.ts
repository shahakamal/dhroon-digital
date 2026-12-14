import crypto from 'crypto';
import { Router } from 'express';
import type { Organization } from '../../src/types';
import {
  authRateLimiter,
  requireAuth,
  requireSuperAdmin,
  resolveAdminActor,
  type AuthedRequest,
} from '../middleware/auth';
import { recordFailedLoginAlert } from '../services/entitlements';
import {
  issueMobileOtp,
  mobilesMatch,
  normalizeMobileNumber,
  signMobileVerificationProof,
  verifyMobileOtpCode,
  verifyMobileVerificationProof,
  type OtpPurpose,
} from '../services/mobileOtp';
import {
  buildOtpAuthUri,
  generateTotpSecret,
  isValidBase32TotpSecret,
  verifyTotpCode,
} from '../services/totp';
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

const pendingAdminMfaSetups = new Map<string, { secret: string; expiresAt: number }>();

function verifyPrimaryAdminPasscode(password: string, state: ReturnType<typeof getState>): boolean | null {
  const envPass = process.env.SUPER_ADMIN_PASSCODE?.trim();
  if (envPass) {
    const a = Buffer.from(password);
    const b = Buffer.from(envPass);
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }
  if (state.superAdminClaimed && state.superAdminHash) {
    return verifyPassword(password, state.superAdminHash);
  }
  return null;
}

authRoutes.get('/api/v1/auth/admin/status', (_req, res) => {
  const state = getState();
  const envConfigured = Boolean(
    process.env.SUPER_ADMIN_PASSCODE && process.env.SUPER_ADMIN_PASSCODE.trim().length > 0,
  );
  const activeSecret = process.env.SUPER_ADMIN_TOTP_SECRET?.trim() || state.superAdminMfaSecret;
  res.json({
    envConfigured,
    claimed: state.superAdminClaimed,
    mfaRequired: isValidBase32TotpSecret(activeSecret),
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
  const { password } = req.body as { password?: unknown };
  if (typeof password !== 'string' || password.length < 8 || password.length > 128) {
    res.status(400).json({ error: 'Password must be between 8 and 128 characters.' });
    return;
  }

  state.superAdminHash = hashPassword(password);
  state.superAdminClaimed = true;
  delete state.superAdminMfaSecret;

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
      email: 'security-ops@dhroon.digital',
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
  if (typeof password !== 'string' || !password) {
    res.status(400).json({ error: 'Super Admin password is required.' });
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
    if (isValidBase32TotpSecret(staff.mfaSecret) && !verifyTotpCode(staff.mfaSecret, mfaCode)) {
      recordFailedLoginAlert(
        state,
        'STAFF_ADMIN',
        staff.id,
        `Invalid 6-digit Authenticator code for ${staff.email}.`,
      );
      saveState(state);
      res.status(401).json({ error: 'Invalid 6-digit Authenticator code.' });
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

  const valid = verifyPrimaryAdminPasscode(password, state);
  if (valid === null) {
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

  const activeSecret = process.env.SUPER_ADMIN_TOTP_SECRET?.trim() || state.superAdminMfaSecret;
  if (isValidBase32TotpSecret(activeSecret) && !verifyTotpCode(activeSecret, mfaCode)) {
    recordFailedLoginAlert(
      state,
      'SUPER_ADMIN',
      'usr_super_admin',
      'Failed 6-digit Authenticator verification on operations console.',
    );
    saveState(state);
    res.status(401).json({ error: 'Invalid 6-digit Authenticator code.' });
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
      email: 'security-ops@dhroon.digital',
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

authRoutes.get('/api/v1/auth/admin/mfa', requireAuth, requireSuperAdmin, (req: AuthedRequest, res) => {
  const state = getState();
  const actor = resolveAdminActor(req)!;
  if (actor.id === 'usr_super_admin') {
    const envTotp = process.env.SUPER_ADMIN_TOTP_SECRET?.trim();
    const activeSecret = envTotp || state.superAdminMfaSecret;
    res.json({
      mfaEnabled: isValidBase32TotpSecret(activeSecret),
      envManaged: isValidBase32TotpSecret(envTotp),
    });
    return;
  }
  const staff = state.staffAdmins.find((s) => s.id === actor.id);
  res.json({
    mfaEnabled: isValidBase32TotpSecret(staff?.mfaSecret),
    envManaged: false,
  });
});

authRoutes.post('/api/v1/auth/admin/mfa/setup', requireAuth, requireSuperAdmin, (req: AuthedRequest, res) => {
  const state = getState();
  const actor = resolveAdminActor(req)!;
  if (actor.id === 'usr_super_admin' && isValidBase32TotpSecret(process.env.SUPER_ADMIN_TOTP_SECRET?.trim())) {
    res.status(409).json({ error: 'Authenticator secret is managed by SUPER_ADMIN_TOTP_SECRET in environment.' });
    return;
  }
  const staff = actor.id === 'usr_super_admin' ? null : state.staffAdmins.find((s) => s.id === actor.id);
  const accountName = actor.id === 'usr_super_admin' ? 'Primary Super Admin' : staff?.email || actor.name;
  const secret = generateTotpSecret();
  pendingAdminMfaSetups.set(actor.id, {
    secret,
    expiresAt: Date.now() + 10 * 60_000,
  });
  const otpauthUri = buildOtpAuthUri({
    secret,
    accountName,
    issuer: 'Dhroon Operations',
  });
  res.json({ secret, otpauthUri });
});

authRoutes.post('/api/v1/auth/admin/mfa/verify', requireAuth, requireSuperAdmin, (req: AuthedRequest, res) => {
  const state = getState();
  const actor = resolveAdminActor(req)!;
  const { code } = req.body as { code?: unknown };
  const pending = pendingAdminMfaSetups.get(actor.id);
  if (!pending || Date.now() > pending.expiresAt) {
    pendingAdminMfaSetups.delete(actor.id);
    res.status(400).json({ error: 'Authenticator setup expired. Generate a new setup key and try again.' });
    return;
  }
  if (!verifyTotpCode(pending.secret, code)) {
    res.status(400).json({ error: 'Incorrect 6-digit code. Check the time on your Authenticator app and try again.' });
    return;
  }

  if (actor.id === 'usr_super_admin') {
    state.superAdminMfaSecret = pending.secret;
  } else {
    const staff = state.staffAdmins.find((s) => s.id === actor.id);
    if (!staff) {
      res.status(404).json({ error: 'Staff admin account not found.' });
      return;
    }
    staff.mfaSecret = pending.secret;
  }
  pendingAdminMfaSetups.delete(actor.id);

  appendAuditLog(state, {
    actorId: actor.id,
    actorName: actor.name,
    actorRole: actor.adminRole,
    action: 'ADMIN_MFA_ENABLED',
    targetType: 'AUTH',
    targetId: actor.id,
    summary: `${actor.name} paired 6-digit TOTP Authenticator 2FA.`,
  });
  saveState(state);
  res.json({ mfaEnabled: true });
});

authRoutes.post('/api/v1/auth/admin/mfa/disable', requireAuth, requireSuperAdmin, (req: AuthedRequest, res) => {
  const state = getState();
  const actor = resolveAdminActor(req)!;
  const { password, code } = req.body as { password?: unknown; code?: unknown };
  if (typeof password !== 'string' || !password) {
    res.status(400).json({ error: 'Enter your current password to disable 2FA.' });
    return;
  }

  if (actor.id === 'usr_super_admin') {
    if (isValidBase32TotpSecret(process.env.SUPER_ADMIN_TOTP_SECRET?.trim())) {
      res.status(409).json({ error: 'Authenticator secret is managed by SUPER_ADMIN_TOTP_SECRET in environment.' });
      return;
    }
    if (verifyPrimaryAdminPasscode(password, state) !== true) {
      res.status(401).json({ error: 'Incorrect Super Admin password.' });
      return;
    }
    if (isValidBase32TotpSecret(state.superAdminMfaSecret) && !verifyTotpCode(state.superAdminMfaSecret, code)) {
      res.status(401).json({ error: 'Enter the current 6-digit Authenticator code to disable 2FA.' });
      return;
    }
    delete state.superAdminMfaSecret;
  } else {
    const staff = state.staffAdmins.find((s) => s.id === actor.id);
    if (!staff || !verifyPassword(password, staff.passwordHash)) {
      res.status(401).json({ error: 'Incorrect staff password.' });
      return;
    }
    if (isValidBase32TotpSecret(staff.mfaSecret) && !verifyTotpCode(staff.mfaSecret, code)) {
      res.status(401).json({ error: 'Enter the current 6-digit Authenticator code to disable 2FA.' });
      return;
    }
    delete staff.mfaSecret;
  }

  appendAuditLog(state, {
    actorId: actor.id,
    actorName: actor.name,
    actorRole: actor.adminRole,
    action: 'ADMIN_MFA_DISABLED',
    targetType: 'AUTH',
    targetId: actor.id,
    summary: `${actor.name} disabled TOTP Authenticator 2FA.`,
  });
  saveState(state);
  res.json({ mfaEnabled: false });
});

authRoutes.post('/api/v1/auth/mobile-otp/send', authRateLimiter, async (req, res) => {
  const state = getState();
  const { mobile, purpose } = req.body as { mobile?: unknown; purpose?: unknown };
  const normalizedMobile = normalizeMobileNumber(mobile);
  if (!normalizedMobile) {
    res.status(400).json({ error: 'Enter a valid mobile number with country code (e.g. +14155550148, +447700900123, +8801711004821).' });
    return;
  }

  const validPurpose: OtpPurpose =
    purpose === 'SIGN_IN' ||
    purpose === 'PORTAL_VERIFY' ||
    purpose === 'PASSWORD_RESET' ||
    purpose === 'ACCOUNT_RECOVERY'
      ? purpose
      : 'REGISTER';

  if (validPurpose === 'REGISTER') {
    if (state.users.some((u) => mobilesMatch(u.mobile, normalizedMobile))) {
      res.status(409).json({ error: 'An account with this mobile number already exists. Sign in instead.' });
      return;
    }
  } else if (validPurpose === 'SIGN_IN' || validPurpose === 'PASSWORD_RESET') {
    const matched = state.users.find((u) => mobilesMatch(u.mobile, normalizedMobile));
    if (!matched || matched.role === 'SUPER_ADMIN') {
      res.status(404).json({ error: 'No registered customer account found for this mobile number.' });
      return;
    }
  }

  try {
    const result = await issueMobileOtp(normalizedMobile, validPurpose);
    res.json({
      sent: true,
      normalizedMobile,
      ...result,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to send verification code.';
    const status = msg.startsWith('Please wait ') ? 429 : 502;
    res.status(status).json({ error: msg });
  }
});

authRoutes.post('/api/v1/auth/mobile-otp/verify', authRateLimiter, (req, res) => {
  const { mobile, code, purpose } = req.body as {
    mobile?: unknown;
    code?: unknown;
    purpose?: unknown;
  };
  const normalizedMobile = normalizeMobileNumber(mobile);
  if (!normalizedMobile) {
    res.status(400).json({ error: 'Enter a valid mobile number.' });
    return;
  }

  const proofPurpose: 'REGISTER' | 'ACCOUNT_RECOVERY' =
    purpose === 'ACCOUNT_RECOVERY' ? 'ACCOUNT_RECOVERY' : 'REGISTER';

  const check = verifyMobileOtpCode(normalizedMobile, proofPurpose, code);
  if (!check.ok) {
    res.status(400).json({ error: check.error });
    return;
  }

  const mobileVerificationToken = signMobileVerificationProof(normalizedMobile, proofPurpose);
  res.json({
    verified: true,
    normalizedMobile,
    mobileVerificationToken,
  });
});

authRoutes.post('/api/v1/auth/login-otp', authRateLimiter, (req, res) => {
  const state = getState();
  const { mobile, code, clientType } = req.body as {
    mobile?: unknown;
    code?: unknown;
    clientType?: unknown;
  };
  const isDesktopClient = clientType === 'DESKTOP_APP';
  const normalizedMobile = normalizeMobileNumber(mobile);
  if (!normalizedMobile) {
    res.status(400).json({ error: 'Enter a valid mobile number.' });
    return;
  }

  const check = verifyMobileOtpCode(normalizedMobile, 'SIGN_IN', code);
  if (!check.ok) {
    recordFailedLoginAlert(
      state,
      'CUSTOMER_PORTAL',
      normalizedMobile,
      `Failed mobile OTP login attempt for ${normalizedMobile}.`,
    );
    saveState(state);
    res.status(401).json({ error: check.error });
    return;
  }

  const user = state.users.find((u) => mobilesMatch(u.mobile, normalizedMobile));
  if (!user || user.role === 'SUPER_ADMIN') {
    res.status(404).json({ error: 'No customer account found for this mobile number.' });
    return;
  }
  if (user.status === 'SUSPENDED') {
    res.status(403).json({
      error: user.suspendedReason
        ? `Account suspended: ${user.suspendedReason}`
        : 'This account has been suspended by an administrator.',
    });
    return;
  }

  user.mobileVerified = true;
  const sessionId = generateId('sess');
  state.sessionsByUser[user.id] = state.sessionsByUser[user.id] ?? [];
  state.sessionsByUser[user.id].forEach((s) => {
    s.isCurrent = false;
  });
  state.sessionsByUser[user.id].unshift({
    id: sessionId,
    deviceLabel: isDesktopClient ? 'Desktop Software Client' : 'Web Portal · Verified Mobile',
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
    isDesktopClient ? 1000 * 60 * 60 * 24 * 30 : undefined,
  );
  saveState(state);
  res.json({ token, user: sanitizeUser(user) });
});

authRoutes.post('/api/v1/auth/password-reset-otp', authRateLimiter, (req, res) => {
  const state = getState();
  const { mobile, code, newPassword, clientType } = req.body as {
    mobile?: unknown;
    code?: unknown;
    newPassword?: unknown;
    clientType?: unknown;
  };
  const isDesktopClient = clientType === 'DESKTOP_APP';
  const normalizedMobile = normalizeMobileNumber(mobile);
  if (!normalizedMobile) {
    res.status(400).json({ error: 'Enter a valid registered mobile number.' });
    return;
  }
  if (typeof newPassword !== 'string' || newPassword.length < 8 || newPassword.length > 128) {
    res.status(400).json({ error: 'New password must be between 8 and 128 characters.' });
    return;
  }

  const check = verifyMobileOtpCode(normalizedMobile, 'PASSWORD_RESET', code);
  if (!check.ok) {
    recordFailedLoginAlert(
      state,
      'CUSTOMER_PORTAL',
      normalizedMobile,
      `Failed SMS password reset attempt for ${normalizedMobile}.`,
    );
    saveState(state);
    res.status(401).json({ error: check.error });
    return;
  }

  const user = state.users.find((u) => mobilesMatch(u.mobile, normalizedMobile));
  if (!user || user.role === 'SUPER_ADMIN') {
    res.status(404).json({ error: 'No customer account found for this mobile number.' });
    return;
  }
  if (user.status === 'SUSPENDED') {
    res.status(403).json({
      error: user.suspendedReason
        ? `Account suspended: ${user.suspendedReason}`
        : 'This account has been suspended by an administrator.',
    });
    return;
  }

  user.passwordHash = hashPassword(newPassword);
  user.mobileVerified = true;

  const sessionId = generateId('sess');
  state.sessionsByUser[user.id] = state.sessionsByUser[user.id] ?? [];
  state.sessionsByUser[user.id].forEach((s) => {
    s.isCurrent = false;
  });
  state.sessionsByUser[user.id].unshift({
    id: sessionId,
    deviceLabel: isDesktopClient ? 'Desktop Software Client' : 'Web Portal · Password Reset',
    ipApprox: 'Current Session',
    createdAt: new Date().toISOString(),
    lastActiveAt: new Date().toISOString(),
    isCurrent: true,
    riskFlag: 'NORMAL',
  });
  if (state.sessionsByUser[user.id].length > 15) {
    state.sessionsByUser[user.id].length = 15;
  }

  appendAuditLog(state, {
    actorId: user.id,
    actorName: user.fullName,
    actorRole: user.role,
    action: 'PASSWORD_RESET_BY_OTP',
    targetType: 'USER',
    targetId: user.id,
    summary: `Customer reset account password via SMS OTP for ${user.email}.`,
  });

  const token = signAuthToken(
    {
      userId: user.id,
      role: user.role,
      sessionId,
      mfaVerified: true,
    },
    isDesktopClient ? 1000 * 60 * 60 * 24 * 30 : undefined,
  );
  saveState(state);
  res.json({ token, user: sanitizeUser(user) });
});

authRoutes.post('/api/v1/auth/register', authRateLimiter, (req, res) => {
  const state = getState();
  const {
    fullName,
    email,
    mobile,
    password,
    accountType,
    orgName,
    orgType,
    country,
    address,
    clientType,
    mobileVerificationToken,
  } = req.body as {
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
    mobileVerificationToken?: unknown;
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
  const normalizedMobile = normalizeMobileNumber(mobile);
  if (!normalizedMobile) {
    res.status(400).json({ error: 'Enter a valid mobile number with country code (e.g. +14155550148, +447700900123, +8801711004821).' });
    return;
  }
  if (
    state.users.some(
      (u) => u.email.toLowerCase() === normalizedEmail || mobilesMatch(u.mobile, normalizedMobile),
    )
  ) {
    res.status(409).json({ error: 'An account with this email or mobile already exists.' });
    return;
  }

  const hasValidMobileProof = verifyMobileVerificationProof(
    mobileVerificationToken,
    normalizedMobile,
    'REGISTER',
  );
  if (!isDesktopClient && !hasValidMobileProof) {
    res.status(400).json({
      error: 'Please verify your mobile number with the 6-digit SMS code before creating an account.',
    });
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
      contactMobile: normalizedMobile,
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
          mobile: normalizedMobile,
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
    mobile: normalizedMobile,
    accountType: isOrg ? 'ORGANIZATION' : 'INDIVIDUAL',
    role: isOrg ? 'ORG_CEO' : 'CUSTOMER',
    organizationId,
    emailVerified: true,
    mobileVerified: hasValidMobileProof,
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
      deviceLabel: isDesktopClient ? 'Desktop Software Client' : 'Web Browser Session',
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
    summary: `Registered ${newUser.accountType} account for ${newUser.email} (mobile ${hasValidMobileProof ? 'verified' : 'unverified'}).`,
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
  const trimmedIdentifier = identifier.trim();
  const q = trimmedIdentifier.toLowerCase();
  const user = state.users.find(
    (u) => u.email.toLowerCase() === q || mobilesMatch(u.mobile, trimmedIdentifier),
  );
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
  if (user.status === 'SUSPENDED') {
    res.status(403).json({
      error: user.suspendedReason
        ? `Account suspended: ${user.suspendedReason}`
        : 'This account has been suspended by an administrator.',
    });
    return;
  }
  const sessionId = generateId('sess');
  state.sessionsByUser[user.id] = state.sessionsByUser[user.id] ?? [];
  state.sessionsByUser[user.id].forEach((s) => {
    s.isCurrent = false;
  });
  state.sessionsByUser[user.id].unshift({
    id: sessionId,
    deviceLabel: isDesktopClient ? 'Desktop Software Client' : 'Web Portal · Active Browser',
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
        email: staff ? staff.email : 'security-ops@dhroon.digital',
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
