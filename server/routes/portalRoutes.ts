import crypto from 'crypto';
import { Router } from 'express';
import type {
  CommercialSnapshot,
  DiscountCoupon,
  Order,
  OrderLineItem,
  PaymentMethod,
  RefundRequest,
} from '../../src/types';
import {
  convertUsdAmount,
  isSupportedCurrencyCode,
  resolveCurrency,
} from '../../src/utils/currency';
import { hasActiveOrgAccess, requireAuth, type AuthedRequest } from '../middleware/auth';
import { buildAppEnforcementPayload, provisionEntitlementsForOrder } from '../services/entitlements';
import {
  createPayledgerInvoice,
  getPayledgerCheckoutSession,
  getPayledgerConfig,
  getPayledgerInvoiceStatus,
  getPayledgerPublicStatus,
  isValidPayledgerProvider,
  submitPayledgerAttempt,
} from '../services/payledger';
import { mobilesMatch, normalizeMobileNumber, verifyMobileOtpCode } from '../services/mobileOtp';
import { appendAuditLog, generateId, getState, sanitizeUser, saveState } from '../store';
import { sanitizePublicRelease } from '../utils/installers';

export const portalRoutes = Router();

portalRoutes.get('/api/v1/portal/overview', requireAuth, (req: AuthedRequest, res) => {
  const state = getState();
  const user = state.users.find((u) => u.id === req.auth!.userId);
  if (!user) {
    res.status(404).json({ error: 'Customer account not found.' });
    return;
  }
  const rawOrg = user.organizationId
    ? state.organizations.find((o) => o.id === user.organizationId) ?? null
    : null;
  const org = rawOrg && hasActiveOrgAccess(rawOrg, user) ? rawOrg : null;

  const orders = state.orders.filter((o) =>
    org ? o.organizationId === org.id : !user.organizationId && o.accountId === user.id,
  );
  const subscriptions = state.subscriptions.filter((s) =>
    org ? s.organizationId === org.id : !user.organizationId && s.accountId === user.id,
  );
  const licenses = state.licenses.filter((l) =>
    org ? l.organizationId === org.id : !user.organizationId && l.accountId === user.id,
  );
  const refunds = state.refundRequests.filter(
    (r) => (!user.organizationId && r.accountId === user.id) || (org && orders.some((o) => o.id === r.orderId)),
  );
  const tickets = state.supportTickets.filter((t) =>
    org ? t.organizationId === org.id : !user.organizationId && t.accountId === user.id,
  );
  const sessions = state.sessionsByUser[user.id] ?? [];
  const deviceTrials = state.deviceTrials.filter((t) => t.accountId === user.id);

  let scopedOrg = org;
  if (org && user.role === 'ORG_ADMIN') {
    const memberRecord = org.members.find((m) => m.userId === user.id);
    const branchId = memberRecord?.branchId;
    scopedOrg = {
      ...org,
      activityLogs: org.activityLogs.filter((a) => !a.scopeBranchId || a.scopeBranchId === branchId),
    };
  }

  const nowMs = Date.now();
  const startMs = state.publicBanner.startsAt ? Date.parse(state.publicBanner.startsAt) : NaN;
  const endMs = state.publicBanner.endsAt ? Date.parse(state.publicBanner.endsAt) : NaN;
  const withinSchedule =
    (Number.isNaN(startMs) || nowMs >= startMs) && (Number.isNaN(endMs) || nowMs <= endMs);
  const effectiveBanner = {
    ...state.publicBanner,
    enabled: Boolean(state.publicBanner.enabled && state.publicBanner.message && withinSchedule),
  };

  res.json({
    user: sanitizeUser(user),
    organization: scopedOrg,
    orders,
    subscriptions,
    licenses,
    deviceTrials,
    refunds,
    tickets,
    sessions,
    releases: state.releases.map(sanitizePublicRelease),
    taxConfig: state.taxConfig,
    paymentAccounts: state.paymentAccounts.filter((a) => a.active),
    payledger: getPayledgerPublicStatus(),
    publicBanner: effectiveBanner,
    maintenance: state.maintenance,
    knowledgeBase: state.knowledgeBase.filter((k) => k.published),
  });
});

