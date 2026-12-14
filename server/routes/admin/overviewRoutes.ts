import fs from 'fs';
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
import { isSmsGatewayConfigured } from '../../services/mobileOtp';
import { getPayledgerPublicStatus } from '../../services/payledger';
import {
  appendAuditLog,
  getState,
  sanitizeStaffAdmin,
  sanitizeUser,
  saveState,
  verifyAuditChain,
} from '../../store';
import { resolveSafeRecoveryAttachmentPath } from '../../utils/recoveryAttachments';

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

  const revokedSet = new Set(state.revokedSessionIds);
  const customers = state.users.map((u) => {
    const pub = sanitizeUser(u);
    const ordersCount = state.orders.filter((o) => o.accountId === u.id).length;
    const licensesCount = state.licenses.filter((l) => l.accountId === u.id).length;
    const userSessions = state.sessionsByUser[u.id] ?? [];
    const activeSessionsCount = userSessions.filter((s) => !revokedSet.has(s.id)).length;
    return {
      ...pub,
      status: pub.status ?? 'ACTIVE',
      ordersCount,
      licensesCount,
      activeSessionsCount,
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
    paymentAccounts: state.paymentAccounts,
    payledgerStatus: getPayledgerPublicStatus(),
    coupons: state.coupons,
    taxConfig: state.taxConfig,
    publicBanner: state.publicBanner,
    knowledgeBase: state.knowledgeBase,
    securityAlerts: state.securityAlerts,
    smsDeliveryLogs: state.smsDeliveryLogs ?? [],
    smsGatewayConfigured: isSmsGatewayConfigured(),
    backupConfig: state.backupConfig,
    auditLogs: [...state.auditLogs].reverse(),
    auditVerification,
    maintenance: state.maintenance,
    domainConfig: state.domainConfig,
    customersCount: state.users.length,
    customers,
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
      const isPayledger = order.paymentMethod === 'PAYLEDGER' || order.paymentMethod === 'DIRECT_MERCHANT';
      order.status = 'CONFIRMED';
      order.verifiedAt = new Date().toISOString();
      order.verifiedBy = isPayledger
        ? `${actor.name} (PayLedger Admin Verified)`
        : `${actor.name} (Bank Transfer Verified)`;
      if (isPayledger) {
        order.payledgerStatus = 'PAID';
        delete order.payledgerRejectionReason;
      }
      provisionEntitlementsForOrder(order, actor.name);
      appendAuditLog(state, {
        actorId: actor.id,
        actorName: actor.name,
        actorRole: actor.adminRole,
        action: 'MANUAL_PAYMENT_APPROVED',
        targetType: 'ORDER',
        targetId: order.id,
        summary: `Verified payment ${order.orderNumber} (${order.bankReference || order.payledgerInvoiceRef || order.paymentMethod}) and issued licenses.`,
      });
    } else if (decision === 'REJECT') {
      const isPayledger = order.paymentMethod === 'PAYLEDGER' || order.paymentMethod === 'DIRECT_MERCHANT';
      order.status = 'FAILED';
      order.verifiedAt = new Date().toISOString();
      order.verifiedBy = `${actor.name} (Rejected)`;
      if (isPayledger) {
        order.payledgerStatus = 'REJECTED';
        if (!order.payledgerRejectionReason) {
          order.payledgerRejectionReason = 'Payment rejected by Super Admin verification.';
        }
      }
      if (order.discountCode) {
        const coupon = state.coupons.find((c) => c.code === order.discountCode);
        if (coupon && coupon.usedCount > 0) {
          coupon.usedCount -= 1;
        }
      }
      appendAuditLog(state, {
        actorId: actor.id,
        actorName: actor.name,
        actorRole: actor.adminRole,
        action: 'MANUAL_PAYMENT_REJECTED',
        targetType: 'ORDER',
        targetId: order.id,
        summary: `Rejected ${isPayledger ? 'PayLedger/MFS' : 'manual bank transfer'} payment for ${order.orderNumber}.`,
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
      const sub = state.subscriptions.find((s) => s.id === refund.subscriptionId);
      if (sub) sub.status = 'REFUNDED';
      const lic = state.licenses.find((l) => l.subscriptionId === refund.subscriptionId);
      if (lic) lic.status = 'REVOKED';
      const order = state.orders.find((o) => o.id === refund.orderId);
      if (order) {
        const orderSubs = state.subscriptions.filter((s) =>
          s.id.startsWith('sub_ord_')
            ? s.id.startsWith(`sub_${order.id}_`)
            : s.accountId === order.accountId &&
              order.items.some(
                (it) =>
                  it.productId === s.productId &&
                  it.packageId === s.packageId &&
                  it.commercialSnapshot.capturedAt === s.purchasedSnapshot.capturedAt,
              ),
        );
        const allItemsRefunded =
          order.items.length <= 1 ||
          (orderSubs.length >= order.items.length && orderSubs.every((s) => s.status === 'REFUNDED'));
        if (allItemsRefunded) {
          order.status = 'REFUNDED';
        }
      }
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
    const actor = resolveAdminActor(req)!;
    const tkt = state.supportTickets.find((t) => t.id === req.params.ticketId);
    if (!tkt) {
      res.status(404).json({ error: 'Ticket not found.' });
      return;
    }
    const { status, reply } = req.body as {
      status?: unknown;
      reply?: unknown;
    };
    const cleanReply = typeof reply === 'string' ? reply.trim().slice(0, 1000) : '';
    if (status === undefined && !cleanReply) {
      res.status(400).json({ error: 'Provide a status update or non-empty reply message.' });
      return;
    }
    if (status !== undefined) {
      if (typeof status !== 'string' || !['OPEN', 'IN_PROGRESS', 'ESCALATED', 'RESOLVED'].includes(status)) {
        res.status(400).json({ error: 'Invalid ticket status.' });
        return;
      }
      tkt.status = status as 'OPEN' | 'IN_PROGRESS' | 'ESCALATED' | 'RESOLVED';
    }
    if (cleanReply) tkt.lastMessage = cleanReply;
    appendAuditLog(state, {
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.adminRole,
      action: 'SUPPORT_TICKET_UPDATED',
      targetType: 'TICKET',
      targetId: tkt.id,
      summary: `${actor.name} updated ticket ${tkt.ticketNumber} (${tkt.status})${cleanReply ? ' with reply' : ''}.`,
    });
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

adminOverviewRoutes.get(
  '/api/v1/admin/recovery/:recId/attachments/:attachmentId',
  requireAuth,
  requireAdminPermission('orgs:verify'),
  (req: AuthedRequest, res) => {
    const state = getState();
    const rec = state.recoveryRequests.find((r) => r.id === req.params.recId);
    const att = rec?.attachments?.find((a) => a.id === req.params.attachmentId);
    if (!rec || !att) {
      res.status(404).json({ error: 'Recovery attachment not found.' });
      return;
    }
    const safePath = resolveSafeRecoveryAttachmentPath(att.storedName);
    if (!safePath || !fs.existsSync(safePath)) {
      res.status(404).json({ error: 'Attachment file is missing on disk.' });
      return;
    }
    const isDownload = req.query.download === '1';
    const safeDispositionName = att.fileName.replace(/["\r\n\\]/g, '_');
    res.setHeader('Content-Type', att.mimeType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader(
      'Content-Disposition',
      `${isDownload ? 'attachment' : 'inline'}; filename="${safeDispositionName}"`,
    );
    res.sendFile(safePath);
  },
);
