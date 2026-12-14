import { Router, type Request } from 'express';
import { createRateLimiter } from '../middleware/auth';
import { provisionEntitlementsForOrder } from '../services/entitlements';
import {
  getPayledgerConfig,
  PAYLEDGER_LEGACY_WEBHOOK_PATH,
  PAYLEDGER_WEBHOOK_PATH,
  verifyDhroonSignature,
} from '../services/payledger';
import { appendAuditLog, generateId, getState, saveState } from '../store';

interface RawBodyRequest extends Request {
  rawBody?: string;
}

export const payledgerRoutes = Router();

const webhookRateLimiter = createRateLimiter('payledger-webhook', 120, 60_000);

payledgerRoutes.post([PAYLEDGER_WEBHOOK_PATH, PAYLEDGER_LEGACY_WEBHOOK_PATH], webhookRateLimiter, (req, res) => {
  const cfg = getPayledgerConfig();
  if (!cfg.webhookSecret) {
    res.status(503).json({ error: 'PayLedger webhook secret is not configured.' });
    return;
  }

  const rawBody = (req as RawBodyRequest).rawBody ?? '';
  if (!rawBody) {
    res.status(400).json({ error: 'Missing raw request body.' });
    return;
  }

  const signatureHeader = req.get('X-DHROON-SIGNATURE') || '';
  const timestampHeader = req.get('X-DHROON-TIMESTAMP') || '';
  const legacySignatureHeader = req.get('X-PAYLEDGER-SIGNATURE') || '';
  const eventIdHeader = req.get('X-DHROON-EVENT-ID') || '';
  const eventTypeHeader = req.get('X-DHROON-EVENT-TYPE') || '';

  const state = getState();

  if (!verifyDhroonSignature(rawBody, signatureHeader, timestampHeader, cfg.webhookSecret, legacySignatureHeader)) {
    state.securityAlerts.unshift({
      id: generateId('sec'),
      type: 'TAMPER_CHECK',
      severity: 'HIGH',
      targetIdentifier: eventIdHeader || 'payledger-webhook',
      surface: 'SYSTEM',
      summary: 'Rejected PayLedger webhook due to invalid HMAC signature or expired timestamp.',
      createdAt: new Date().toISOString(),
      acknowledged: false,
    });
    if (state.securityAlerts.length > 100) {
      state.securityAlerts.length = 100;
    }
    appendAuditLog(state, {
      actorId: 'payledger_webhook',
      actorName: 'PayLedger Webhook',
      actorRole: 'SYSTEM',
      action: 'PAYLEDGER_WEBHOOK_SIGNATURE_INVALID',
      targetType: 'WEBHOOK',
      targetId: eventIdHeader || 'unknown',
      summary: 'Rejected PayLedger webhook with invalid X-DHROON-SIGNATURE or stale X-DHROON-TIMESTAMP.',
    });
    saveState(state);
    res.status(401).json({ error: 'Invalid webhook signature or timestamp.' });
    return;
  }

  const rawObj =
    req.body && typeof req.body === 'object' && !Array.isArray(req.body)
      ? (req.body as Record<string, unknown>)
      : {};
  const body = rawObj as {
    eventId?: unknown;
    event_id?: unknown;
    eventType?: unknown;
    event_type?: unknown;
    businessId?: unknown;
    data?: Record<string, unknown>;
  };

  const eventId =
    eventIdHeader.trim() ||
    (typeof body.eventId === 'string'
      ? body.eventId.trim()
      : typeof body.event_id === 'string'
      ? body.event_id.trim()
      : '');
  const eventType =
    eventTypeHeader.trim() ||
    (typeof body.eventType === 'string'
      ? body.eventType.trim()
      : typeof body.event_type === 'string'
      ? body.event_type.trim()
      : '');

  if (!eventId || !eventType) {
    res.status(400).json({ error: 'Missing eventId or eventType.' });
    return;
  }

  if (state.processedWebhookEventIds.includes(eventId)) {
    res.json({ received: true, deduplicated: true, eventId });
    return;
  }

  const data: Record<string, unknown> =
    body.data && typeof body.data === 'object' && !Array.isArray(body.data)
      ? body.data
      : rawObj;
  const pickString = (...vals: unknown[]) => {
    for (const v of vals) {
      if (typeof v === 'string' && v.trim()) return v.trim();
    }
    return '';
  };
  const invoiceId = pickString(data.invoiceId, data.invoice_id);
  const invoiceRef = pickString(data.invoiceRef, data.invoice_ref);
  const businessRef = pickString(data.businessRef, data.business_ref);

  const order = state.orders.find(
    (o) =>
      (invoiceId && o.payledgerInvoiceId === invoiceId) ||
      (invoiceRef && (o.payledgerInvoiceRef === invoiceRef || o.bankReference === invoiceRef)) ||
      (businessRef && (o.orderNumber === businessRef || o.id === businessRef)),
  );

  state.processedWebhookEventIds.push(eventId);
  if (state.processedWebhookEventIds.length > 2000) {
    state.processedWebhookEventIds = state.processedWebhookEventIds.slice(-2000);
  }

  if (!order) {
    appendAuditLog(state, {
      actorId: 'payledger_webhook',
      actorName: 'PayLedger Webhook',
      actorRole: 'SYSTEM',
      action: 'PAYLEDGER_WEBHOOK_UNMATCHED',
      targetType: 'WEBHOOK',
      targetId: eventId,
      summary: `Received verified PayLedger ${eventType} event (${eventId}) for unknown invoice ${invoiceId || invoiceRef || businessRef || 'n/a'}.`,
    });
    saveState(state);
    res.json({ received: true, matched: false, eventId });
    return;
  }

  if (invoiceId && !order.payledgerInvoiceId) order.payledgerInvoiceId = invoiceId;
  if (invoiceRef && !order.payledgerInvoiceRef) order.payledgerInvoiceRef = invoiceRef;

  const nowIso = new Date().toISOString();

  if (eventType === 'invoice.paid') {
    const rawAmountMinor = data.amountMinor ?? data.amount_minor ?? data.expectedAmountMinor ?? data.expected_amount_minor;
    const parsedAmountMinor =
      typeof rawAmountMinor === 'number'
        ? rawAmountMinor
        : typeof rawAmountMinor === 'string' && rawAmountMinor.trim()
        ? Number(rawAmountMinor)
        : undefined;
    const amountMinor =
      parsedAmountMinor !== undefined && Number.isFinite(parsedAmountMinor) ? parsedAmountMinor : undefined;
    const txId =
      pickString(
        data.externalTxId,
        data.external_tx_id,
        data.transactionId,
        data.transaction_id,
        data.settledTransactionId,
        data.settled_transaction_id,
      ) || undefined;

    if (
      order.payledgerAmountMinor !== undefined &&
      amountMinor !== undefined &&
      amountMinor < order.payledgerAmountMinor
    ) {
      state.securityAlerts.unshift({
        id: generateId('sec'),
        type: 'TAMPER_CHECK',
        severity: 'CRITICAL',
        targetIdentifier: order.orderNumber,
        surface: 'SYSTEM',
        summary: `PayLedger paid amount mismatch on ${order.orderNumber}: expected ${order.payledgerAmountMinor}, received ${amountMinor}.`,
        createdAt: nowIso,
        acknowledged: false,
      });
      appendAuditLog(state, {
        actorId: 'payledger_webhook',
        actorName: 'PayLedger Webhook',
        actorRole: 'SYSTEM',
        action: 'PAYLEDGER_AMOUNT_MISMATCH',
        targetType: 'ORDER',
        targetId: order.id,
        summary: `Blocked auto-activation for ${order.orderNumber}: paid minor ${amountMinor} < expected ${order.payledgerAmountMinor}.`,
      });
      saveState(state);
      res.json({ received: true, eventId, matched: true, status: 'AMOUNT_MISMATCH_BLOCKED' });
      return;
    }

    order.payledgerStatus = pickString(data.status, data.payment_status, data.paymentStatus) || 'PAID';
    delete order.payledgerRejectionReason;
    if (txId) order.payledgerTxId = txId;

    if (order.status !== 'CONFIRMED') {
      order.status = 'CONFIRMED';
      const paidAt = pickString(data.paidAt, data.paid_at);
      order.verifiedAt = paidAt || nowIso;
      order.verifiedBy = 'PayLedger Webhook (Verified)';
      const issued = provisionEntitlementsForOrder(order, 'PayLedger Webhook');
      appendAuditLog(state, {
        actorId: 'payledger_webhook',
        actorName: 'PayLedger Webhook',
        actorRole: 'SYSTEM',
        action: 'PAYLEDGER_PAYMENT_CONFIRMED',
        targetType: 'ORDER',
        targetId: order.id,
        summary: `PayLedger confirmed ${order.orderNumber} (${order.payledgerInvoiceRef || order.payledgerInvoiceId || eventId}; Tx: ${txId || 'AUTO'}) and issued ${issued.length} license(s).`,
      });
    }
  } else if (eventType === 'payment.manual_pending') {
    order.payledgerStatus =
      pickString(data.status, data.payment_status, data.paymentStatus) || 'MANUAL_VERIFICATION_PENDING';
    appendAuditLog(state, {
      actorId: 'payledger_webhook',
      actorName: 'PayLedger Webhook',
      actorRole: 'SYSTEM',
      action: 'PAYLEDGER_MANUAL_PENDING',
      targetType: 'ORDER',
      targetId: order.id,
      summary: `PayLedger flagged ${order.orderNumber} for finance manual review (${order.payledgerStatus}).`,
    });
  } else if (eventType === 'invoice.rejected') {
    order.payledgerStatus = typeof data.status === 'string' ? data.status : 'REJECTED';
    order.payledgerRejectionReason =
      typeof data.reason === 'string' && data.reason.trim()
        ? data.reason.trim().slice(0, 300)
        : 'Payment rejected by PayLedger verification.';
    if (order.status === 'PENDING_VERIFICATION') {
      order.status = 'FAILED';
      order.verifiedAt = nowIso;
      order.verifiedBy = 'PayLedger Webhook (Rejected)';
      if (order.discountCode) {
        const coupon = state.coupons.find((c) => c.code === order.discountCode);
        if (coupon && coupon.usedCount > 0) {
          coupon.usedCount -= 1;
        }
      }
    }
    appendAuditLog(state, {
      actorId: 'payledger_webhook',
      actorName: 'PayLedger Webhook',
      actorRole: 'SYSTEM',
      action: 'PAYLEDGER_PAYMENT_REJECTED',
      targetType: 'ORDER',
      targetId: order.id,
      summary: `PayLedger rejected ${order.orderNumber}: ${order.payledgerRejectionReason}.`,
    });
  } else if (eventType === 'invoice.expired') {
    order.payledgerStatus = typeof data.status === 'string' ? data.status : 'EXPIRED';
    if (order.status === 'PENDING_VERIFICATION') {
      order.status = 'FAILED';
      order.verifiedAt = nowIso;
      order.verifiedBy = 'PayLedger Webhook (Expired)';
      if (order.discountCode) {
        const coupon = state.coupons.find((c) => c.code === order.discountCode);
        if (coupon && coupon.usedCount > 0) {
          coupon.usedCount -= 1;
        }
      }
    }
    appendAuditLog(state, {
      actorId: 'payledger_webhook',
      actorName: 'PayLedger Webhook',
      actorRole: 'SYSTEM',
      action: 'PAYLEDGER_INVOICE_EXPIRED',
      targetType: 'ORDER',
      targetId: order.id,
      summary: `PayLedger invoice expired for ${order.orderNumber} without settlement.`,
    });
  }

  saveState(state);
  res.json({
    received: true,
    matched: true,
    eventId,
    eventType,
    orderId: order.id,
    orderStatus: order.status,
  });
});
