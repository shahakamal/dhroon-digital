import { Router } from 'express';
import type { DailyTrendPoint } from '../../../src/types';
import {
  requireAdminPermission,
  requireAuth,
  requireSuperAdmin,
  resolveAdminActor,
  type AuthedRequest,
} from '../../middleware/auth';
import { provisionEntitlementsForOrder } from '../../services/entitlements';
import {
  appendAuditLog,
  getState,
  sanitizeStaffAdmin,
  saveState,
  verifyAuditChain,
} from '../../store';

export const adminOverviewRoutes = Router();

adminOverviewRoutes.get('/api/v1/admin/overview', requireAuth, requireSuperAdmin, (_req, res) => {
  const state = getState();
  const auditVerification = verifyAuditChain(state.auditLogs);

  const windowDays = 30;
  const now = new Date();
  const dayKeys: Array<{ date: string; label: string }> = [];
  for (let i = windowDays - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - i));
    const dateStr = d.toISOString().slice(0, 10);
    const label = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
    dayKeys.push({ date: dateStr, label });
  }
  const windowStart = dayKeys[0].date;

  const activationDates: string[] = [];
  for (const lic of state.licenses) {
    for (const dev of lic.devices) {
      if (dev.activatedAt) {
        activationDates.push(dev.activatedAt.slice(0, 10));
      }
    }
  }

  const userIds = new Set(state.users.map((u) => u.id));
  const activeUserDates: string[] = [];
  for (const u of state.users) {
    if (u.createdAt) {
      activeUserDates.push(u.createdAt.slice(0, 10));
    }
  }
  for (const org of state.organizations) {
    for (const m of org.members) {
      if (m.status === 'ACTIVE' && m.activatedAt && (!m.userId || !userIds.has(m.userId))) {
        activeUserDates.push(m.activatedAt.slice(0, 10));
      }
    }
  }

  let runningActivations = activationDates.filter((d) => d < windowStart).length;
  let runningActiveUsers = activeUserDates.filter((d) => d < windowStart).length;

  const dailyTrends: DailyTrendPoint[] = dayKeys.map(({ date, label }) => {
    const dailyActivations = activationDates.filter((d) => d === date).length;
    const newActiveUsers = activeUserDates.filter((d) => d === date).length;
    runningActivations += dailyActivations;
    runningActiveUsers += newActiveUsers;
    return {
      date,
      label,
      dailyActivations,
      cumulativeActivations: runningActivations,
      newActiveUsers,
      cumulativeActiveUsers: runningActiveUsers,
    };
  });

  res.json({
    products: state.products,
    orders: state.orders,
    subscriptions: state.subscriptions,
    licenses: state.licenses,
    deviceTrials: state.deviceTrials,
    organizations: state.organizations,
    releases: state.releases,
    refundRequests: state.refundRequests,
    supportTickets: state.supportTickets,
    recoveryRequests: state.recoveryRequests,
    staffAdmins: state.staffAdmins.map(sanitizeStaffAdmin),
    coupons: state.coupons,
    taxConfig: state.taxConfig,
    publicBanner: state.publicBanner,
    knowledgeBase: state.knowledgeBase,
    securityAlerts: state.securityAlerts,
    backupConfig: state.backupConfig,
    auditLogs: [...state.auditLogs].reverse(),
    auditVerification,
    maintenance: state.maintenance,
    domainConfig: state.domainConfig,
    customersCount: state.users.length,
    dailyTrends,
  });
});

adminOverviewRoutes.post(
  '/api/v1/admin/orders/:orderId/decision',
  requireAuth,
  requireAdminPermission('orders:verify'),
  (req: AuthedRequest, res) => {
    const state = getState();
    const actor = resolveAdminActor(req)!;
    const order = state.orders.find((o) => o.id === req.params.orderId);
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    if (order.status !== 'PENDING_VERIFICATION') {
      res.status(400).json({ error: `Order is already ${order.status}.` });
      return;
    }
    const { decision } = req.body as { decision?: 'APPROVE' | 'REJECT' };
    if (decision === 'APPROVE') {
      order.status = 'CONFIRMED';
      order.verifiedAt = new Date().toISOString();
      order.verifiedBy = `${actor.name} (Bank Transfer Verified)`;
      provisionEntitlementsForOrder(order, actor.name);
      appendAuditLog(state, {
        actorId: actor.id,
        actorName: actor.name,
        actorRole: actor.adminRole,
        action: 'MANUAL_PAYMENT_APPROVED',
        targetType: 'ORDER',
        targetId: order.id,
        summary: `Verified manual bank transfer ${order.orderNumber} (${order.bankReference}) and issued licenses.`,
      });
    } else if (decision === 'REJECT') {
      order.status = 'FAILED';
      order.verifiedAt = new Date().toISOString();
      order.verifiedBy = `${actor.name} (Rejected)`;
      appendAuditLog(state, {
        actorId: actor.id,
        actorName: actor.name,
        actorRole: actor.adminRole,
        action: 'MANUAL_PAYMENT_REJECTED',
        targetType: 'ORDER',
        targetId: order.id,
        summary: `Rejected manual bank transfer ${order.orderNumber}.`,
      });
    } else {
      res.status(400).json({ error: 'Decision must be APPROVE or REJECT.' });
      return;
    }
    saveState(state);
    res.json({ order });
  },
);

