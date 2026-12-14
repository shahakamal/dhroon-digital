import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Building2, CreditCard, KeyRound, RefreshCw, Shield } from 'lucide-react';
import { apiRequest } from '../../api/client';
import { CurrencySelector } from '../common/CurrencySelector';
import { InvoiceModal } from '../common/InvoiceModal';
import { PayledgerHostedModal } from '../common/PayledgerHostedModal';
import { SubscriptionsOrdersTab } from './SubscriptionsOrdersTab';
import { LicensesOfflineTab } from './LicensesOfflineTab';
import { OrganizationTab, type OrgSubTab } from './OrganizationTab';
import { SecuritySupportTab } from './SecuritySupportTab';
import { RefundRequestModal, ReplaceDeviceModal, PayledgerProofModal } from './PortalModals';
import { formatMoney, type CurrencyCode } from '../../utils/currency';
import type {
  DeviceTrialRecord,
  KnowledgeArticle,
  License,
  MaintenanceConfig,
  Order,
  Organization,
  PublicBannerConfig,
  PublicUser,
  RefundRequest,
  SoftwareProduct,
  SoftwareRelease,
  SoftwareSubscription,
  SupportTicket,
  TaxConfig,
  UserSessionRecord,
} from '../../types';

interface PortalOverviewResponse {
  user: PublicUser;
  organization: Organization | null;
  orders: Order[];
  subscriptions: SoftwareSubscription[];
  licenses: License[];
  deviceTrials?: DeviceTrialRecord[];
  refunds: RefundRequest[];
  tickets: SupportTicket[];
  sessions: UserSessionRecord[];
  releases: SoftwareRelease[];
  taxConfig?: TaxConfig;
  publicBanner?: PublicBannerConfig;
  maintenance?: MaintenanceConfig;
  knowledgeBase?: KnowledgeArticle[];
}

interface CustomerPortalProps {
  authToken: string;
  products: SoftwareProduct[];
  currency: CurrencyCode;
  initialTab?: PortalTab;
  onCurrencyChange: (code: CurrencyCode) => void;
  onRefreshBootstrap: () => void;
  onUserUpdated: (user: PublicUser) => void;
  onOrderSettled?: (payload: {
    status: 'CONFIRMED' | 'FAILED';
    orderNumber: string;
    licenseKey?: string | null;
  }) => void;
}

type PortalTab = 'SUBSCRIPTIONS' | 'LICENSES' | 'ORGANIZATION' | 'SECURITY_SUPPORT';

