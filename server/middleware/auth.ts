import type { NextFunction, Request, Response } from 'express';
import type { AdminPermission, AdminRole, Organization } from '../../src/types';
import {
  ALL_ADMIN_PERMISSIONS,
  getState,
  verifyAuthToken,
  type StoredUser,
} from '../store';

export interface AuthedRequest extends Request {
  auth?: {
    userId: string;
    role: string;
    sessionId: string;
    mfaVerified: boolean;
  };
}

export function getBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  return header.slice(7).trim();
}

export function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const token = getBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const payload = verifyAuthToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Session expired or invalid.' });
    return;
  }
  const state = getState();
  if (state.revokedSessionIds.includes(payload.sessionId)) {
    res.status(401).json({ error: 'Session has been signed out or revoked.' });
    return;
  }
  if (payload.role !== 'SUPER_ADMIN') {
    const user = state.users.find((u) => u.id === payload.userId);
    if (!user || user.status === 'SUSPENDED') {
      res.status(403).json({
        error: user?.suspendedReason
          ? `Account suspended: ${user.suspendedReason}`
          : 'This account has been suspended by an administrator.',
      });
      return;
    }
  }
  req.auth = payload;
  next();
}

export function hasActiveOrgAccess(org: Organization, user: StoredUser): boolean {
  if (user.organizationId !== org.id) return false;
  if (org.ceoUserId === user.id) return true;
  const member = org.members.find(
    (m) => m.userId === user.id || m.email.toLowerCase() === user.email.toLowerCase(),
  );
  if (member && (member.status === 'SUSPENDED' || member.status === 'REMOVED')) {
    return false;
  }
  return true;
}

const rateLimitBuckets = new Map<string, number[]>();

export function createRateLimiter(bucketName: string, maxRequests: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const key = `${bucketName}:${ip}`;
    const now = Date.now();
    const cutoff = now - windowMs;
    const timestamps = (rateLimitBuckets.get(key) ?? []).filter((t) => t > cutoff);
    if (timestamps.length >= maxRequests) {
      res.status(429).json({ error: 'Too many attempts. Please wait a few minutes and try again.' });
      return;
    }
    timestamps.push(now);
    rateLimitBuckets.set(key, timestamps);
    if (rateLimitBuckets.size > 2000) {
      for (const [k, list] of rateLimitBuckets.entries()) {
        if (list.every((t) => t <= cutoff)) rateLimitBuckets.delete(k);
      }
    }
    next();
  };
}

export const authRateLimiter = createRateLimiter('auth', 25, 5 * 60_000);
export const publicActionRateLimiter = createRateLimiter('public', 30, 5 * 60_000);

export function resolveAdminActor(req: AuthedRequest): {
  id: string;
  name: string;
  adminRole: AdminRole;
  permissions: AdminPermission[];
  active: boolean;
} | null {
  if (!req.auth || req.auth.role !== 'SUPER_ADMIN' || !req.auth.mfaVerified) return null;
  if (req.auth.userId === 'usr_super_admin') {
    return {
      id: 'usr_super_admin',
      name: 'Platform Super Admin',
      adminRole: 'MASTER_ADMIN',
      permissions: ALL_ADMIN_PERMISSIONS,
      active: true,
    };
  }
  const staff = getState().staffAdmins.find((s) => s.id === req.auth!.userId);
  if (!staff) return null;
  return {
    id: staff.id,
    name: staff.fullName,
    adminRole: staff.adminRole,
    permissions: staff.permissions,
    active: staff.status === 'ACTIVE',
  };
}

export function requireSuperAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  const actor = resolveAdminActor(req);
  if (!actor || !actor.active) {
    res.status(403).json({ error: 'Active Super Admin authentication with MFA is required.' });
    return;
  }
  next();
}

export function requireAdminPermission(permission: AdminPermission) {
  return (req: AuthedRequest, res: Response, next: NextFunction): void => {
    const actor = resolveAdminActor(req);
    if (!actor || !actor.active) {
      res.status(403).json({ error: 'Active Super Admin authentication with MFA is required.' });
      return;
    }
    if (actor.adminRole !== 'MASTER_ADMIN' && !actor.permissions.includes(permission)) {
      res.status(403).json({
        error: `Permission denied: ${actor.adminRole} does not hold "${permission}".`,
      });
      return;
    }
    next();
  };
}

export function requireAnyAdminPermission(permissions: AdminPermission[]) {
  return (req: AuthedRequest, res: Response, next: NextFunction): void => {
    const actor = resolveAdminActor(req);
    if (!actor || !actor.active) {
      res.status(403).json({ error: 'Active Super Admin authentication with MFA is required.' });
      return;
    }
    if (
      actor.adminRole !== 'MASTER_ADMIN' &&
      !permissions.some((p) => actor.permissions.includes(p))
    ) {
      res.status(403).json({
        error: `Permission denied: ${actor.adminRole} lacks required permission.`,
      });
      return;
    }
    next();
  };
}