adminOverviewRoutes.post(
  '/api/v1/admin/refunds/:refundId/decision',
  requireAuth,
  requireAdminPermission('refunds:decide'),
  (req: AuthedRequest, res) => {
    const state = getState();
    const actor = resolveAdminActor(req)!;
    const refund = state.refundRequests.find((r) => r.id === req.params.refundId);
    if (!refund || refund.status !== 'PENDING') {
      res.status(404).json({ error: 'Pending refund request not found.' });
      return;
    }
    const { decision } = req.body as { decision?: 'APPROVE' | 'REJECT' };
    const nowIso = new Date().toISOString();
    refund.reviewedBy = actor.name;
    refund.reviewedAt = nowIso;

    if (decision === 'APPROVE') {
      refund.status = 'APPROVED';
      const order = state.orders.find((o) => o.id === refund.orderId);
      if (order) order.status = 'REFUNDED';
      const sub = state.subscriptions.find((s) => s.id === refund.subscriptionId);
      if (sub) sub.status = 'REFUNDED';
      const lic = state.licenses.find((l) => l.subscriptionId === refund.subscriptionId);
      if (lic) lic.status = 'REVOKED';
    } else if (decision === 'REJECT') {
      refund.status = 'REJECTED';
    } else {
      res.status(400).json({ error: 'Invalid decision.' });
      return;
    }

    appendAuditLog(state, {
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.adminRole,
      action: `REFUND_${refund.status}`,
      targetType: 'REFUND',
      targetId: refund.id,
      summary: `${actor.name} ${refund.status.toLowerCase()} refund for ${refund.orderNumber} ($${refund.amountUsd}).`,
    });
    saveState(state);
    res.json({ refund });
  },
);

adminOverviewRoutes.patch(
  '/api/v1/admin/tickets/:ticketId',
  requireAuth,
  requireAdminPermission('support:manage'),
  (req: AuthedRequest, res) => {
    const state = getState();
    const tkt = state.supportTickets.find((t) => t.id === req.params.ticketId);
    if (!tkt) {
      res.status(404).json({ error: 'Ticket not found.' });
      return;
    }
    const { status, reply } = req.body as {
      status?: unknown;
      reply?: unknown;
    };
    if (status !== undefined) {
      if (typeof status !== 'string' || !['OPEN', 'IN_PROGRESS', 'ESCALATED', 'RESOLVED'].includes(status)) {
        res.status(400).json({ error: 'Invalid ticket status.' });
        return;
      }
      tkt.status = status as 'OPEN' | 'IN_PROGRESS' | 'ESCALATED' | 'RESOLVED';
    }
    if (typeof reply === 'string' && reply.trim()) tkt.lastMessage = reply.trim().slice(0, 1000);
    saveState(state);
    res.json({ ticket: tkt });
  },
);

adminOverviewRoutes.post(
  '/api/v1/admin/recovery/:recId/decision',
  requireAuth,
  requireAdminPermission('orgs:verify'),
  (req: AuthedRequest, res) => {
    const state = getState();
    const actor = resolveAdminActor(req)!;
    const rec = state.recoveryRequests.find((r) => r.id === req.params.recId);
    if (!rec || rec.status !== 'PENDING_REVIEW') {
      res.status(404).json({ error: 'Pending recovery application not found.' });
      return;
    }
    const { decision } = req.body as { decision?: 'APPROVED' | 'REJECTED' };
    if (!decision || !['APPROVED', 'REJECTED'].includes(decision)) {
      res.status(400).json({ error: 'Invalid decision.' });
      return;
    }
    rec.status = decision;
    rec.reviewedBy = actor.name;
    appendAuditLog(state, {
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.adminRole,
      action: `ACCOUNT_RECOVERY_${decision}`,
      targetType: 'RECOVERY',
      targetId: rec.id,
      summary: `${actor.name} ${decision.toLowerCase()} account recovery for ${rec.emailOrMobile}.`,
    });
    saveState(state);
    res.json({ recoveryRequest: rec });
  },
);