export const CustomerPortal: React.FC<CustomerPortalProps> = ({
  authToken,
  products,
  currency,
  initialTab = 'SUBSCRIPTIONS',
  onCurrencyChange,
  onUserUpdated,
  onOrderSettled,
}) => {
  const [data, setData] = useState<PortalOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<PortalTab>(initialTab);
  const [orgSubTab, setOrgSubTab] = useState<OrgSubTab>('MEMBERS');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const onUserUpdatedRef = useRef(onUserUpdated);
  useEffect(() => {
    onUserUpdatedRef.current = onUserUpdated;
  }, [onUserUpdated]);

  const onOrderSettledRef = useRef(onOrderSettled);
  useEffect(() => {
    onOrderSettledRef.current = onOrderSettled;
  }, [onOrderSettled]);

  // Device & Offline Simulator states
  const [deviceNames, setDeviceNames] = useState<Record<string, string>>({});
  const [replaceTarget, setReplaceTarget] = useState<{ licenseId: string; oldDeviceId: string; oldName: string } | null>(null);
  const [replaceNewName, setReplaceNewName] = useState('');
  const [replaceModalError, setReplaceModalError] = useState<string | null>(null);
  const [simLicenseId, setSimLicenseId] = useState<string>('');
  const [simOfflineDays, setSimOfflineDays] = useState<number>(0);
  const [simResult, setSimResult] = useState<{
    validationResult: string;
    localDataPreserved: boolean;
    reason: string;
    allowedOfflineFeatures: string[];
  } | null>(null);

  // Refund, PayLedger proof & Invoice modal states
  const [refundOrder, setRefundOrder] = useState<{ orderId: string; subscriptionId: string; productName: string } | null>(null);
  const [refundReason, setRefundReason] = useState('');
  const [refundModalError, setRefundModalError] = useState<string | null>(null);
  const [proofOrder, setProofOrder] = useState<{
    id: string;
    orderNumber: string;
    providerCode: string;
    invoiceRef?: string;
    receivingNumber?: string | null;
    amountBdtLabel: string;
    checkoutUrl?: string | null;
  } | null>(null);
  const [proofSenderNumber, setProofSenderNumber] = useState('');
  const [proofTxId, setProofTxId] = useState('');
  const [proofBusy, setProofBusy] = useState(false);
  const [proofModalError, setProofModalError] = useState<string | null>(null);
  const [hostedPayledgerOrder, setHostedPayledgerOrder] = useState<Order | null>(null);
  const [invoiceOrder, setInvoiceOrder] = useState<Order | null>(null);

  // Organization forms
  const [branchForm, setBranchForm] = useState({ name: '', city: '' });
  const [deptForm, setDeptForm] = useState({ branchId: '', name: '' });
  const [teamForm, setTeamForm] = useState({ departmentId: '', name: '' });
  const [docForm, setDocForm] = useState({
    docType: 'TRADE_LICENSE' as 'TRADE_LICENSE' | 'OWNER_NID' | 'BUSINESS_ADDRESS_PROOF',
    fileName: '',
  });
  const [inviteForm, setInviteForm] = useState({ fullName: '', email: '', mobile: '', roleId: '', branchId: '' });
  const [exportForm, setExportForm] = useState({ scope: 'Full Organization Ledger & Roster', reason: '', reauthConfirmed: false });
  const [successionForm, setSuccessionForm] = useState({
    type: 'CEO_TRANSFER' as 'CEO_TRANSFER' | 'EXCEPTIONAL_SUCCESSION',
    proposedNewCeoName: '',
    proposedNewCeoEmail: '',
    supportingDocRef: '',
    reason: '',
  });
  const [closureReason, setClosureReason] = useState('');

  // Support ticket & Knowledge Base state
  const [ticketForm, setTicketForm] = useState(() => ({
    productName: products[0]?.name || 'Platform Account',
    subject: '',
    category: 'TECHNICAL' as const,
    priority: 'MEDIUM' as const,
    message: '',
  }));
  const [kbQuery, setKbQuery] = useState('');
  const [kbCategory, setKbCategory] = useState<string>('ALL');

  const fetchPortalOverview = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const res = await apiRequest<PortalOverviewResponse>('/api/v1/portal/overview', {
          token: authToken,
        });
        setData(res);
        onUserUpdatedRef.current(res.user);

        if (res.licenses.length > 0) {
          setSimLicenseId((prev) =>
            prev && res.licenses.some((l) => l.id === prev) ? prev : res.licenses[0].id,
          );
        }
        if (res.organization) {
          const org = res.organization;
          setInviteForm((prev) => {
            const validRole = org.roles.some((r) => r.id === prev.roleId)
              ? prev.roleId
              : (org.roles.find((r) => !r.isSensitive) ?? org.roles[0])?.id ?? '';
            const validBranch = org.branches.some((b) => b.id === prev.branchId)
              ? prev.branchId
              : org.branches[0]?.id ?? '';
            return { ...prev, roleId: validRole, branchId: validBranch };
          });
          setDeptForm((prev) => ({
            ...prev,
            branchId: org.branches.some((b) => b.id === prev.branchId)
              ? prev.branchId
              : org.branches[0]?.id ?? '',
          }));
          setTeamForm((prev) => ({
            ...prev,
            departmentId: org.departments.some((d) => d.id === prev.departmentId)
              ? prev.departmentId
              : org.departments[0]?.id ?? '',
          }));
        }
      } catch (err) {
        if (!silent) {
          setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Failed to load portal.' });
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [authToken],
  );

  const loadPortal = useCallback(() => fetchPortalOverview(false), [fetchPortalOverview]);

  useEffect(() => {
    loadPortal();
  }, [loadPortal]);

  // Silently poll PayLedger status when user has pending mobile-money orders in the portal
  const pendingPayledgerOrderIds = (data?.orders ?? [])
    .filter(
      (ord) =>
        ord.status === 'PENDING_VERIFICATION' &&
        (ord.paymentMethod === 'PAYLEDGER' || ord.paymentMethod === 'DIRECT_MERCHANT'),
    )
    .map((ord) => ord.id)
    .join(',');

  useEffect(() => {
    if (!pendingPayledgerOrderIds || loading) return;
    const ids = pendingPayledgerOrderIds.split(',').filter(Boolean);
    let cancelled = false;

    const pollPending = async () => {
      for (const orderId of ids) {
        if (cancelled) return;
        try {
          const res = await apiRequest<{
            order: Order;
            licenses: License[];
            licenseKey: string | null;
          }>(`/api/v1/orders/${orderId}/status`, { token: authToken });
          if (cancelled) return;
          if (res.order.status === 'CONFIRMED') {
            setHostedPayledgerOrder((curr) => (curr?.id === res.order.id ? null : curr));
            onOrderSettledRef.current?.({
              status: 'CONFIRMED',
              orderNumber: res.order.orderNumber,
              licenseKey: res.licenseKey,
            });
            setFeedback({
              type: 'success',
              text: res.licenseKey
                ? `Payment confirmed for ${res.order.orderNumber}! Active License Key: ${res.licenseKey}`
                : `Payment confirmed for ${res.order.orderNumber}!`,
            });
            await fetchPortalOverview(true);
            return;
          }
          if (res.order.status === 'FAILED') {
            setHostedPayledgerOrder((curr) => (curr?.id === res.order.id ? null : curr));
            onOrderSettledRef.current?.({
              status: 'FAILED',
              orderNumber: res.order.orderNumber,
            });
            setFeedback({
              type: 'error',
              text: res.order.payledgerRejectionReason
                ? `Order ${res.order.orderNumber} failed: ${res.order.payledgerRejectionReason}`
                : `Order ${res.order.orderNumber} was rejected or expired.`,
            });
            await fetchPortalOverview(true);
            return;
          }
        } catch {
          // Ignore transient polling failures
        }
      }
    };

    const timer = window.setInterval(pollPending, 6000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [authToken, fetchPortalOverview, loading, pendingPayledgerOrderIds]);

  const showNotice = (type: 'success' | 'error', text: string) => {
    setFeedback({ type, text });
  };

  const handleToggleAutoRenew = async (subId: string) => {
    try {
      await apiRequest(`/api/v1/subscriptions/${subId}/toggle-autorenew`, {
        method: 'POST',
        token: authToken,
      });
      showNotice('success', 'Auto-renewal preference updated.');
      await loadPortal();
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Update failed.');
    }
  };

  const handlePlanChange = async (subId: string, targetPackageId: string) => {
    if (!targetPackageId) return;
    try {
      const res = await apiRequest<{ mode: string }>(`/api/v1/subscriptions/${subId}/change-plan`, {
        method: 'POST',
        token: authToken,
        body: { targetPackageId },
      });
      showNotice(
        'success',
        res.mode === 'IMMEDIATE_UPGRADE'
          ? 'Plan upgraded immediately.'
          : 'Downgrade scheduled for the next billing cycle.',
      );
      await loadPortal();
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Plan change failed.');
    }
  };

  const handleCheckOrderStatus = async (orderId: string) => {
    try {
      const res = await apiRequest<{
        order: Order;
        licenses: License[];
        licenseKey: string | null;
      }>(`/api/v1/orders/${orderId}/status`, { token: authToken });
      if (res.order.status === 'CONFIRMED') {
        setHostedPayledgerOrder((curr) => (curr?.id === res.order.id ? null : curr));
        onOrderSettledRef.current?.({
          status: 'CONFIRMED',
          orderNumber: res.order.orderNumber,
          licenseKey: res.licenseKey,
        });
        showNotice(
          'success',
          res.licenseKey
            ? `Payment confirmed for ${res.order.orderNumber}! Active License Key: ${res.licenseKey}`
            : `Payment confirmed for ${res.order.orderNumber}!`,
        );
      } else if (res.order.status === 'FAILED') {
        setHostedPayledgerOrder((curr) => (curr?.id === res.order.id ? null : curr));
        onOrderSettledRef.current?.({
          status: 'FAILED',
          orderNumber: res.order.orderNumber,
        });
        showNotice(
          'error',
          res.order.payledgerRejectionReason
            ? `Order ${res.order.orderNumber} failed: ${res.order.payledgerRejectionReason}`
            : `Order ${res.order.orderNumber} was rejected or expired.`,
        );
      } else {
        showNotice(
          'success',
          `Order ${res.order.orderNumber} is currently ${res.order.payledgerStatus || res.order.status}.`,
        );
      }
      await loadPortal();
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Could not refresh order status.');
    }
  };

  const handleOpenPayledgerModal = (ord: Order) => {
    setProofModalError(null);
    setProofSenderNumber('');
    setProofTxId(ord.payledgerTxId || '');
    const amountBdt =
      ord.payledgerAmountMinor !== undefined
        ? `৳${(ord.payledgerAmountMinor / 100).toLocaleString('en-US', {
            minimumFractionDigits: 0,
            maximumFractionDigits: 2,
          })} BDT`
        : formatMoney(ord.totalUsd, 'BDT');
    setProofOrder({
      id: ord.id,
      orderNumber: ord.orderNumber,
      providerCode: ord.payledgerProviderCode || 'BKASH',
      invoiceRef: ord.payledgerInvoiceRef || ord.payledgerInvoiceId || ord.bankReference,
      receivingNumber: ord.payledgerReceivingNumber ?? null,
      amountBdtLabel: amountBdt,
      checkoutUrl: ord.payledgerCheckoutUrl ?? null,
    });
  };

  const handleSubmitPayledgerProof = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!proofOrder) return;
    setProofModalError(null);
    if (proofSenderNumber.trim().length < 6) {
      setProofModalError('Enter the mobile number you sent money from.');
      return;
    }
    setProofBusy(true);
    try {
      const res = await apiRequest<{
        order: Order;
        licenses?: License[];
        licenseKey?: string | null;
        verificationOutcome?: string | null;
        paymentStatus?: string | null;
        reason?: string | null;
      }>(`/api/v1/orders/${proofOrder.id}/payledger-submit`, {
        method: 'POST',
        token: authToken,
        body: {
          providerCode: proofOrder.providerCode,
          senderNumber: proofSenderNumber.trim(),
          submittedTxId: proofTxId.trim() || null,
        },
      });
      setProofOrder(null);
      setProofSenderNumber('');
      setProofTxId('');

      if (res.order.status === 'CONFIRMED') {
        onOrderSettledRef.current?.({
          status: 'CONFIRMED',
          orderNumber: res.order.orderNumber,
          licenseKey: res.licenseKey,
        });
        showNotice(
          'success',
          res.licenseKey
            ? `Payment confirmed for ${res.order.orderNumber}! Active License Key: ${res.licenseKey}`
            : `Payment confirmed for ${res.order.orderNumber}!`,
        );
      } else if (res.order.status === 'FAILED') {
        onOrderSettledRef.current?.({
          status: 'FAILED',
          orderNumber: res.order.orderNumber,
        });
        showNotice(
          'error',
          res.reason ||
            res.order.payledgerRejectionReason ||
            `Order ${res.order.orderNumber} was rejected or expired.`,
        );
      } else {
        showNotice(
          'success',
          res.reason ||
            `Proof submitted for ${res.order.orderNumber} (${res.verificationOutcome || res.paymentStatus || 'PENDING'}). Click Check Status shortly if needed.`,
        );
      }
      await loadPortal();
    } catch (err) {
      setProofModalError(err instanceof Error ? err.message : 'Verification submission failed.');
    } finally {
      setProofBusy(false);
    }
  };

  const handleActivateDevice = async (licenseId: string) => {
    const deviceName = deviceNames[licenseId]?.trim();
    if (!deviceName) {
      showNotice('error', 'Enter a computer name before activating.');
      return;
    }
    try {
      await apiRequest(`/api/v1/licenses/${licenseId}/activate-device`, {
        method: 'POST',
        token: authToken,
        body: { deviceName },
      });
      setDeviceNames((p) => ({ ...p, [licenseId]: '' }));
      showNotice('success', `Workstation ${deviceName.toUpperCase()} activated.`);
      await loadPortal();
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Activation failed.');
    }
  };

  const handleReplaceDevice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!replaceTarget) return;
    setReplaceModalError(null);
    if (replaceNewName.trim().length < 2) {
      setReplaceModalError('Enter a valid name for the new computer (at least 2 characters).');
      return;
    }
    try {
      await apiRequest(`/api/v1/licenses/${replaceTarget.licenseId}/replace-device`, {
        method: 'POST',
        token: authToken,
        body: { oldDeviceId: replaceTarget.oldDeviceId, newDeviceName: replaceNewName.trim() },
      });
      setReplaceTarget(null);
      setReplaceNewName('');
      showNotice('success', 'Computer replacement completed.');
      await loadPortal();
    } catch (err) {
      setReplaceModalError(err instanceof Error ? err.message : 'Replacement failed.');
    }
  };

  const handleRunValidationSim = async (overrideDays?: number) => {
    if (!simLicenseId) return;
    const daysToTest = overrideDays !== undefined ? overrideDays : simOfflineDays;
    if (overrideDays !== undefined) setSimOfflineDays(overrideDays);
    try {
      const res = await apiRequest<{
        validationResult: string;
        localDataPreserved: boolean;
        reason: string;
        allowedOfflineFeatures: string[];
      }>(`/api/v1/licenses/${simLicenseId}/validate-online`, {
        method: 'POST',
        token: authToken,
        body: { offlineDaysSimulated: daysToTest },
      });
      setSimResult(res);
      await loadPortal();
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Validation check failed.');
    }
  };

  const handleRefundSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!refundOrder) return;
    setRefundModalError(null);
    if (refundReason.trim().length < 8) {
      setRefundModalError('Please enter a short reason (at least 8 characters).');
      return;
    }
    try {
      await apiRequest('/api/v1/refunds', {
        method: 'POST',
        token: authToken,
        body: {
          orderId: refundOrder.orderId,
          subscriptionId: refundOrder.subscriptionId,
          reason: refundReason.trim(),
        },
      });
      setRefundOrder(null);
      setRefundReason('');
      showNotice('success', 'Refund request submitted for Super Admin review.');
      await loadPortal();
    } catch (err) {
      setRefundModalError(err instanceof Error ? err.message : 'Refund submission failed.');
    }
  };

  const handleAddBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data?.organization) return;
    try {
      await apiRequest(`/api/v1/organizations/${data.organization.id}/branches`, {
        method: 'POST',
        token: authToken,
        body: branchForm,
      });
      setBranchForm({ name: '', city: '' });
      showNotice('success', 'Branch added.');
      await loadPortal();
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Failed to add branch.');
    }
  };

  const handleAddDepartment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data?.organization) return;
    try {
      await apiRequest(`/api/v1/organizations/${data.organization.id}/departments`, {
        method: 'POST',
        token: authToken,
        body: deptForm,
      });
      setDeptForm((p) => ({ ...p, name: '' }));
      showNotice('success', 'Department added.');
      await loadPortal();
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Failed to add department.');
    }
  };

  const handleAddTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data?.organization) return;
    try {
      await apiRequest(`/api/v1/organizations/${data.organization.id}/teams`, {
        method: 'POST',
        token: authToken,
        body: teamForm,
      });
      setTeamForm((p) => ({ ...p, name: '' }));
      showNotice('success', 'Team added.');
      await loadPortal();
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Failed to add team.');
    }
  };

  const handleSubmitDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data?.organization) return;
    try {
      await apiRequest(`/api/v1/organizations/${data.organization.id}/documents`, {
        method: 'POST',
        token: authToken,
        body: docForm,
      });
      setDocForm((p) => ({ ...p, fileName: '' }));
      showNotice('success', 'Verification document submitted for Super Admin review.');
      await loadPortal();
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Document submission failed.');
    }
  };

  const handleInviteMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data?.organization) return;
    try {
      await apiRequest(`/api/v1/organizations/${data.organization.id}/members/invite`, {
        method: 'POST',
        token: authToken,
        body: inviteForm,
      });
      setInviteForm((p) => ({ ...p, fullName: '', email: '', mobile: '' }));
      showNotice('success', 'Team member invitation sent.');
      await loadPortal();
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Invitation failed.');
    }
  };

  const handleMemberLifecycle = async (
    memberId: string,
    action: 'ACTIVATE' | 'SUSPEND' | 'UNSUSPEND' | 'REMOVE' | 'REINVITE',
  ) => {
    if (!data?.organization) return;
    try {
      await apiRequest(`/api/v1/organizations/${data.organization.id}/members/${memberId}/status`, {
        method: 'POST',
        token: authToken,
        body: { action },
      });
      showNotice('success', `Member updated (${action}).`);
      await loadPortal();
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Action blocked by policy.');
    }
  };

  const handleToggleRoleExportPerm = async (roleId: string, currentPerms: string[]) => {
    if (!data?.organization) return;
    const hasExport = currentPerms.includes('export:data');
    const nextPerms = hasExport
      ? currentPerms.filter((p) => p !== 'export:data')
      : [...currentPerms, 'export:data'];
    try {
      await apiRequest(`/api/v1/organizations/${data.organization.id}/roles/${roleId}/permissions`, {
        method: 'POST',
        token: authToken,
        body: { permissions: nextPerms },
      });
      showNotice('success', 'Role permissions updated.');
      await loadPortal();
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Permission update rejected.');
    }
  };

  const handlePurchaseSeats = async () => {
    if (!data?.organization) return;
    try {
      await apiRequest(`/api/v1/organizations/${data.organization.id}/seats/purchase`, {
        method: 'POST',
        token: authToken,
        body: { extraSeats: 5 },
      });
      showNotice('success', 'Added +5 organization user seats.');
      await loadPortal();
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Seat purchase failed.');
    }
  };

  const handleDataExport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data?.organization) return;
    try {
      await apiRequest(`/api/v1/organizations/${data.organization.id}/data-export`, {
        method: 'POST',
        token: authToken,
        body: exportForm,
      });
      setExportForm((p) => ({ ...p, reason: '', reauthConfirmed: false }));
      showNotice('success', 'Organization data export completed and logged.');
      await loadPortal();
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Export failed.');
    }
  };

  const handleSuccessionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data?.organization) return;
    const isCeoActor = data.user.role === 'ORG_CEO';
    const effectiveType = isCeoActor ? successionForm.type : 'EXCEPTIONAL_SUCCESSION';
    try {
      await apiRequest(`/api/v1/organizations/${data.organization.id}/succession`, {
        method: 'POST',
        token: authToken,
        body: { ...successionForm, type: effectiveType },
      });
      setSuccessionForm({
        type: isCeoActor ? 'CEO_TRANSFER' : 'EXCEPTIONAL_SUCCESSION',
        proposedNewCeoName: '',
        proposedNewCeoEmail: '',
        supportingDocRef: '',
        reason: '',
      });
      showNotice('success', 'CEO succession request submitted for Super Admin review.');
      await loadPortal();
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Succession request failed.');
    }
  };

  const handleClosureSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data?.organization) return;
    try {
      await apiRequest(`/api/v1/organizations/${data.organization.id}/closure`, {
        method: 'POST',
        token: authToken,
        body: { reason: closureReason, exportWindowDays: 30 },
      });
      setClosureReason('');
      showNotice('success', 'Organization closure request sent to Super Admin.');
      await loadPortal();
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Closure request failed.');
    }
  };

  const handleUpdateNotifPref = async (key: keyof PublicUser['notificationPreferences'], value: boolean) => {
    try {
      await apiRequest('/api/v1/portal/notifications/preferences', {
        method: 'POST',
        token: authToken,
        body: { [key]: value },
      });
      await loadPortal();
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Failed to update preference.');
    }
  };

  const handleTerminateSession = async (sessionId: string) => {
    try {
      await apiRequest(`/api/v1/portal/sessions/${sessionId}`, {
        method: 'DELETE',
        token: authToken,
      });
      showNotice('success', 'Session signed out.');
      await loadPortal();
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Could not terminate session.');
    }
  };

  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/v1/portal/support-tickets', {
        method: 'POST',
        token: authToken,
        body: ticketForm,
      });
      setTicketForm((p) => ({ ...p, subject: '', message: '' }));
      showNotice('success', 'Support ticket opened.');
      await loadPortal();
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Failed to open ticket.');
    }
  };

  if (loading && !data) {
    return (
      <div className="max-w-[1140px] mx-auto px-6 py-12 text-sm text-[#64748B]">
        Loading your portal...
      </div>
    );
  }

  if (!data) {
    return (
      <div className="max-w-[1140px] mx-auto px-6 py-12">
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-sm font-semibold text-[#0F172A]">Unable to load customer portal</h2>
            <p className="text-xs text-[#DC2626]">
              {feedback?.text || 'Your session or network connection could not be verified right now.'}
            </p>
          </div>
          <button
            type="button"
            onClick={loadPortal}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#1E40AF] rounded-lg hover:bg-[#1E3A8A] shrink-0 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry</span>
          </button>
        </div>
      </div>
    );
  }

  const { user, organization, orders, subscriptions, licenses, refunds, tickets, sessions } = data;
  const activeSeats = organization ? organization.members.filter((m) => m.status !== 'REMOVED').length : 0;
  const totalSeats = organization ? organization.baseSeatLimit + organization.purchasedExtraSeats : 0;
  const isCeo = user.role === 'ORG_CEO';

  return (
    <div className="min-h-[calc(100vh-65px)] bg-[#F8FAFC]">
      {data.maintenance?.customerDashboard && (
        <div className="bg-amber-50 border-b border-amber-200 px-6 py-2.5 text-xs text-amber-900">
          <div className="max-w-[1140px] mx-auto">
            Notice: {data.maintenance.noticeMessage || 'Customer portal maintenance is currently in progress.'}
          </div>
        </div>
      )}
      <div className={`max-w-[1140px] mx-auto px-6 py-7 space-y-6 ${invoiceOrder ? 'print:hidden' : ''}`}>
        {/* Clean Top Account Bar + 4 Simple Tabs */}
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="text-base font-semibold text-[#0F172A]">{user.fullName}</div>
            <div className="text-xs text-[#64748B] mt-0.5">
              {user.email} · {user.role.replace('_', ' ')}
              {organization ? ` · ${organization.name}` : ''}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <CurrencySelector
              compact
              value={currency}
              onChange={onCurrencyChange}
              ariaLabel="Customer portal currency selector"
            />
            <button
              type="button"
              onClick={loadPortal}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#475569] bg-white border border-[#E2E8F0] rounded-lg hover:bg-slate-50"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        <nav className="flex items-center gap-1 p-1 bg-slate-100 border border-[#E2E8F0] rounded-xl overflow-x-auto w-full sm:w-fit">
          <button
            type="button"
            onClick={() => setTab('SUBSCRIPTIONS')}
            className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 transition-colors ${
              tab === 'SUBSCRIPTIONS' ? 'bg-white text-[#0F172A] shadow-xs' : 'text-[#475569] hover:text-[#0F172A]'
            }`}
          >
            <CreditCard className="w-3.5 h-3.5" />
            <span>My Software</span>
          </button>

          <button
            type="button"
            onClick={() => setTab('LICENSES')}
            className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 transition-colors ${
              tab === 'LICENSES' ? 'bg-white text-[#0F172A] shadow-xs' : 'text-[#475569] hover:text-[#0F172A]'
            }`}
          >
            <KeyRound className="w-3.5 h-3.5" />
            <span>Devices & Offline</span>
          </button>

          {organization && (
            <button
              type="button"
              onClick={() => setTab('ORGANIZATION')}
              className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 transition-colors ${
                tab === 'ORGANIZATION' ? 'bg-white text-[#0F172A] shadow-xs' : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              <Building2 className="w-3.5 h-3.5" />
              <span>Team & Org</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setTab('SECURITY_SUPPORT')}
            className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 transition-colors ${
              tab === 'SECURITY_SUPPORT' ? 'bg-white text-[#0F172A] shadow-xs' : 'text-[#475569] hover:text-[#0F172A]'
            }`}
          >
            <Shield className="w-3.5 h-3.5" />
            <span>Account & Help</span>
          </button>
        </nav>

        {!user.mobileVerified && (
          <div className="p-3.5 rounded-lg border bg-amber-50 border-amber-200 text-amber-900 text-xs flex flex-wrap items-center justify-between gap-3">
            <span>
              Your mobile number ({user.mobile || 'not set'}) is not verified yet. Verify it with a 6-digit SMS code.
            </span>
            <button
              type="button"
              onClick={() => setTab('SECURITY_SUPPORT')}
              className="font-medium underline shrink-0 cursor-pointer"
            >
              Verify Number
            </button>
          </div>
        )}

        {feedback && (
          <div
            className={`p-3.5 rounded-lg border text-xs flex items-center justify-between gap-4 ${
              feedback.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-red-50 border-red-200 text-[#DC2626]'
            }`}
          >
            <span>{feedback.text}</span>
            <button type="button" onClick={() => setFeedback(null)} className="underline shrink-0">
              Dismiss
            </button>
          </div>
        )}

        {tab === 'SUBSCRIPTIONS' && (
          <SubscriptionsOrdersTab
            products={products}
            subscriptions={subscriptions}
            orders={orders}
            refunds={refunds}
            currency={currency}
            onToggleAutoRenew={handleToggleAutoRenew}
            onPlanChange={handlePlanChange}
            onCheckOrderStatus={handleCheckOrderStatus}
            onOpenPayledgerModal={handleOpenPayledgerModal}
            onOpenPayledgerPopup={(ord) => setHostedPayledgerOrder(ord)}
            onSelectInvoice={setInvoiceOrder}
            onOpenRefundModal={(ord) => {
              const orderSubs = subscriptions.filter((s) => {
                if (s.id.startsWith('sub_ord_')) {
                  return s.id.startsWith(`sub_${ord.id}_`);
                }
                return (
                  s.accountId === ord.accountId &&
                  ord.items.some(
                    (it) =>
                      it.productId === s.productId &&
                      it.packageId === s.packageId &&
                      it.commercialSnapshot.capturedAt === s.purchasedSnapshot.capturedAt,
                  )
                );
              });
              const eligibleSub = orderSubs.find(
                (s) =>
                  s.status !== 'REFUNDED' &&
                  !refunds.some((r) => r.orderId === ord.id && r.subscriptionId === s.id && r.status !== 'REJECTED'),
              );
              if (eligibleSub) {
                setRefundModalError(null);
                setRefundOrder({
                  orderId: ord.id,
                  subscriptionId: eligibleSub.id,
                  productName: eligibleSub.productName,
                });
              } else {
                showNotice('error', 'No remaining refundable subscription found for this order.');
              }
            }}
          />
        )}

        {tab === 'LICENSES' && (
          <LicensesOfflineTab
            licenses={licenses}
            deviceTrials={data.deviceTrials ?? []}
            deviceNames={deviceNames}
            onDeviceNameChange={(licenseId, name) => setDeviceNames((p) => ({ ...p, [licenseId]: name }))}
            onActivateDevice={handleActivateDevice}
            onOpenReplaceModal={(target) => {
              setReplaceModalError(null);
              setReplaceNewName('');
              setReplaceTarget(target);
            }}
            simLicenseId={simLicenseId}
            onSimLicenseChange={setSimLicenseId}
            simOfflineDays={simOfflineDays}
            onSimOfflineDaysChange={setSimOfflineDays}
            simResult={simResult}
            onRunValidationSim={handleRunValidationSim}
          />
        )}

        {tab === 'ORGANIZATION' && organization && (
          <OrganizationTab
            organization={organization}
            isCeo={isCeo}
            activeSeats={activeSeats}
            totalSeats={totalSeats}
            orgSubTab={orgSubTab}
            onOrgSubTabChange={setOrgSubTab}
            onPurchaseSeats={handlePurchaseSeats}
            onMemberLifecycle={handleMemberLifecycle}
            inviteForm={inviteForm}
            onInviteFormChange={setInviteForm}
            onInviteMember={handleInviteMember}
            onToggleRoleExportPerm={handleToggleRoleExportPerm}
            branchForm={branchForm}
            onBranchFormChange={setBranchForm}
            onAddBranch={handleAddBranch}
            deptForm={deptForm}
            onDeptFormChange={setDeptForm}
            onAddDepartment={handleAddDepartment}
            teamForm={teamForm}
            onTeamFormChange={setTeamForm}
            onAddTeam={handleAddTeam}
            docForm={docForm}
            onDocFormChange={setDocForm}
            onSubmitDocument={handleSubmitDocument}
            exportForm={exportForm}
            onExportFormChange={setExportForm}
            onDataExport={handleDataExport}
            successionForm={successionForm}
            onSuccessionFormChange={setSuccessionForm}
            onSuccessionSubmit={handleSuccessionSubmit}
            closureReason={closureReason}
            onClosureReasonChange={setClosureReason}
            onClosureSubmit={handleClosureSubmit}
          />
        )}

        {tab === 'SECURITY_SUPPORT' && (
          <SecuritySupportTab
            authToken={authToken}
            user={user}
            products={products}
            sessions={sessions}
            tickets={tickets}
            knowledgeBase={data.knowledgeBase ?? []}
            ticketForm={ticketForm}
            onTicketFormChange={setTicketForm}
            kbQuery={kbQuery}
            onKbQueryChange={setKbQuery}
            kbCategory={kbCategory}
            onKbCategoryChange={setKbCategory}
            onTerminateSession={handleTerminateSession}
            onUpdateNotifPref={handleUpdateNotifPref}
            onCreateTicket={handleCreateTicket}
            onMobileVerified={(updatedUser) => {
              setData((prev) => (prev ? { ...prev, user: updatedUser } : prev));
              onUserUpdatedRef.current(updatedUser);
            }}
          />
        )}
      </div>

      <ReplaceDeviceModal
        target={replaceTarget}
        newName={replaceNewName}
        error={replaceModalError}
        onNewNameChange={setReplaceNewName}
        onClose={() => setReplaceTarget(null)}
        onSubmit={handleReplaceDevice}
      />

      <RefundRequestModal
        refundOrder={refundOrder}
        reason={refundReason}
        error={refundModalError}
        onReasonChange={setRefundReason}
        onClose={() => setRefundOrder(null)}
        onSubmit={handleRefundSubmit}
      />

      <PayledgerProofModal
        order={proofOrder}
        senderNumber={proofSenderNumber}
        txId={proofTxId}
        busy={proofBusy}
        error={proofModalError}
        onSenderNumberChange={setProofSenderNumber}
        onTxIdChange={setProofTxId}
        onClose={() => setProofOrder(null)}
        onSubmit={handleSubmitPayledgerProof}
        onOpenHostedPopup={() => {
          if (!proofOrder) return;
          const matching = orders.find((o) => o.id === proofOrder.id);
          if (matching) {
            setProofOrder(null);
            setHostedPayledgerOrder(matching);
          }
        }}
      />

      <PayledgerHostedModal
        open={Boolean(hostedPayledgerOrder)}
        authToken={authToken}
        orderId={hostedPayledgerOrder?.id}
        checkoutUrl={hostedPayledgerOrder?.payledgerCheckoutUrl}
        orderNumber={hostedPayledgerOrder?.orderNumber}
        invoiceRef={hostedPayledgerOrder?.payledgerInvoiceRef || hostedPayledgerOrder?.payledgerInvoiceId}
        providerCode={hostedPayledgerOrder?.payledgerProviderCode}
        amountBdt={
          hostedPayledgerOrder?.payledgerAmountMinor !== undefined
            ? hostedPayledgerOrder.payledgerAmountMinor / 100
            : hostedPayledgerOrder
            ? formatMoney(hostedPayledgerOrder.totalUsd, 'BDT')
            : null
        }
        receivingNumber={hostedPayledgerOrder?.payledgerReceivingNumber}
        accountHolder={hostedPayledgerOrder?.payledgerAccountHolder}
        accountType={hostedPayledgerOrder?.payledgerAccountType}
        onCheckStatus={() => {
          if (hostedPayledgerOrder) {
            handleCheckOrderStatus(hostedPayledgerOrder.id);
          }
        }}
        onPaymentVerified={(payload) => {
          setHostedPayledgerOrder(null);
          onOrderSettledRef.current?.({
            status: 'CONFIRMED',
            orderNumber: payload.order.orderNumber,
            licenseKey: payload.licenseKey,
          });
          showNotice(
            'success',
            payload.licenseKey
              ? `Payment confirmed for ${payload.order.orderNumber}! Active License Key: ${payload.licenseKey}`
              : `Payment confirmed for ${payload.order.orderNumber}!`,
          );
          loadPortal();
        }}
        onClose={() => setHostedPayledgerOrder(null)}
      />

      <InvoiceModal
        order={invoiceOrder}
        currency={currency}
        taxRegistrationNumber={data.taxConfig?.registrationNumber}
        billedToLabel="Billed To"
        billedToPrimary={organization ? organization.name : user.fullName}
        billedToSecondary={user.email}
        totalLabel="Total Paid / Due"
        showCheckoutQuote
        onClose={() => setInvoiceOrder(null)}
      />
    </div>
  );
};