portalRoutes.post('/api/v1/orders', requireAuth, async (req: AuthedRequest, res) => {
  const state = getState();
  const user = state.users.find((u) => u.id === req.auth!.userId);
  if (!user) {
    res.status(404).json({ error: 'Account not found.' });
    return;
  }
  const {
    items,
    paymentMethod,
    paymentAccountId,
    bankReference,
    payledgerProviderCode,
    mfsProvider,
    idempotencyKey,
    couponCode,
    displayCurrency,
  } = req.body as {
    items?: Array<{ productId: string; packageId: string; quantitySeats?: number }>;
    paymentMethod?: PaymentMethod;
    paymentAccountId?: unknown;
    bankReference?: unknown;
    payledgerProviderCode?: unknown;
    mfsProvider?: unknown;
    idempotencyKey?: unknown;
    couponCode?: unknown;
    displayCurrency?: unknown;
  };
  const resolvedRawProvider = payledgerProviderCode ?? mfsProvider;
  const normalizedProvider =
    typeof resolvedRawProvider === 'string' ? resolvedRawProvider.trim().toUpperCase() : resolvedRawProvider;

  if (!items || !Array.isArray(items) || items.length === 0 || items.length > 20) {
    res.status(400).json({ error: 'Provide between 1 and 20 software packages in your order.' });
    return;
  }

  const idem =
    typeof idempotencyKey === 'string' && idempotencyKey.trim()
      ? idempotencyKey.trim().slice(0, 64)
      : generateId('idem');
  const existing = state.orders.find(
    (o) => o.idempotencyKey === idem && o.accountId === user.id && o.status !== 'FAILED',
  );
  if (existing) {
    const existingLicenses = state.licenses.filter((l) => l.subscriptionId.startsWith(`sub_${existing.id}_`));
    const existingPayledger =
      existing.paymentMethod === 'PAYLEDGER' || existing.paymentMethod === 'DIRECT_MERCHANT'
        ? {
            orderId: existing.id,
            orderNumber: existing.orderNumber,
            invoiceId: existing.payledgerInvoiceId || existing.id,
            invoiceRef: existing.payledgerInvoiceRef || existing.bankReference || existing.id,
            providerCode: existing.payledgerProviderCode || 'BKASH',
            amountBdt:
              existing.payledgerAmountMinor !== undefined
                ? Number((existing.payledgerAmountMinor / 100).toFixed(2))
                : convertUsdAmount(existing.totalUsd, 'BDT'),
            receivingNumber: existing.payledgerReceivingNumber ?? null,
            accountHolder: existing.payledgerAccountHolder ?? null,
            accountType: existing.payledgerAccountType ?? null,
            expiresAt: existing.payledgerExpiresAt ?? null,
            checkoutUrl: existing.payledgerCheckoutUrl ?? null,
          }
        : null;
    res.json({
      order: existing,
      licenses: existingLicenses,
      licenseKey: existingLicenses[0]?.readableLicenseId ?? null,
      payledgerCheckoutUrl: existing.payledgerCheckoutUrl ?? null,
      payledger: existingPayledger,
      deduplicated: true,
    });
    return;
  }

  if (user.accountType === 'ORGANIZATION') {
    const org = state.organizations.find((o) => o.id === user.organizationId);
    if (user.role !== 'ORG_CEO' || !org || !hasActiveOrgAccess(org, user)) {
      res.status(403).json({ error: 'Only an active Organization CEO may authorize organization purchases.' });
      return;
    }
  }

  const isPayledgerMethod = paymentMethod === 'PAYLEDGER' || paymentMethod === 'DIRECT_MERCHANT';
  if (!isPayledgerMethod && paymentMethod !== 'MANUAL_BANK') {
    res.status(400).json({
      error: 'Select PayLedger Instant Pay or an approved Bank / Mobile Banking account to pay.',
    });
    return;
  }

  const activePaymentAccounts = state.paymentAccounts.filter((a) => a.active);
  let selectedPaymentAccount: (typeof activePaymentAccounts)[number] | undefined;

  if (paymentMethod === 'MANUAL_BANK') {
    if (activePaymentAccounts.length === 0) {
      res.status(400).json({
        error: 'No bank or mobile banking payment accounts are configured by the administrator yet.',
      });
      return;
    }
    selectedPaymentAccount =
      typeof paymentAccountId === 'string' && paymentAccountId.trim()
        ? activePaymentAccounts.find((a) => a.id === paymentAccountId.trim())
        : undefined;
    if (!selectedPaymentAccount) {
      res.status(400).json({ error: 'Select a valid Bank or Mobile Banking account to transfer payment to.' });
      return;
    }
    if (typeof bankReference !== 'string' || bankReference.trim().length < 4) {
      res.status(400).json({
        error: 'Transaction ID or Bank transfer reference number (min 4 characters) is required.',
      });
      return;
    }
  } else {
    const cfg = getPayledgerConfig();
    if (!cfg.enabled) {
      res.status(400).json({ error: 'PayLedger gateway is not enabled on this server yet.' });
      return;
    }
    if (!isValidPayledgerProvider(normalizedProvider)) {
      res.status(400).json({
        error: 'Select a valid PayLedger provider (BKASH, NAGAD, ROCKET, UPAY, or BANK).',
      });
      return;
    }
  }

  const orderItems: OrderLineItem[] = [];
  let subtotalUsd = 0;
  const nowIso = new Date().toISOString();

  for (const rawItem of items) {
    if (!rawItem || typeof rawItem.productId !== 'string' || typeof rawItem.packageId !== 'string') {
      res.status(400).json({ error: 'Invalid cart item payload.' });
      return;
    }
    const product = state.products.find((p) => p.id === rawItem.productId);
    const pkg = product?.packages.find((pk) => pk.id === rawItem.packageId);
    if (!product || !pkg) {
      res.status(400).json({ error: 'Invalid product or package selection.' });
      return;
    }
    const snapshot: CommercialSnapshot = {
      productName: product.name,
      packageName: pkg.name,
      billingType: pkg.billingType,
      billingCycle: pkg.billingCycle,
      priceUsd: pkg.priceUsd,
      deviceLimit: pkg.deviceLimit,
      userSeatLimit: pkg.userSeatLimit,
      offlineGraceDays: pkg.offlineGraceDays,
      features: [...pkg.features],
      refundPolicySummary: '14-day policy-based refund subject to Super Admin review',
      capturedAt: nowIso,
    };
    subtotalUsd += pkg.priceUsd;
    orderItems.push({
      id: generateId('itm'),
      productId: product.id,
      packageId: pkg.id,
      quantitySeats: pkg.userSeatLimit,
      commercialSnapshot: snapshot,
    });
  }

  subtotalUsd = Number(subtotalUsd.toFixed(2));
  let appliedCoupon: DiscountCoupon | undefined;
  let discountUsd = 0;
  const normalizedCoupon = typeof couponCode === 'string' ? couponCode.trim().toUpperCase() : '';
  if (normalizedCoupon) {
    const found = state.coupons.find((c) => c.code === normalizedCoupon);
    if (!found || !found.active || (found.maxUses !== undefined && found.usedCount >= found.maxUses)) {
      res.status(400).json({ error: 'Promo code is invalid, inactive, or has reached its usage limit.' });
      return;
    }
    appliedCoupon = found;
    discountUsd = Number(((subtotalUsd * found.discountPercent) / 100).toFixed(2));
  }

  const taxableAmount = Math.max(0, Number((subtotalUsd - discountUsd).toFixed(2)));
  const taxApplied = state.taxConfig.enabled && state.taxConfig.ratePercent > 0;
  const taxUsd = taxApplied
    ? Number(((taxableAmount * state.taxConfig.ratePercent) / 100).toFixed(2))
    : 0;
  const totalUsd = Number((taxableAmount + taxUsd).toFixed(2));

  const rawCur = typeof displayCurrency === 'string' ? displayCurrency.trim().toUpperCase() : 'BDT';
  const curMeta = isSupportedCurrencyCode(rawCur) ? resolveCurrency(rawCur) : resolveCurrency('BDT');
  const displayTotal = convertUsdAmount(totalUsd, curMeta.code);

  const orderId = generateId('ord');
  let orderNumber = `ORD-2026-${crypto.randomInt(1200, 9999)}`;
  while (state.orders.some((o) => o.orderNumber === orderNumber)) {
    orderNumber = `ORD-2026-${crypto.randomInt(10000, 99999)}`;
  }

  if (isPayledgerMethod && isValidPayledgerProvider(normalizedProvider)) {
    const bdtTotal = convertUsdAmount(totalUsd, 'BDT');
    const expectedAmountMinor = Math.max(100, Math.round(bdtTotal * 100));
    let invoiceResult: Awaited<ReturnType<typeof createPayledgerInvoice>>;
    try {
      invoiceResult = await createPayledgerInvoice({
        businessRef: orderNumber,
        customerRef: user.id,
        expectedAmountMinor,
        currency: 'BDT',
        providerCode: normalizedProvider,
        idempotencyKey: idem,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'PayLedger gateway error.';
      if (/not found or inactive/i.test(msg)) {
        res.status(400).json({
          error: `${normalizedProvider} channel is not active on PayLedger yet. Please select bKash, Nagad, Rocket, or Upay.`,
        });
        return;
      }
      res.status(502).json({
        error: `PayLedger invoice creation failed: ${msg}`,
      });
      return;
    }

    if (appliedCoupon) {
      appliedCoupon.usedCount += 1;
    }

    const order: Order = {
      id: orderId,
      orderNumber,
      accountId: user.id,
      organizationId: user.organizationId,
      items: orderItems,
      subtotalUsd,
      discountCode: appliedCoupon ? appliedCoupon.code : undefined,
      discountUsd: discountUsd > 0 ? discountUsd : undefined,
      taxLabel: taxApplied ? state.taxConfig.label : undefined,
      taxPercent: taxApplied ? state.taxConfig.ratePercent : undefined,
      taxUsd: taxUsd > 0 ? taxUsd : undefined,
      totalUsd,
      displayCurrency: curMeta.code,
      displayCurrencySymbol: curMeta.symbol,
      displayTotal,
      displayRateUsed: curMeta.rateFromUsd,
      paymentMethod: paymentMethod === 'DIRECT_MERCHANT' ? 'DIRECT_MERCHANT' : 'PAYLEDGER',
      paymentAccountLabel: `PayLedger (${normalizedProvider})`,
      bankReference: invoiceResult.invoiceRef || invoiceResult.invoiceId,
      payledgerInvoiceId: invoiceResult.invoiceId,
      payledgerInvoiceRef: invoiceResult.invoiceRef,
      payledgerCheckoutUrl: invoiceResult.checkoutUrl,
      payledgerProviderCode: normalizedProvider,
      payledgerPaymentChannel: invoiceResult.paymentChannel,
      payledgerStatus: invoiceResult.status,
      payledgerAmountMinor: expectedAmountMinor,
      payledgerCurrency: 'BDT',
      payledgerReceivingNumber: invoiceResult.receivingNumber,
      payledgerAccountHolder: invoiceResult.accountHolder,
      payledgerAccountType: invoiceResult.accountType,
      payledgerExpiresAt: invoiceResult.expiresAt,
      status: 'PENDING_VERIFICATION',
      idempotencyKey: idem,
      createdAt: nowIso,
    };

    state.orders.unshift(order);
    appendAuditLog(state, {
      actorId: user.id,
      actorName: user.fullName,
      actorRole: user.role,
      action: 'PAYLEDGER_INVOICE_CREATED',
      targetType: 'ORDER',
      targetId: order.id,
      summary: `Created PayLedger invoice ${order.payledgerInvoiceRef || order.payledgerInvoiceId} for ${order.orderNumber} (৳${invoiceResult.amountBdt} BDT via ${normalizedProvider}).`,
    });
    saveState(state);
    res.status(201).json({
      order,
      licenses: [],
      licenseKey: null,
      payledgerCheckoutUrl: order.payledgerCheckoutUrl ?? null,
      payledger: {
        orderId: order.id,
        orderNumber: order.orderNumber,
        invoiceId: invoiceResult.invoiceId,
        invoiceRef: invoiceResult.invoiceRef,
        providerCode: normalizedProvider,
        amountBdt: invoiceResult.amountBdt,
        receivingNumber: invoiceResult.receivingNumber,
        accountHolder: invoiceResult.accountHolder,
        accountType: invoiceResult.accountType,
        expiresAt: invoiceResult.expiresAt,
        checkoutUrl: invoiceResult.checkoutUrl ?? null,
      },
      deduplicated: false,
    });
    return;
  }

  if (appliedCoupon) {
    appliedCoupon.usedCount += 1;
  }

  const order: Order = {
    id: orderId,
    orderNumber,
    accountId: user.id,
    organizationId: user.organizationId,
    items: orderItems,
    subtotalUsd,
    discountCode: appliedCoupon ? appliedCoupon.code : undefined,
    discountUsd: discountUsd > 0 ? discountUsd : undefined,
    taxLabel: taxApplied ? state.taxConfig.label : undefined,
    taxPercent: taxApplied ? state.taxConfig.ratePercent : undefined,
    taxUsd: taxUsd > 0 ? taxUsd : undefined,
    totalUsd,
    displayCurrency: curMeta.code,
    displayCurrencySymbol: curMeta.symbol,
    displayTotal,
    displayRateUsed: curMeta.rateFromUsd,
    paymentMethod: 'MANUAL_BANK',
    paymentAccountId: selectedPaymentAccount!.id,
    paymentAccountLabel: `${selectedPaymentAccount!.providerName} (${selectedPaymentAccount!.accountNumber})`,
    bankReference: (bankReference as string).trim().slice(0, 64),
    status: 'PENDING_VERIFICATION',
    idempotencyKey: idem,
    createdAt: nowIso,
  };

  state.orders.unshift(order);

  appendAuditLog(state, {
    actorId: user.id,
    actorName: user.fullName,
    actorRole: user.role,
    action: 'MANUAL_PAYMENT_SUBMITTED',
    targetType: 'ORDER',
    targetId: order.id,
    summary: `Bank/MFS payment ${order.orderNumber} ($${order.totalUsd} / ${curMeta.symbol}${displayTotal} ${curMeta.code}) to ${order.paymentAccountLabel} queued as PENDING_VERIFICATION (Ref: ${order.bankReference}).`,
  });

  saveState(state);
  res.status(201).json({
    order,
    licenses: [],
    licenseKey: null,
    payledgerCheckoutUrl: null,
    deduplicated: false,
  });
});

portalRoutes.post('/api/v1/orders/:orderId/payledger-submit', requireAuth, async (req: AuthedRequest, res) => {
  const state = getState();
  const user = state.users.find((u) => u.id === req.auth!.userId);
  const order = state.orders.find((o) => o.id === req.params.orderId);
  if (!user || !order) {
    res.status(404).json({ error: 'PayLedger order not found.' });
    return;
  }
  const org = order.organizationId
    ? state.organizations.find((o) => o.id === order.organizationId)
    : undefined;
  const isOwner = !order.organizationId && order.accountId === user.id;
  const isOrgMember = Boolean(org && hasActiveOrgAccess(org, user));
  if (!isOwner && !isOrgMember) {
    res.status(403).json({ error: 'Tenant isolation violation blocked.' });
    return;
  }

  const invoiceRef = order.payledgerInvoiceRef || order.bankReference || order.payledgerInvoiceId;
  if (
    (order.paymentMethod !== 'PAYLEDGER' && order.paymentMethod !== 'DIRECT_MERCHANT') ||
    !invoiceRef
  ) {
    res.status(400).json({ error: 'This order does not have an active PayLedger invoice.' });
    return;
  }

  if (order.status === 'CONFIRMED') {
    const existingLicenses = state.licenses.filter((l) => l.subscriptionId.startsWith(`sub_${order.id}_`));
    res.json({
      order,
      licenses: existingLicenses,
      licenseKey: existingLicenses[0]?.readableLicenseId ?? null,
      verificationOutcome: 'PAID',
      paymentStatus: order.payledgerStatus ?? 'PAID',
      reason: null,
    });
    return;
  }

  if (order.status !== 'PENDING_VERIFICATION') {
    res.status(400).json({ error: `Order ${order.orderNumber} is ${order.status} and cannot accept payment proof.` });
    return;
  }

  const { providerCode, senderNumber, submittedTxId } = req.body as {
    providerCode?: unknown;
    senderNumber?: unknown;
    submittedTxId?: unknown;
  };
  const resolvedProv =
    typeof providerCode === 'string' && providerCode.trim()
      ? providerCode.trim().toUpperCase()
      : order.payledgerProviderCode || 'BKASH';

  if (typeof senderNumber !== 'string' || senderNumber.trim().length < 6) {
    res.status(400).json({ error: 'Valid sender mobile number is required.' });
    return;
  }
  const cleanTxId = typeof submittedTxId === 'string' ? submittedTxId.trim() : '';

  try {
    const plResult = await submitPayledgerAttempt({
      invoiceRef,
      providerCode: resolvedProv,
      senderNumber: senderNumber.trim(),
      submittedTxId: cleanTxId || null,
    });

    if (plResult.invoice?.payment_status) {
      order.payledgerStatus = plResult.invoice.payment_status;
    }
    if (plResult.invoice?.settled_transaction_id) {
      order.payledgerTxId = plResult.invoice.settled_transaction_id;
    } else if (cleanTxId) {
      order.payledgerTxId = cleanTxId;
    }

    let issuedLicenses: ReturnType<typeof provisionEntitlementsForOrder> = [];
    const paidTokens = new Set(['PAID', 'SETTLED', 'COMPLETED']);
    const isPaid =
      paidTokens.has((plResult.invoice?.status || '').toUpperCase()) ||
      paidTokens.has((plResult.invoice?.payment_status || '').toUpperCase()) ||
      paidTokens.has((plResult.status || '').toUpperCase()) ||
      paidTokens.has((plResult.paymentStatus || '').toUpperCase()) ||
      paidTokens.has((plResult.verificationOutcome || '').toUpperCase());
    const terminalFailure =
      plResult.invoice?.status === 'REJECTED' ||
      plResult.invoice?.status === 'EXPIRED' ||
      plResult.invoice?.payment_status === 'REJECTED' ||
      plResult.invoice?.payment_status === 'EXPIRED';

    if (isPaid && order.status === 'PENDING_VERIFICATION') {
      order.status = 'CONFIRMED';
      order.payledgerStatus = 'PAID';
      delete order.payledgerRejectionReason;
      order.verifiedAt = new Date().toISOString();
      order.verifiedBy = `PayLedger (${resolvedProv} Auto-Verified)`;
      issuedLicenses = provisionEntitlementsForOrder(order, user.fullName);
      appendAuditLog(state, {
        actorId: user.id,
        actorName: user.fullName,
        actorRole: user.role,
        action: 'PAYLEDGER_PAYMENT_CONFIRMED',
        targetType: 'ORDER',
        targetId: order.id,
        summary: `Order ${order.orderNumber} auto-verified via PayLedger (${invoiceRef}; Tx: ${order.payledgerTxId || 'MATCHED'}).`,
      });
    } else if (terminalFailure && order.status === 'PENDING_VERIFICATION') {
      const failStatus =
        plResult.invoice?.status === 'REJECTED' || plResult.invoice?.payment_status === 'REJECTED'
          ? 'REJECTED'
          : 'EXPIRED';
      order.status = 'FAILED';
      order.payledgerStatus = failStatus;
      order.verifiedAt = new Date().toISOString();
      order.verifiedBy = `PayLedger (${failStatus})`;
      if (typeof plResult.reason === 'string' && plResult.reason.trim()) {
        order.payledgerRejectionReason = plResult.reason.trim();
      }
      if (order.discountCode) {
        const coupon = state.coupons.find((c) => c.code === order.discountCode);
        if (coupon && coupon.usedCount > 0) {
          coupon.usedCount -= 1;
        }
      }
    }
    saveState(state);

    res.json({
      order,
      licenses: issuedLicenses,
      licenseKey: issuedLicenses[0]?.readableLicenseId ?? null,
      verificationOutcome: plResult.verificationOutcome ?? null,
      paymentStatus: plResult.invoice?.payment_status ?? order.payledgerStatus ?? null,
      reason: plResult.reason ?? null,
    });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Verification submission failed.' });
  }
});

async function syncOrderStatusWithPayledger(
  state: ReturnType<typeof getState>,
  order: Order,
  actorName: string,
) {
  const invoiceRef = order.payledgerInvoiceRef || order.bankReference || order.payledgerInvoiceId;
  if (
    order.status !== 'PENDING_VERIFICATION' ||
    (order.paymentMethod !== 'PAYLEDGER' && order.paymentMethod !== 'DIRECT_MERCHANT') ||
    !invoiceRef ||
    !getPayledgerConfig().enabled
  ) {
    return null;
  }

  const prevPayledgerStatus = order.payledgerStatus;
  const prevTxId = order.payledgerTxId;

  const plStatus = await getPayledgerInvoiceStatus(invoiceRef);
  if (plStatus.payment_status) {
    order.payledgerStatus = plStatus.payment_status;
  }
  if (plStatus.settled_transaction_id) {
    order.payledgerTxId = plStatus.settled_transaction_id;
  }

  const paidSyncTokens = new Set(['PAID', 'SETTLED', 'COMPLETED']);
  if (
    paidSyncTokens.has((plStatus.status || '').toUpperCase()) ||
    paidSyncTokens.has((plStatus.payment_status || '').toUpperCase())
  ) {
    order.status = 'CONFIRMED';
    order.payledgerStatus = 'PAID';
    delete order.payledgerRejectionReason;
    order.verifiedAt = plStatus.paid_at || new Date().toISOString();
    order.verifiedBy = 'PayLedger (Status Sync Confirmed)';
    const issued = provisionEntitlementsForOrder(order, actorName);
    appendAuditLog(state, {
      actorId: 'payledger_sync',
      actorName: 'PayLedger Status Sync',
      actorRole: 'SYSTEM',
      action: 'PAYLEDGER_PAYMENT_CONFIRMED',
      targetType: 'ORDER',
      targetId: order.id,
      summary: `Order ${order.orderNumber} confirmed via PayLedger status sync (${invoiceRef}).`,
    });
    saveState(state);
    return { plStatus, issued };
  }

  if (
    plStatus.status === 'REJECTED' ||
    plStatus.status === 'EXPIRED' ||
    plStatus.payment_status === 'REJECTED' ||
    plStatus.payment_status === 'EXPIRED'
  ) {
    const failStatus =
      plStatus.status === 'REJECTED' || plStatus.payment_status === 'REJECTED' ? 'REJECTED' : 'EXPIRED';
    order.status = 'FAILED';
    order.payledgerStatus = failStatus;
    order.verifiedAt = new Date().toISOString();
    order.verifiedBy = `PayLedger (${failStatus})`;
    if (order.discountCode) {
      const coupon = state.coupons.find((c) => c.code === order.discountCode);
      if (coupon && coupon.usedCount > 0) {
        coupon.usedCount -= 1;
      }
    }
    saveState(state);
    return { plStatus, issued: [] };
  }

  if (order.payledgerStatus !== prevPayledgerStatus || order.payledgerTxId !== prevTxId) {
    saveState(state);
  }

  return { plStatus, issued: [] };
}

portalRoutes.get('/api/v1/orders/:orderId/payledger-checkout', requireAuth, async (req: AuthedRequest, res) => {
  const state = getState();
  const user = state.users.find((u) => u.id === req.auth!.userId);
  const order = state.orders.find((o) => o.id === req.params.orderId);
  if (!user || !order) {
    res.status(404).json({ error: 'Order not found.' });
    return;
  }
  const org = order.organizationId
    ? state.organizations.find((o) => o.id === order.organizationId)
    : undefined;
  const isOwner = !order.organizationId && order.accountId === user.id;
  const isOrgMember = Boolean(org && hasActiveOrgAccess(org, user));
  if (!isOwner && !isOrgMember) {
    res.status(403).json({ error: 'Tenant isolation violation blocked.' });
    return;
  }
  const invoiceRef = order.payledgerInvoiceRef || order.bankReference || order.payledgerInvoiceId;
  if (!invoiceRef) {
    res.status(404).json({ error: 'PayLedger invoice reference not found.' });
    return;
  }

  let liveSession = null;
  try {
    liveSession = await getPayledgerCheckoutSession(invoiceRef);
  } catch {
    liveSession = null;
  }

  if (
    liveSession &&
    order.status === 'PENDING_VERIFICATION' &&
    ['PAID', 'SETTLED', 'COMPLETED'].includes((liveSession.invoice.status || '').toUpperCase())
  ) {
    order.status = 'CONFIRMED';
    order.payledgerStatus = 'PAID';
    delete order.payledgerRejectionReason;
    order.verifiedAt = new Date().toISOString();
    order.verifiedBy = 'PayLedger (Live Checkout Confirmed)';
    if (liveSession.invoice.settledTxId) {
      order.payledgerTxId = liveSession.invoice.settledTxId;
    }
    const issued = provisionEntitlementsForOrder(order, user.fullName);
    saveState(state);
    res.json({
      order,
      licenses: issued,
      licenseKey: issued[0]?.readableLicenseId ?? null,
      session: liveSession,
    });
    return;
  }

  const fallbackProvider = order.payledgerProviderCode || 'BKASH';
  const session = liveSession ?? {
    invoice: {
      invoiceRef,
      businessRef: order.orderNumber,
      businessName: 'Dhroon Digital Store',
      expectedAmountMinor:
        order.payledgerAmountMinor ?? Math.round(convertUsdAmount(order.totalUsd, 'BDT') * 100),
      currency: 'BDT',
      paymentChannel: order.payledgerPaymentChannel || 'MFS_TRANSFER',
      status: order.status === 'CONFIRMED' ? 'PAID' : 'UNPAID',
      paymentStatus: order.payledgerStatus || 'PENDING_VERIFICATION',
      lockedProviderCode: fallbackProvider,
      lockedProviderName: fallbackProvider,
      expiresAt: order.payledgerExpiresAt ?? null,
      settledTxId: order.payledgerTxId ?? null,
    },
    paymentOptions: order.payledgerReceivingNumber
      ? [
          {
            providerCode: fallbackProvider,
            providerName: fallbackProvider,
            providerType: fallbackProvider === 'BANK' ? 'BANK' : 'MFS',
            accounts: [
              {
                id: 'primary',
                accountNumber: order.payledgerReceivingNumber,
                accountHolderName: order.payledgerAccountHolder ?? null,
                accountType: order.payledgerAccountType || 'PERSONAL',
              },
            ],
          },
        ]
      : [],
    lastAttempt: null,
  };

  const existingLicenses = state.licenses.filter((l) => l.subscriptionId.startsWith(`sub_${order.id}_`));
  res.json({
    order,
    licenses: existingLicenses,
    licenseKey: existingLicenses[0]?.readableLicenseId ?? null,
    session,
  });
});

portalRoutes.get('/api/v1/orders/:orderId/payledger-status', requireAuth, async (req: AuthedRequest, res) => {
  const state = getState();
  const user = state.users.find((u) => u.id === req.auth!.userId);
  const order = state.orders.find((o) => o.id === req.params.orderId);
  if (!user || !order) {
    res.status(404).json({ error: 'Order not found.' });
    return;
  }
  const org = order.organizationId
    ? state.organizations.find((o) => o.id === order.organizationId)
    : undefined;
  const isOwner = !order.organizationId && order.accountId === user.id;
  const isOrgMember = Boolean(org && hasActiveOrgAccess(org, user));
  if (!isOwner && !isOrgMember) {
    res.status(403).json({ error: 'Tenant isolation violation blocked.' });
    return;
  }
  const invoiceRef = order.payledgerInvoiceRef || order.bankReference || order.payledgerInvoiceId;
  if (!invoiceRef) {
    res.status(404).json({ error: 'PayLedger invoice reference not found.' });
    return;
  }

  if (order.status === 'CONFIRMED') {
    const existingLicenses = state.licenses.filter((l) => l.subscriptionId.startsWith(`sub_${order.id}_`));
    res.json({
      order,
      licenses: existingLicenses,
      licenseKey: existingLicenses[0]?.readableLicenseId ?? null,
      payledgerStatus: 'PAID',
      paymentStatus: order.payledgerStatus ?? 'PAID',
    });
    return;
  }

  try {
    const synced = await syncOrderStatusWithPayledger(state, order, user.fullName);
    const licenses = state.licenses.filter((l) => l.subscriptionId.startsWith(`sub_${order.id}_`));
    res.json({
      order,
      licenses,
      licenseKey: licenses[0]?.readableLicenseId ?? null,
      payledgerStatus: synced?.plStatus.status ?? order.payledgerStatus ?? order.status,
      paymentStatus: synced?.plStatus.payment_status ?? order.payledgerStatus ?? null,
    });
  } catch (err) {
    res.status(502).json({ error: err instanceof Error ? err.message : 'Unable to fetch status.' });
  }
});

portalRoutes.get('/api/v1/orders/:orderId/status', requireAuth, async (req: AuthedRequest, res) => {
  const state = getState();
  const user = state.users.find((u) => u.id === req.auth!.userId);
  const order = state.orders.find((o) => o.id === req.params.orderId);
  if (!user || !order) {
    res.status(404).json({ error: 'Order not found.' });
    return;
  }
  const org = order.organizationId
    ? state.organizations.find((o) => o.id === order.organizationId)
    : undefined;
  const isOwner = !order.organizationId && order.accountId === user.id;
  const isOrgMember = Boolean(org && hasActiveOrgAccess(org, user));
  if (!isOwner && !isOrgMember) {
    res.status(403).json({ error: 'Tenant isolation violation blocked.' });
    return;
  }

  try {
    await syncOrderStatusWithPayledger(state, order, user.fullName);
  } catch {
    // Non-blocking fallback: still return local persisted order state if PayLedger is temporarily unreachable
  }

  const licenses = state.licenses.filter((l) => l.subscriptionId.startsWith(`sub_${order.id}_`));
  res.json({
    order,
    licenses,
    licenseKey: licenses[0]?.readableLicenseId ?? null,
  });
});

portalRoutes.post('/api/v1/subscriptions/:id/toggle-autorenew', requireAuth, (req: AuthedRequest, res) => {
  const state = getState();
  const user = state.users.find((u) => u.id === req.auth!.userId);
  const sub = state.subscriptions.find((s) => s.id === req.params.id);
  if (!user || !sub) {
    res.status(404).json({ error: 'Subscription not found.' });
    return;
  }
  const subOrg = sub.organizationId ? state.organizations.find((o) => o.id === sub.organizationId) : undefined;
  const isPersonalOwner = !sub.organizationId && sub.accountId === user.id;
  const isActiveOrgMember = Boolean(subOrg && hasActiveOrgAccess(subOrg, user));
  if (!isPersonalOwner && !isActiveOrgMember) {
    res.status(403).json({ error: 'Tenant access denied.' });
    return;
  }
  if (sub.status !== 'ACTIVE') {
    res.status(400).json({ error: `Cannot update auto-renewal while subscription is ${sub.status}.` });
    return;
  }
  if (sub.billingType === 'LIFETIME') {
    res.status(400).json({ error: 'Lifetime licenses do not have recurring auto-renewal.' });
    return;
  }
  sub.autoRenew = !sub.autoRenew;
  appendAuditLog(state, {
    actorId: user.id,
    actorName: user.fullName,
    actorRole: user.role,
    action: 'SUBSCRIPTION_AUTORENEW_UPDATED',
    targetType: 'SUBSCRIPTION',
    targetId: sub.id,
    summary: `Set auto-renewal to ${sub.autoRenew ? 'Enabled' : 'Disabled'} for ${sub.productName}.`,
  });
  saveState(state);
  res.json({ subscription: sub });
});

portalRoutes.post('/api/v1/subscriptions/:id/change-plan', requireAuth, (req: AuthedRequest, res) => {
  const state = getState();
  const user = state.users.find((u) => u.id === req.auth!.userId);
  const sub = state.subscriptions.find((s) => s.id === req.params.id);
  if (!user || !sub) {
    res.status(404).json({ error: 'Subscription not found.' });
    return;
  }
  const subOrg = sub.organizationId ? state.organizations.find((o) => o.id === sub.organizationId) : undefined;
  const isPersonalOwner = !sub.organizationId && sub.accountId === user.id;
  const isActiveOrgCeo = Boolean(subOrg && hasActiveOrgAccess(subOrg, user) && user.role === 'ORG_CEO');
  if (!isPersonalOwner && !isActiveOrgCeo) {
    res.status(403).json({ error: 'Only the subscription owner or active Organization CEO may change plans.' });
    return;
  }
  if (sub.status !== 'ACTIVE') {
    res.status(400).json({ error: `Only ACTIVE subscriptions may change plans (current status: ${sub.status}).` });
    return;
  }
  const { targetPackageId } = req.body as { targetPackageId?: unknown };
  const product = state.products.find((p) => p.id === sub.productId);
  const targetPkg =
    typeof targetPackageId === 'string' ? product?.packages.find((pk) => pk.id === targetPackageId) : undefined;
  if (!product || !targetPkg) {
    res.status(400).json({ error: 'Target package not found.' });
    return;
  }
  if (targetPkg.id === sub.packageId) {
    res.status(400).json({ error: 'Subscription is already on this package.' });
    return;
  }

  const isUpgrade = targetPkg.priceUsd >= sub.purchasedSnapshot.priceUsd;
  if (isUpgrade) {
    const now = new Date();
    const nowIso = now.toISOString();
    const isLifetime = targetPkg.billingType === 'LIFETIME';
    const durationDays = targetPkg.billingCycle === 'MONTHLY' ? 30 : 365;
    const nextExpiresAt = isLifetime
      ? undefined
      : new Date(now.getTime() + durationDays * 86400_000).toISOString();
    const nextUpdateUntil = isLifetime
      ? new Date(now.getTime() + (targetPkg.lifetimeFreeUpdateMonths ?? 12) * 30 * 86400_000).toISOString()
      : nextExpiresAt;

    sub.packageId = targetPkg.id;
    sub.packageName = targetPkg.name;
    sub.billingType = targetPkg.billingType;
    sub.autoRenew = !isLifetime;
    sub.expiresAt = nextExpiresAt;
    sub.updateEntitlementUntil = nextUpdateUntil;
    sub.scheduledDowngradePackageId = undefined;
    sub.scheduledDowngradePackageName = undefined;
    sub.purchasedSnapshot = {
      ...sub.purchasedSnapshot,
      packageName: targetPkg.name,
      billingType: targetPkg.billingType,
      billingCycle: targetPkg.billingCycle,
      priceUsd: targetPkg.priceUsd,
      deviceLimit: targetPkg.deviceLimit,
      userSeatLimit: targetPkg.userSeatLimit,
      offlineGraceDays: targetPkg.offlineGraceDays,
      features: [...targetPkg.features],
      capturedAt: nowIso,
    };
    const lic = state.licenses.find((l) => l.subscriptionId === sub.id);
    if (lic) {
      lic.deviceLimit = targetPkg.deviceLimit;
      lic.offlineGraceDays = targetPkg.offlineGraceDays;
    }
    appendAuditLog(state, {
      actorId: user.id,
      actorName: user.fullName,
      actorRole: user.role,
      action: 'SUBSCRIPTION_UPGRADED',
      targetType: 'SUBSCRIPTION',
      targetId: sub.id,
      summary: `Immediate upgrade to ${targetPkg.name} for ${sub.productName} after confirmed payment.`,
    });
  } else {
    sub.scheduledDowngradePackageId = targetPkg.id;
    sub.scheduledDowngradePackageName = targetPkg.name;
    appendAuditLog(state, {
      actorId: user.id,
      actorName: user.fullName,
      actorRole: user.role,
      action: 'SUBSCRIPTION_DOWNGRADE_SCHEDULED',
      targetType: 'SUBSCRIPTION',
      targetId: sub.id,
      summary: `Scheduled downgrade to ${targetPkg.name} at next billing cycle for ${sub.productName}.`,
    });
  }
  saveState(state);
  res.json({ subscription: sub, mode: isUpgrade ? 'IMMEDIATE_UPGRADE' : 'NEXT_CYCLE_DOWNGRADE' });
});

portalRoutes.post('/api/v1/refunds', requireAuth, (req: AuthedRequest, res) => {
  const state = getState();
  const user = state.users.find((u) => u.id === req.auth!.userId);
  const { orderId, subscriptionId, reason } = req.body as {
    orderId?: unknown;
    subscriptionId?: unknown;
    reason?: unknown;
  };
  if (
    !user ||
    typeof orderId !== 'string' ||
    typeof subscriptionId !== 'string' ||
    typeof reason !== 'string' ||
    reason.trim().length < 8
  ) {
    res.status(400).json({ error: 'Order, subscription, and detailed reason are required.' });
    return;
  }
  const order = state.orders.find((o) => o.id === orderId);
  const sub = state.subscriptions.find((s) => s.id === subscriptionId);
  const ownsOrder =
    order &&
    (order.accountId === user.id ||
      (user.organizationId && order.organizationId === user.organizationId && user.role === 'ORG_CEO'));
  const ownsSub =
    sub &&
    (sub.accountId === user.id ||
      (user.organizationId && sub.organizationId === user.organizationId && user.role === 'ORG_CEO'));

  if (!order || !sub || !ownsOrder || !ownsSub) {
    res.status(403).json({ error: 'Matching confirmed order and subscription for your account were not found.' });
    return;
  }
  if (order.status !== 'CONFIRMED') {
    res.status(400).json({ error: `Only CONFIRMED orders may request refunds (status: ${order.status}).` });
    return;
  }
  const isOrderScopedSub = sub.id.startsWith('sub_ord_');
  const matchesByOrderId = sub.id.startsWith(`sub_${order.id}_`);
  const matchesByLegacySnapshot =
    !isOrderScopedSub &&
    sub.accountId === order.accountId &&
    sub.organizationId === order.organizationId &&
    order.items.some(
      (it) =>
        it.productId === sub.productId &&
        it.packageId === sub.packageId &&
        it.commercialSnapshot.capturedAt === sub.purchasedSnapshot.capturedAt,
    );
  const subBelongsToOrder = matchesByOrderId || matchesByLegacySnapshot;
  if (!subBelongsToOrder) {
    res.status(400).json({ error: 'Selected subscription does not belong to this order.' });
    return;
  }
  const alreadyRequested = state.refundRequests.some(
    (r) => r.orderId === order.id && r.subscriptionId === sub.id && r.status !== 'REJECTED',
  );
  if (alreadyRequested) {
    res.status(409).json({ error: 'A refund request has already been filed for this subscription.' });
    return;
  }

  const alreadyApprovedForOrder = state.refundRequests
    .filter((r) => r.orderId === order.id && r.status === 'APPROVED')
    .reduce((sum, r) => sum + r.amountUsd, 0);
  const remainingRefundable = Math.max(0, Number((order.totalUsd - alreadyApprovedForOrder).toFixed(2)));
  const refundAmountUsd =
    order.items.length === 1
      ? remainingRefundable
      : Math.min(remainingRefundable, sub.purchasedSnapshot.priceUsd);

  const refund: RefundRequest = {
    id: generateId('ref'),
    orderId: order.id,
    orderNumber: order.orderNumber,
    subscriptionId: sub.id,
    productName: sub.productName,
    accountId: user.id,
    amountUsd: refundAmountUsd,
    reason: reason.trim().slice(0, 500),
    status: 'PENDING',
    createdAt: new Date().toISOString(),
  };
  state.refundRequests.unshift(refund);
  appendAuditLog(state, {
    actorId: user.id,
    actorName: user.fullName,
    actorRole: user.role,
    action: 'REFUND_REQUESTED',
    targetType: 'REFUND',
    targetId: refund.id,
    summary: `Customer requested refund for ${sub.productName} (${order.orderNumber}).`,
  });
  saveState(state);
  res.status(201).json({ refund });
});

portalRoutes.post('/api/v1/licenses/:id/activate-device', requireAuth, (req: AuthedRequest, res) => {
  const state = getState();
  const user = state.users.find((u) => u.id === req.auth!.userId);
  const lic = state.licenses.find((l) => l.id === req.params.id);
  if (!user || !lic) {
    res.status(404).json({ error: 'License not found.' });
    return;
  }
  const licOrg = lic.organizationId ? state.organizations.find((o) => o.id === lic.organizationId) : undefined;
  const isPersonalOwner = !lic.organizationId && lic.accountId === user.id;
  const isActiveOrgMember = Boolean(licOrg && hasActiveOrgAccess(licOrg, user));
  if (!isPersonalOwner && !isActiveOrgMember) {
    res.status(403).json({ error: 'Tenant isolation violation blocked.' });
    return;
  }
  if (lic.status !== 'ACTIVE') {
    res.status(403).json({ error: `License is ${lic.status}. Activation blocked.` });
    return;
  }
  const activeDevices = lic.devices.filter((d) => d.status === 'ACTIVE');

  const { deviceName, osVersion, machineId } = req.body as {
    deviceName?: unknown;
    osVersion?: unknown;
    machineId?: unknown;
  };
  if (typeof deviceName !== 'string' || deviceName.trim().length < 2 || deviceName.trim().length > 64) {
    res.status(400).json({ error: 'Workstation name is required.' });
    return;
  }
  const cleanMachineId =
    typeof machineId === 'string' && /^[a-zA-Z0-9._:-]{6,128}$/.test(machineId.trim())
      ? machineId.trim()
      : undefined;
  const nowIso = new Date().toISOString();
  const shortMachineKey = cleanMachineId ? cleanMachineId.slice(0, 32) : undefined;
  const existingBoundDevice = shortMachineKey
    ? activeDevices.find((d) => d.deviceId.toLowerCase() === shortMachineKey.toLowerCase())
    : undefined;

  const newDevice = existingBoundDevice
    ? (() => {
        existingBoundDevice.deviceName = deviceName.trim().toUpperCase();
        existingBoundDevice.lastValidatedAt = nowIso;
        return existingBoundDevice;
      })()
    : {
        id: generateId('dev'),
        deviceId: shortMachineKey ?? `WIN-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
        deviceName: deviceName.trim().toUpperCase(),
        osVersion:
          typeof osVersion === 'string' && osVersion.trim() ? osVersion.trim().slice(0, 64) : 'Windows 11 Pro 24H2',
        hardwareFingerprint: `HWFP-${crypto.randomBytes(2).toString('hex').toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`,
        status: 'ACTIVE' as const,
        activatedAt: nowIso,
        lastValidatedAt: nowIso,
      };

  if (!existingBoundDevice) {
    if (activeDevices.length >= lic.deviceLimit) {
      res.status(409).json({
        error: `Device limit reached (${activeDevices.length}/${lic.deviceLimit}). Deactivate or replace an existing computer first.`,
      });
      return;
    }
    lic.devices.push(newDevice);
  }
  lic.lastOnlineValidationAt = nowIso;

  if (cleanMachineId) {
    const trial = state.deviceTrials.find(
      (t) => t.productId === lic.productId && t.machineId === cleanMachineId,
    );
    if (trial) {
      trial.status = 'PAID_CONVERTED';
      trial.forceLockedByAdmin = false;
      trial.lockReason = undefined;
      trial.linkedLicenseId = lic.id;
      trial.lastSeenAt = nowIso;
    }
  }

  appendAuditLog(state, {
    actorId: user.id,
    actorName: user.fullName,
    actorRole: user.role,
    action: 'DEVICE_ACTIVATED',
    targetType: 'LICENSE',
    targetId: lic.id,
    summary: `Activated ${newDevice.deviceName} (${newDevice.hardwareFingerprint}) on license ${lic.readableLicenseId}.`,
  });
  saveState(state);
  res.status(201).json({ license: lic, device: newDevice });
});

portalRoutes.post('/api/v1/licenses/:id/replace-device', requireAuth, (req: AuthedRequest, res) => {
  const state = getState();
  const user = state.users.find((u) => u.id === req.auth!.userId);
  const lic = state.licenses.find((l) => l.id === req.params.id);
  if (!user || !lic) {
    res.status(404).json({ error: 'License not found.' });
    return;
  }
  const licOrg = lic.organizationId ? state.organizations.find((o) => o.id === lic.organizationId) : undefined;
  const isPersonalOwner = !lic.organizationId && lic.accountId === user.id;
  const isActiveOrgMember = Boolean(licOrg && hasActiveOrgAccess(licOrg, user));
  if (!isPersonalOwner && !isActiveOrgMember) {
    res.status(403).json({ error: 'Tenant isolation violation blocked.' });
    return;
  }
  if (lic.replacementsUsedThisQuarter >= lic.replacementLimitPerQuarter) {
    res.status(429).json({
      error: `Quarterly device replacement limit reached (${lic.replacementsUsedThisQuarter}/${lic.replacementLimitPerQuarter}). Contact support for manual review.`,
    });
    return;
  }

  const { oldDeviceId, newDeviceName, osVersion } = req.body as {
    oldDeviceId?: unknown;
    newDeviceName?: unknown;
    osVersion?: unknown;
  };
  const oldDevice =
    typeof oldDeviceId === 'string'
      ? lic.devices.find((d) => d.id === oldDeviceId && d.status === 'ACTIVE')
      : undefined;
  if (
    !oldDevice ||
    typeof newDeviceName !== 'string' ||
    newDeviceName.trim().length < 2 ||
    newDeviceName.trim().length > 64
  ) {
    res.status(400).json({ error: 'Valid active device and new computer name are required.' });
    return;
  }

  const nowIso = new Date().toISOString();
  oldDevice.status = 'DEACTIVATED';
  oldDevice.deactivatedAt = nowIso;

  const replacement = {
    id: generateId('dev'),
    deviceId: `WIN-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
    deviceName: newDeviceName.trim().toUpperCase(),
    osVersion:
      typeof osVersion === 'string' && osVersion.trim() ? osVersion.trim().slice(0, 64) : 'Windows 11 Pro 24H2',
    hardwareFingerprint: `HWFP-${crypto.randomBytes(2).toString('hex').toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`,
    status: 'ACTIVE' as const,
    activatedAt: nowIso,
    lastValidatedAt: nowIso,
  };
  lic.devices.push(replacement);
  lic.replacementsUsedThisQuarter += 1;
  lic.lastReplacementAt = nowIso;
  lic.lastOnlineValidationAt = nowIso;

  appendAuditLog(state, {
    actorId: user.id,
    actorName: user.fullName,
    actorRole: user.role,
    action: 'DEVICE_REPLACED',
    targetType: 'LICENSE',
    targetId: lic.id,
    summary: `Replaced ${oldDevice.deviceName} with ${replacement.deviceName} on ${lic.readableLicenseId}.`,
  });
  saveState(state);
  res.json({ license: lic, replaced: oldDevice.deviceName, activated: replacement.deviceName });
});

portalRoutes.post('/api/v1/licenses/:id/validate-online', requireAuth, (req: AuthedRequest, res) => {
  const state = getState();
  const user = state.users.find((u) => u.id === req.auth!.userId);
  const lic = state.licenses.find((l) => l.id === req.params.id);
  if (!user || !lic) {
    res.status(404).json({ error: 'License not found.' });
    return;
  }
  const licOrg = lic.organizationId ? state.organizations.find((o) => o.id === lic.organizationId) : undefined;
  const isPersonalOwner = !lic.organizationId && lic.accountId === user.id;
  const isActiveOrgMember = Boolean(licOrg && hasActiveOrgAccess(licOrg, user));
  if (!isPersonalOwner && !isActiveOrgMember) {
    res.status(403).json({ error: 'Tenant isolation violation blocked.' });
    return;
  }
  const { offlineDaysSimulated } = req.body as { offlineDaysSimulated?: unknown };
  const sub = state.subscriptions.find((s) => s.id === lic.subscriptionId);
  const product = state.products.find((p) => p.id === lic.productId);
  const pkg = product?.packages.find((pk) => pk.id === sub?.packageId);

  const productName = product?.name ?? lic.productName;
  const primaryDomain = state.domainConfig.primaryDomain;

  const subExpired = Boolean(sub?.expiresAt && Date.parse(sub.expiresAt) < Date.now());
  const blockedBySubStatus = Boolean(sub && sub.status !== 'ACTIVE' && sub.status !== 'TRIAL');
  if (lic.status !== 'ACTIVE' || blockedBySubStatus || subExpired) {
    const reason = subExpired
      ? `${productName} subscription expired. Renew payment to unlock the desktop application while preserving all local business records.`
      : lic.status !== 'ACTIVE'
      ? `License status is ${lic.status}. Desktop application enters Full Lock while preserving all local business records.`
      : `Subscription status is ${sub?.status}. Desktop application enters Full Lock while preserving all local business records.`;
    res.json({
      validationResult: 'FULL_LOCK',
      localDataPreserved: true,
      reason,
      ...buildAppEnforcementPayload({
        status: 'FULL_LOCK',
        productId: lic.productId,
        productName,
        primaryDomain,
        allowedOfflineFeatures: [],
        reason,
      }),
    });
    return;
  }

  const parsedDays = offlineDaysSimulated !== undefined ? Number(offlineDaysSimulated) : 0;
  const simulatedDays = Number.isFinite(parsedDays) && parsedDays >= 0 ? Math.min(3650, parsedDays) : 0;
  if (simulatedDays > lic.offlineGraceDays) {
    const reason = `Offline grace window (${lic.offlineGraceDays} days) exceeded. Online validation required to unlock protected modules. Local database remains intact.`;
    res.json({
      validationResult: 'GRACE_EXPIRED_REVALIDATION_REQUIRED',
      localDataPreserved: true,
      offlineDaysElapsed: simulatedDays,
      graceLimitDays: lic.offlineGraceDays,
      reason,
      ...buildAppEnforcementPayload({
        status: 'GRACE_EXPIRED_REVALIDATION_REQUIRED',
        productId: lic.productId,
        productName,
        primaryDomain,
        allowedOfflineFeatures: [],
        reason,
      }),
    });
    return;
  }

  if (simulatedDays > 0) {
    const graceRemainingDays = lic.offlineGraceDays - simulatedDays;
    res.json({
      validationResult: 'OFFLINE_GRACE_ACTIVE',
      localDataPreserved: true,
      offlineDaysElapsed: simulatedDays,
      reason: 'Operating within centrally configured offline grace policy using signed local cache.',
      ...buildAppEnforcementPayload({
        status: 'OFFLINE_GRACE_ACTIVE',
        productId: lic.productId,
        productName,
        primaryDomain,
        allowedOfflineFeatures: pkg?.offlineAllowedFeatures ?? ['Core Offline Mode'],
        graceRemainingDays,
      }),
    });
    return;
  }

  const nowIso = new Date().toISOString();
  lic.lastOnlineValidationAt = nowIso;
  lic.devices.forEach((d) => {
    if (d.status === 'ACTIVE') d.lastValidatedAt = nowIso;
  });
  saveState(state);

  res.json({
    validationResult: 'ONLINE_VALIDATED',
    localDataPreserved: true,
    validatedAt: nowIso,
    nextRequiredValidationDays: pkg?.validationIntervalDays ?? 14,
    graceLimitDays: lic.offlineGraceDays,
    reason: 'Device-bound access token refreshed and signed local entitlement cache updated.',
    ...buildAppEnforcementPayload({
      status: 'ONLINE_VALIDATED',
      productId: lic.productId,
      productName,
      primaryDomain,
      allowedOfflineFeatures: pkg?.offlineAllowedFeatures ?? [],
      expiresAt: sub?.expiresAt,
      graceRemainingDays: lic.offlineGraceDays,
    }),
  });
});

portalRoutes.post('/api/v1/portal/support-tickets', requireAuth, (req: AuthedRequest, res) => {
  const state = getState();
  const user = state.users.find((u) => u.id === req.auth!.userId);
  if (!user) {
    res.status(404).json({ error: 'Account not found.' });
    return;
  }
  const { productName, subject, category, priority, message } = req.body as {
    productName?: unknown;
    subject?: unknown;
    category?: unknown;
    priority?: unknown;
    message?: unknown;
  };
  if (typeof subject !== 'string' || typeof message !== 'string' || !subject.trim() || !message.trim()) {
    res.status(400).json({ error: 'Subject and message are required.' });
    return;
  }
  const validCategories = ['LICENSING', 'BILLING', 'UPDATE', 'ORGANIZATION', 'TECHNICAL'] as const;
  const validPriorities = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'] as const;
  const resolvedCategory =
    typeof category === 'string' && validCategories.includes(category as (typeof validCategories)[number])
      ? (category as (typeof validCategories)[number])
      : 'TECHNICAL';
  const resolvedPriority =
    typeof priority === 'string' && validPriorities.includes(priority as (typeof validPriorities)[number])
      ? (priority as (typeof validPriorities)[number])
      : 'MEDIUM';
  const ticket = {
    id: generateId('tkt'),
    ticketNumber: `SUP-2026-${crypto.randomInt(500, 999)}`,
    accountId: user.id,
    organizationId: user.organizationId,
    productName: typeof productName === 'string' && productName.trim() ? productName.trim().slice(0, 80) : 'Platform Account',
    subject: subject.trim().slice(0, 140),
    category: resolvedCategory,
    priority: resolvedPriority,
    status: 'OPEN' as const,
    slaDueAt: new Date(Date.now() + 86400_000).toISOString(),
    createdAt: new Date().toISOString(),
    lastMessage: message.trim().slice(0, 2000),
  };
  state.supportTickets.unshift(ticket);
  saveState(state);
  res.status(201).json({ ticket });
});

portalRoutes.post('/api/v1/portal/notifications/preferences', requireAuth, (req: AuthedRequest, res) => {
  const state = getState();
  const user = state.users.find((u) => u.id === req.auth!.userId);
  if (!user) {
    res.status(404).json({ error: 'Account not found.' });
    return;
  }
  const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
  user.notificationPreferences = {
    payment: typeof body.payment === 'boolean' ? body.payment : user.notificationPreferences.payment,
    license: typeof body.license === 'boolean' ? body.license : user.notificationPreferences.license,
    update: typeof body.update === 'boolean' ? body.update : user.notificationPreferences.update,
    support: typeof body.support === 'boolean' ? body.support : user.notificationPreferences.support,
    marketing: typeof body.marketing === 'boolean' ? body.marketing : user.notificationPreferences.marketing,
    security: true,
  };
  saveState(state);
  res.json({ notificationPreferences: user.notificationPreferences });
});

portalRoutes.delete('/api/v1/portal/sessions/:sessionId', requireAuth, (req: AuthedRequest, res) => {
  const state = getState();
  const userId = req.auth!.userId;
  const list = state.sessionsByUser[userId] ?? [];
  const target = list.find((s) => s.id === req.params.sessionId);
  if (!target) {
    res.status(404).json({ error: 'Session not found.' });
    return;
  }
  state.sessionsByUser[userId] = list.filter((s) => s.id !== req.params.sessionId);
  if (!state.revokedSessionIds.includes(target.id)) {
    state.revokedSessionIds.push(target.id);
    if (state.revokedSessionIds.length > 500) {
      state.revokedSessionIds = state.revokedSessionIds.slice(-500);
    }
  }
  saveState(state);
  res.json({ sessions: state.sessionsByUser[userId] });
});

portalRoutes.post('/api/v1/portal/mobile/verify', requireAuth, (req: AuthedRequest, res) => {
  const state = getState();
  const user = state.users.find((u) => u.id === req.auth!.userId);
  if (!user) {
    res.status(404).json({ error: 'Account not found.' });
    return;
  }
  const { mobile, code } = req.body as { mobile?: unknown; code?: unknown };
  const normalizedMobile = normalizeMobileNumber(mobile || user.mobile);
  if (!normalizedMobile) {
    res.status(400).json({
      error: 'Enter a valid mobile number with country code (e.g. +14155550148, +447700900123, +8801711004821).',
    });
    return;
  }

  if (
    state.users.some((u) => u.id !== user.id && mobilesMatch(u.mobile, normalizedMobile))
  ) {
    res.status(409).json({ error: 'This mobile number is already linked to another account.' });
    return;
  }

  const check = verifyMobileOtpCode(normalizedMobile, 'PORTAL_VERIFY', code);
  if (!check.ok) {
    res.status(400).json({ error: check.error });
    return;
  }

  user.mobile = normalizedMobile;
  user.mobileVerified = true;

  if (user.organizationId) {
    const org = state.organizations.find((o) => o.id === user.organizationId);
    if (org) {
      if (user.role === 'ORG_CEO') {
        org.contactMobile = normalizedMobile;
      }
      const member = org.members.find((m) => m.userId === user.id);
      if (member) {
        member.mobile = normalizedMobile;
      }
    }
  }

  appendAuditLog(state, {
    actorId: user.id,
    actorName: user.fullName,
    actorRole: user.role,
    action: 'MOBILE_NUMBER_VERIFIED',
    targetType: 'USER',
    targetId: user.id,
    summary: `Verified mobile number for ${user.email}.`,
  });
  saveState(state);
  res.json({ user: sanitizeUser(user) });
});

