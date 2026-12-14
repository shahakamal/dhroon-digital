import React, { useCallback, useEffect, useState } from 'react';
import {
  Building2,
  CreditCard,
  KeyRound,
  LayoutDashboard,
  Lock,
  Package,
  RefreshCw,
  ShieldCheck,
  UserCheck,
  Users,
} from 'lucide-react';
import { apiRequest } from '../../api/client';
import { CurrencySelector } from '../common/CurrencySelector';
import { InvoiceModal } from '../common/InvoiceModal';
import { AdminOverviewSection } from './AdminOverviewSection';
import { ApprovalsLicensesTab } from './ApprovalsLicensesTab';
import { CatalogReleasesTab } from './CatalogReleasesTab';
import { CustomersTab } from './CustomersTab';
import { LicensesSection } from './LicensesSection';
import { OrgsSupportTab } from './OrgsSupportTab';
import { AdminTeamTab } from './AdminTeamTab';
import { AuditMaintenanceTab, type BannerFormState } from './AuditMaintenanceTab';
import { ReconciliationModal } from './ReconciliationModal';
import {
  ADMIN_ROLE_VIEW_LIST,
  ADMIN_ROLE_VIEWS,
  ADMIN_UI,
  type AdminOverviewResponse,
  type AdminTab,
  PERMISSION_LABELS,
  ROLE_PRESETS,
} from './constants';
import type { CurrencyCode } from '../../utils/currency';
import type {
  AdminPermission,
  AdminRole,
  DomainConfig,
  HardwareTolerance,
  KnowledgeArticle,
  License,
  MaintenanceConfig,
  Order,
  PaymentAccountType,
  PublicUser,
  ReleaseStage,
  SoftwareProduct,
  TaxConfig,
  UpdateInstallPolicy,
} from '../../types';

interface SuperAdminPanelProps {
  authToken: string;
  currentUser: PublicUser;
  currency: CurrencyCode;
  onCurrencyChange: (code: CurrencyCode) => void;
  onRefreshBootstrap: () => void;
}

export const SuperAdminPanel: React.FC<SuperAdminPanelProps> = ({
  authToken,
  currentUser,
  currency,
  onCurrencyChange,
  onRefreshBootstrap,
}) => {
  const [data, setData] = useState<AdminOverviewResponse | null>(null);
  const assignedRole: AdminRole =
    currentUser.adminRole ??
    (Array.isArray(currentUser.adminPermissions) ? 'SUPPORT_AGENT' : 'MASTER_ADMIN');
  const isMasterOperator = assignedRole === 'MASTER_ADMIN';
  const [selectedViewRole, setSelectedViewRole] = useState<AdminRole>(assignedRole);
  const [tab, setTab] = useState<AdminTab>(() => ADMIN_ROLE_VIEWS[assignedRole].defaultTab);
  const [preferredOrgSubTab, setPreferredOrgSubTab] = useState<'ORGS' | 'RECOVERY' | 'TICKETS' | undefined>(undefined);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    setSelectedViewRole(assignedRole);
    setTab(ADMIN_ROLE_VIEWS[assignedRole].defaultTab);
  }, [currentUser.id, assignedRole]);

  // New Release form
  const [newRelease, setNewRelease] = useState({
    productId: '',
    version: '',
    stage: 'STAGED_ROLLOUT' as ReleaseStage,
    installPolicy: 'SCHEDULED' as UpdateInstallPolicy,
    releaseNotes: '',
  });

  // Catalog Edits, Trial Config, New Product & New Package forms
  const [pkgEdits, setPkgEdits] = useState<Record<string, { priceUsd: number; deviceLimit: number; offlineGraceDays: number }>>({});
  const [trialEdits, setTrialEdits] = useState<Record<string, { trialEnabled: boolean; trialDays: number }>>({});
  const [showNewProductForm, setShowNewProductForm] = useState(false);
  const [newProductForm, setNewProductForm] = useState({
    name: '',
    category: '',
    tagline: '',
    latestVersion: '1.0.0',
    youtubeUrl: '',
    trialEnabled: true,
    trialDays: 14,
    pkgName: 'Standard Annual',
    billingCycle: 'ANNUAL' as 'MONTHLY' | 'ANNUAL' | 'ONCE',
    priceUsd: 99,
    deviceLimit: 2,
    offlineGraceDays: 14,
  });
  const [newPkgProductId, setNewPkgProductId] = useState<string | null>(null);
  const [newPkgForm, setNewPkgForm] = useState({
    name: '',
    billingCycle: 'ANNUAL' as 'MONTHLY' | 'ANNUAL' | 'ONCE',
    priceUsd: 149,
    deviceLimit: 3,
    offlineGraceDays: 14,
  });

  // Admin Team RBAC form
  const [newStaffForm, setNewStaffForm] = useState({
    fullName: '',
    email: '',
    password: '',
    adminRole: 'SUPPORT_AGENT' as AdminRole,
    permissions: [...ROLE_PRESETS.SUPPORT_AGENT] as AdminPermission[],
  });

  // Domain, Coupons, Tax/VAT, Reconciliation & Device Reset state
  const [domainForm, setDomainForm] = useState<DomainConfig>({
    primaryDomain: 'dhroon.digital',
    superAdminDomain: 'superadmin.dhroon.digital',
  });
  const [ticketReplies, setTicketReplies] = useState<Record<string, string>>({});
  const [couponForm, setCouponForm] = useState({
    code: '',
    discountPercent: 10,
    maxUses: '',
  });
  const [taxForm, setTaxForm] = useState<TaxConfig>({
    enabled: false,
    label: 'VAT',
    ratePercent: 15,
    registrationNumber: '',
  });
  const [paymentAccountForm, setPaymentAccountForm] = useState({
    accountType: 'BANK' as PaymentAccountType,
    providerName: '',
    accountTitle: '',
    accountNumber: '',
    branchName: '',
    routingNumber: '',
    instructions: '',
  });
  const [reportMonth, setReportMonth] = useState<string>('ALL');
  const [invoiceOrder, setInvoiceOrder] = useState<Order | null>(null);
  const [reconciliationModalOpen, setReconciliationModalOpen] = useState(false);
  const [expandedLicenseId, setExpandedLicenseId] = useState<string | null>(null);

  // Banner Editor, Knowledge Base, Audit Search Filters & Backup state
  const [bannerForm, setBannerForm] = useState<BannerFormState>({
    enabled: false,
    tone: 'INFO',
    message: '',
    startsAt: '',
    endsAt: '',
    linkLabel: '',
    linkUrl: '',
    maintenanceNotice: '',
  });
  const [kbForm, setKbForm] = useState({
    title: '',
    category: 'LICENSING' as KnowledgeArticle['category'],
    productName: '',
    summary: '',
    stepsText: '',
  });
  const [auditSearch, setAuditSearch] = useState('');
  const [auditActorFilter, setAuditActorFilter] = useState('ALL');
  const [auditDateFrom, setAuditDateFrom] = useState('');
  const [auditDateTo, setAuditDateTo] = useState('');
  const [backupBusy, setBackupBusy] = useState(false);
  const [trendDays, setTrendDays] = useState<7 | 14 | 30>(30);
  const [trendMetricMode, setTrendMetricMode] = useState<'COMBINED' | 'DAILY'>('COMBINED');
  const [installerUploadVersions, setInstallerUploadVersions] = useState<Record<string, string>>({});
  const [uploadingProductId, setUploadingProductId] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [installerUploadStatus, setInstallerUploadStatus] = useState<Record<string, { type: 'success' | 'error'; text: string }>>({});
  const [newProductFile, setNewProductFile] = useState<File | null>(null);
  const [youtubeUrlEdits, setYoutubeUrlEdits] = useState<Record<string, string>>({});
  const [mediaBusyProductId, setMediaBusyProductId] = useState<string | null>(null);

  const hasPermission = (perm: AdminPermission): boolean => {
    if (isMasterOperator) {
      if (selectedViewRole === 'MASTER_ADMIN') return true;
      return ROLE_PRESETS[selectedViewRole].includes(perm);
    }
    if (Array.isArray(currentUser.adminPermissions)) {
      return currentUser.adminPermissions.includes(perm);
    }
    return false;
  };

  const loadAdmin = useCallback(async () => {
    try {
      const raw = await apiRequest<AdminOverviewResponse>('/api/v1/admin/overview', {
        token: authToken,
      });
      if (!raw || typeof raw !== 'object' || !Array.isArray(raw.products) || !Array.isArray(raw.orders)) {
        throw new Error('Unexpected response from Super Admin overview endpoint. Please retry.');
      }
      const res: AdminOverviewResponse = {
        ...raw,
        products: raw.products ?? [],
        orders: raw.orders ?? [],
        subscriptions: Array.isArray(raw.subscriptions) ? raw.subscriptions : [],
        licenses: Array.isArray(raw.licenses) ? raw.licenses : [],
        deviceTrials: Array.isArray(raw.deviceTrials) ? raw.deviceTrials : [],
        organizations: Array.isArray(raw.organizations) ? raw.organizations : [],
        releases: Array.isArray(raw.releases) ? raw.releases : [],
        refundRequests: Array.isArray(raw.refundRequests) ? raw.refundRequests : [],
        supportTickets: Array.isArray(raw.supportTickets) ? raw.supportTickets : [],
        recoveryRequests: Array.isArray(raw.recoveryRequests) ? raw.recoveryRequests : [],
        staffAdmins: Array.isArray(raw.staffAdmins) ? raw.staffAdmins : [],
        paymentAccounts: Array.isArray(raw.paymentAccounts) ? raw.paymentAccounts : [],
        coupons: Array.isArray(raw.coupons) ? raw.coupons : [],
        knowledgeBase: Array.isArray(raw.knowledgeBase) ? raw.knowledgeBase : [],
        securityAlerts: Array.isArray(raw.securityAlerts) ? raw.securityAlerts : [],
        auditLogs: Array.isArray(raw.auditLogs) ? raw.auditLogs : [],
        dailyTrends: Array.isArray(raw.dailyTrends) ? raw.dailyTrends : [],
        backupConfig: raw.backupConfig ?? { autoScheduleEnabled: false, intervalHours: 24 },
        auditVerification: raw.auditVerification ?? { valid: true, checkedCount: 0 },
        domainConfig: raw.domainConfig ?? {
          primaryDomain: 'dhroon.digital',
          superAdminDomain: 'superadmin.dhroon.digital',
        },
        maintenance: raw.maintenance ?? {
          website: false,
          customerDashboard: false,
          licenseApi: false,
          updateServer: false,
          noticeMessage: '',
        },
      };

      const toLocalDatetimeInput = (iso?: string): string => {
        if (!iso) return '';
        const d = new Date(iso);
        if (Number.isNaN(d.getTime())) return '';
        const pad = (n: number) => String(n).padStart(2, '0');
        return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
      };

      setDomainForm(res.domainConfig);
      if (res.taxConfig) setTaxForm(res.taxConfig);
      setBannerForm({
        enabled: res.publicBanner?.enabled ?? false,
        tone: res.publicBanner?.tone ?? 'INFO',
        message: res.publicBanner?.message ?? '',
        startsAt: toLocalDatetimeInput(res.publicBanner?.startsAt),
        endsAt: toLocalDatetimeInput(res.publicBanner?.endsAt),
        linkLabel: res.publicBanner?.linkLabel ?? '',
        linkUrl: res.publicBanner?.linkUrl ?? '',
        maintenanceNotice: res.maintenance?.noticeMessage ?? '',
      });

      const initialPkgEdits: Record<string, { priceUsd: number; deviceLimit: number; offlineGraceDays: number }> = {};
      const initialTrialEdits: Record<string, { trialEnabled: boolean; trialDays: number }> = {};
      const initialYoutubeEdits: Record<string, string> = {};
      for (const p of res.products) {
        initialTrialEdits[p.id] = {
          trialEnabled: p.trialEnabled,
          trialDays: p.trialDays,
        };
        initialYoutubeEdits[p.id] = p.youtubeUrl ?? '';
        for (const pk of p.packages ?? []) {
          initialPkgEdits[pk.id] = {
            priceUsd: pk.priceUsd,
            deviceLimit: pk.deviceLimit,
            offlineGraceDays: pk.offlineGraceDays,
          };
        }
      }
      setPkgEdits(initialPkgEdits);
      setTrialEdits(initialTrialEdits);
      setYoutubeUrlEdits(initialYoutubeEdits);
      setNewRelease((prev) =>
        res.products.length === 0
          ? { ...prev, productId: '' }
          : res.products.some((p) => p.id === prev.productId)
          ? prev
          : { ...prev, productId: res.products[0].id },
      );
      setData(res);
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Failed to load Super Admin console.' });
    }
  }, [authToken]);

  useEffect(() => {
    loadAdmin();
  }, [loadAdmin]);

  const handleOrderDecision = async (orderId: string, decision: 'APPROVE' | 'REJECT') => {
    try {
      await apiRequest(`/api/v1/admin/orders/${orderId}/decision`, {
        method: 'POST',
        token: authToken,
        body: { decision },
      });
      setNotice({
        type: 'success',
        text: decision === 'APPROVE' ? 'Payment verified and license issued.' : 'Order payment rejected.',
      });
      await loadAdmin();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Decision failed.' });
    }
  };

  const handleRefundDecision = async (refundId: string, decision: 'APPROVE' | 'REJECT') => {
    try {
      await apiRequest(`/api/v1/admin/refunds/${refundId}/decision`, {
        method: 'POST',
        token: authToken,
        body: { decision },
      });
      setNotice({ type: 'success', text: `Refund ${decision.toLowerCase()}d.` });
      await loadAdmin();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Refund action failed.' });
    }
  };

  const handleLicenseState = async (licenseId: string, status: 'ACTIVE' | 'SUSPENDED' | 'REVOKED') => {
    try {
      await apiRequest(`/api/v1/admin/licenses/${licenseId}/state`, {
        method: 'POST',
        token: authToken,
        body: { status, reason: `Admin policy transition to ${status}` },
      });
      setNotice({ type: 'success', text: `License set to ${status}.` });
      await loadAdmin();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'State update failed.' });
    }
  };

  const handleResetReplacements = async (licenseId: string) => {
    try {
      await apiRequest(`/api/v1/admin/licenses/${licenseId}/reset-replacements`, {
        method: 'POST',
        token: authToken,
      });
      setNotice({ type: 'success', text: 'Quarterly device replacement limit reset to 0.' });
      await loadAdmin();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Reset failed.' });
    }
  };

  const handleChangeTolerance = async (licenseId: string, hardwareChangeTolerance: HardwareTolerance) => {
    try {
      await apiRequest(`/api/v1/admin/licenses/${licenseId}/tolerance`, {
        method: 'PATCH',
        token: authToken,
        body: { hardwareChangeTolerance },
      });
      setNotice({ type: 'success', text: `Hardware tolerance changed to ${hardwareChangeTolerance}.` });
      await loadAdmin();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Tolerance update failed.' });
    }
  };

  const handleDeactivateDevice = async (licenseId: string, deviceId: string, deviceName: string) => {
    try {
      await apiRequest(`/api/v1/admin/licenses/${licenseId}/devices/${deviceId}/deactivate`, {
        method: 'POST',
        token: authToken,
      });
      setNotice({ type: 'success', text: `Deactivated workstation ${deviceName}.` });
      await loadAdmin();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Deactivation failed.' });
    }
  };

  const handleAppTrialControl = async (
    trialId: string,
    action: 'LOCK' | 'UNLOCK',
    reason?: string,
    extendDays?: number,
  ) => {
    try {
      await apiRequest(`/api/v1/admin/app-trials/${trialId}/control`, {
        method: 'POST',
        token: authToken,
        body: { action, reason, extendDays },
      });
      setNotice({
        type: 'success',
        text:
          action === 'LOCK'
            ? 'Payment popup & workspace lock triggered for app computer. Local data remains preserved.'
            : 'App computer unlocked and active window extended.',
      });
      await loadAdmin();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'App lock update failed.' });
    }
  };

  const handleGenerateBulkLicenses = async (payload: {
    productId: string;
    packageId: string;
    quantity: number;
    deviceLimit: number;
    validityDays: number;
    hardwareChangeTolerance: HardwareTolerance;
    targetEmail?: string;
    note?: string;
  }): Promise<License[]> => {
    try {
      const res = await apiRequest<{ licenses: License[]; assignedToEmail?: string }>(
        '/api/v1/admin/licenses/bulk',
        {
          method: 'POST',
          token: authToken,
          body: payload,
        },
      );
      setNotice({
        type: 'success',
        text: `Issued ${res.licenses.length} active license(s)${
          res.assignedToEmail ? ` for ${res.assignedToEmail}` : ''
        }.`,
      });
      await loadAdmin();
      return res.licenses;
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Bulk license generation failed.' });
      return [];
    }
  };

  const handleUpdateCustomerStatus = async (
    userId: string,
    status: 'ACTIVE' | 'SUSPENDED',
    reason?: string,
  ) => {
    try {
      const res = await apiRequest<{ revokedSessions: number }>(
        `/api/v1/admin/customers/${userId}/status`,
        {
          method: 'POST',
          token: authToken,
          body: { status, reason },
        },
      );
      setNotice({
        type: 'success',
        text:
          status === 'SUSPENDED'
            ? `Customer suspended${res.revokedSessions > 0 ? ` and ${res.revokedSessions} active session(s) revoked` : ''}.`
            : 'Customer account reactivated.',
      });
      await loadAdmin();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Failed to update customer status.' });
    }
  };

  const handleRevokeCustomerSessions = async (userId: string, email: string) => {
    try {
      const res = await apiRequest<{ revokedSessions: number }>(
        `/api/v1/admin/customers/${userId}/revoke-sessions`,
        {
          method: 'POST',
          token: authToken,
        },
      );
      setNotice({
        type: 'success',
        text: `Signed out ${email} (${res.revokedSessions} active session(s) revoked).`,
      });
      await loadAdmin();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Session revocation failed.' });
    }
  };

  const handleSendTestSms = async (recipient: string, message: string) => {
    try {
      const res = await apiRequest<{ deliveryMode: 'SMS_GATEWAY' | 'SANDBOX_PREVIEW' }>(
        '/api/v1/admin/sms/test',
        {
          method: 'POST',
          token: authToken,
          body: { recipient, message },
        },
      );
      setNotice({
        type: 'success',
        text:
          res.deliveryMode === 'SMS_GATEWAY'
            ? 'Test SMS queued via configured live SMS gateway.'
            : 'Test SMS recorded in Sandbox Preview mode (live SMS gateway env vars not configured).',
      });
      await loadAdmin();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Test SMS failed.' });
    }
  };

  const handleCreateCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/v1/admin/coupons', {
        method: 'POST',
        token: authToken,
        body: {
          code: couponForm.code,
          discountPercent: Number(couponForm.discountPercent),
          maxUses: couponForm.maxUses ? Number(couponForm.maxUses) : undefined,
        },
      });
      setCouponForm({ code: '', discountPercent: 10, maxUses: '' });
      setNotice({ type: 'success', text: 'Promo code created and active for checkout.' });
      await loadAdmin();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Failed to create promo code.' });
    }
  };

  const handleToggleCoupon = async (couponId: string, active: boolean) => {
    try {
      await apiRequest(`/api/v1/admin/coupons/${couponId}`, {
        method: 'PATCH',
        token: authToken,
        body: { active },
      });
      setNotice({ type: 'success', text: `Promo code ${active ? 'activated' : 'paused'}.` });
      await loadAdmin();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Coupon update failed.' });
    }
  };

  const handleDeleteCoupon = async (couponId: string) => {
    try {
      await apiRequest(`/api/v1/admin/coupons/${couponId}`, {
        method: 'DELETE',
        token: authToken,
      });
      setNotice({ type: 'success', text: 'Promo code deleted.' });
      await loadAdmin();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Coupon deletion failed.' });
    }
  };

  const handleSaveTaxConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/v1/admin/tax', {
        method: 'PATCH',
        token: authToken,
        body: taxForm,
      });
      setNotice({ type: 'success', text: 'Tax / VAT settings saved.' });
      onRefreshBootstrap();
      await loadAdmin();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Failed to update Tax/VAT settings.' });
    }
  };

  const handleCreatePaymentAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/v1/admin/payment-accounts', {
        method: 'POST',
        token: authToken,
        body: paymentAccountForm,
      });
      setPaymentAccountForm({
        accountType: 'BANK',
        providerName: '',
        accountTitle: '',
        accountNumber: '',
        branchName: '',
        routingNumber: '',
        instructions: '',
      });
      setNotice({ type: 'success', text: 'Payment account added and now visible at dhroon.digital checkout.' });
      onRefreshBootstrap();
      await loadAdmin();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Failed to add payment account.' });
    }
  };

  const handleTogglePaymentAccount = async (accountId: string, active: boolean) => {
    try {
      await apiRequest(`/api/v1/admin/payment-accounts/${accountId}`, {
        method: 'PATCH',
        token: authToken,
        body: { active },
      });
      setNotice({ type: 'success', text: active ? 'Payment account activated.' : 'Payment account paused.' });
      onRefreshBootstrap();
      await loadAdmin();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Failed to update payment account.' });
    }
  };

  const handleDeletePaymentAccount = async (accountId: string) => {
    try {
      await apiRequest(`/api/v1/admin/payment-accounts/${accountId}`, {
        method: 'DELETE',
        token: authToken,
      });
      setNotice({ type: 'success', text: 'Payment account deleted.' });
      onRefreshBootstrap();
      await loadAdmin();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Failed to delete payment account.' });
    }
  };

  const handleUploadInstaller = async (product: SoftwareProduct, file: File) => {
    const targetVersion = (installerUploadVersions[product.id] ?? product.latestVersion).trim() || product.latestVersion;
    const CHUNK_SIZE = 8 * 1024 * 1024;
    const MAX_INSTALLER_SIZE_BYTES = 10 * 1024 * 1024 * 1024;
    const totalChunks = Math.max(1, Math.ceil(file.size / CHUNK_SIZE));

    setUploadingProductId(product.id);
    setUploadProgress(0);
    setInstallerUploadStatus((p) => {
      const next = { ...p };
      delete next[product.id];
      return next;
    });

    try {
      if (file.size === 0) {
        throw new Error('Selected file is empty (0 bytes).');
      }
      if (file.size > MAX_INSTALLER_SIZE_BYTES) {
        throw new Error('File exceeds the 10 GB maximum upload limit.');
      }

      const initRes = await apiRequest<{ uploadId: string; safeName: string }>(
        `/api/v1/admin/products/${product.id}/installer/init`,
        {
          method: 'POST',
          token: authToken,
          body: {
            fileName: file.name,
            totalSize: file.size,
            totalChunks,
            version: targetVersion,
          },
        },
      );

      for (let chunkIndex = 0; chunkIndex < totalChunks; chunkIndex++) {
        const start = chunkIndex * CHUNK_SIZE;
        const end = Math.min(file.size, start + CHUNK_SIZE);
        const sliceBlob = file.slice(start, end);

        await new Promise<void>((resolve, reject) => {
          const xhr = new XMLHttpRequest();
          xhr.open('POST', `/api/v1/admin/products/${product.id}/installer/chunk`, true);
          xhr.setRequestHeader('Authorization', `Bearer ${authToken}`);
          xhr.setRequestHeader('Content-Type', 'application/octet-stream');
          xhr.setRequestHeader('X-Upload-Id', initRes.uploadId);
          xhr.setRequestHeader('X-Chunk-Index', String(chunkIndex));
          xhr.upload.onprogress = (ev) => {
            if (ev.lengthComputable) {
              const overall = Math.min(99, Math.round(((start + ev.loaded) / file.size) * 100));
              setUploadProgress(overall);
            }
          };
          xhr.onload = () => {
            if (xhr.status >= 200 && xhr.status < 300) {
              setUploadProgress(Math.min(99, Math.round((end / file.size) * 100)));
              resolve();
            } else {
              try {
                const parsed = JSON.parse(xhr.responseText) as { error?: string };
                reject(new Error(parsed.error || `Chunk upload failed (${xhr.status})`));
              } catch {
                reject(new Error(`Chunk upload failed (HTTP ${xhr.status})`));
              }
            }
          };
          xhr.onerror = () => reject(new Error('Network error while uploading file chunk.'));
          xhr.send(sliceBlob);
        });
      }

      await apiRequest(`/api/v1/admin/products/${product.id}/installer/complete`, {
        method: 'POST',
        token: authToken,
        body: { uploadId: initRes.uploadId },
      });

      setUploadProgress(100);
      const okMsg = `Uploaded ${initRes.safeName} for ${product.name} v${targetVersion}. Live on Storefront & Portal.`;
      setNotice({ type: 'success', text: okMsg });
      setInstallerUploadStatus((p) => ({ ...p, [product.id]: { type: 'success', text: okMsg } }));
      setInstallerUploadVersions((p) => {
        const next = { ...p };
        delete next[product.id];
        return next;
      });
      onRefreshBootstrap();
      await loadAdmin();
      return true;
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Installer upload failed.';
      setNotice({ type: 'error', text: errMsg });
      setInstallerUploadStatus((p) => ({ ...p, [product.id]: { type: 'error', text: errMsg } }));
      return false;
    } finally {
      setUploadingProductId(null);
      setUploadProgress(0);
    }
  };

  const handleRemoveInstaller = async (productId: string) => {
    try {
      await apiRequest(`/api/v1/admin/products/${productId}/installer`, {
        method: 'DELETE',
        token: authToken,
      });
      setNotice({ type: 'success', text: 'Uploaded installer file deleted from disk.' });
      setInstallerUploadStatus((p) => {
        const next = { ...p };
        delete next[productId];
        return next;
      });
      onRefreshBootstrap();
      await loadAdmin();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Could not delete installer file.' });
    }
  };

  const handleDeleteProduct = async (productId: string) => {
    try {
      await apiRequest(`/api/v1/admin/products/${productId}`, {
        method: 'DELETE',
        token: authToken,
      });
      setNotice({ type: 'success', text: 'Software app and its installer files deleted.' });
      setInstallerUploadStatus((p) => {
        const next = { ...p };
        delete next[productId];
        return next;
      });
      onRefreshBootstrap();
      await loadAdmin();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Could not delete software app.' });
    }
  };

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const created = await apiRequest<{ product: SoftwareProduct }>('/api/v1/admin/products', {
        method: 'POST',
        token: authToken,
        body: {
          name: newProductForm.name,
          category: newProductForm.category,
          tagline: newProductForm.tagline,
          latestVersion: newProductForm.latestVersion,
          youtubeUrl: newProductForm.youtubeUrl.trim() || undefined,
          trialEnabled: newProductForm.trialEnabled,
          trialDays: newProductForm.trialDays,
          initialPackage: {
            name: newProductForm.pkgName,
            billingCycle: newProductForm.billingCycle,
            priceUsd: newProductForm.priceUsd,
            deviceLimit: newProductForm.deviceLimit,
            offlineGraceDays: newProductForm.offlineGraceDays,
          },
        },
      });
      const fileToUpload = newProductFile;
      setNewProductFile(null);
      setShowNewProductForm(false);
      setNewProductForm({
        name: '',
        category: '',
        tagline: '',
        latestVersion: '1.0.0',
        youtubeUrl: '',
        trialEnabled: true,
        trialDays: 14,
        pkgName: 'Standard Annual',
        billingCycle: 'ANNUAL',
        priceUsd: 99,
        deviceLimit: 2,
        offlineGraceDays: 14,
      });
      if (fileToUpload) {
        const uploaded = await handleUploadInstaller(created.product, fileToUpload);
        if (!uploaded) {
          onRefreshBootstrap();
          await loadAdmin();
        }
      } else {
        setNotice({ type: 'success', text: 'New software product added to the public storefront.' });
        onRefreshBootstrap();
        await loadAdmin();
      }
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Could not create software product.' });
    }
  };

  const handleSaveYoutubeUrl = async (productId: string, urlOverride?: string) => {
    const rawUrl = urlOverride !== undefined ? urlOverride : (youtubeUrlEdits[productId] ?? '');
    setMediaBusyProductId(productId);
    try {
      await apiRequest(`/api/v1/admin/products/${productId}`, {
        method: 'PATCH',
        token: authToken,
        body: { youtubeUrl: rawUrl.trim() },
      });
      setNotice({
        type: 'success',
        text: rawUrl.trim() ? 'YouTube demo video saved.' : 'YouTube demo video removed.',
      });
      onRefreshBootstrap();
      await loadAdmin();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Failed to save YouTube URL.' });
    } finally {
      setMediaBusyProductId(null);
    }
  };

  const handleUploadProductMedia = async (
    productId: string,
    files: FileList,
    role: 'cover' | 'gallery',
  ) => {
    setMediaBusyProductId(productId);
    try {
      const fileArray = Array.from(files);
      for (const file of fileArray) {
        if (file.size === 0) {
          throw new Error(`"${file.name}" is empty.`);
        }
        if (file.size > 10 * 1024 * 1024) {
          throw new Error(`"${file.name}" exceeds the 10 MB image limit.`);
        }
        const buf = await file.arrayBuffer();
        const res = await fetch(`/api/v1/admin/products/${productId}/media`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${authToken}`,
            'Content-Type': 'application/octet-stream',
            'X-File-Name': encodeURIComponent(file.name),
            'X-Media-Role': role,
          },
          body: buf,
        });
        if (!res.ok) {
          const parsed = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(parsed.error || `Failed to upload "${file.name}".`);
        }
      }
      setNotice({
        type: 'success',
        text:
          role === 'cover'
            ? 'Main cover image updated.'
            : `Uploaded ${fileArray.length} product photo${fileArray.length > 1 ? 's' : ''}.`,
      });
      onRefreshBootstrap();
      await loadAdmin();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Image upload failed.' });
    } finally {
      setMediaBusyProductId(null);
    }
  };

  const handleSetCoverImage = async (productId: string, imageUrl: string) => {
    setMediaBusyProductId(productId);
    try {
      await apiRequest(`/api/v1/admin/products/${productId}`, {
        method: 'PATCH',
        token: authToken,
        body: { imageUrl },
      });
      setNotice({ type: 'success', text: 'Main cover photo updated.' });
      onRefreshBootstrap();
      await loadAdmin();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Failed to update cover photo.' });
    } finally {
      setMediaBusyProductId(null);
    }
  };

  const handleDeleteProductMedia = async (productId: string, imageUrl: string) => {
    setMediaBusyProductId(productId);
    try {
      await apiRequest(`/api/v1/admin/products/${productId}/media`, {
        method: 'DELETE',
        token: authToken,
        body: { imageUrl },
      });
      setNotice({ type: 'success', text: 'Photo deleted from product gallery.' });
      onRefreshBootstrap();
      await loadAdmin();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Could not delete photo.' });
    } finally {
      setMediaBusyProductId(null);
    }
  };

  const handleSaveTrial = async (productId: string) => {
    const edit = trialEdits[productId];
    if (!edit) return;
    try {
      await apiRequest(`/api/v1/admin/products/${productId}`, {
        method: 'PATCH',
        token: authToken,
        body: edit,
      });
      setNotice({ type: 'success', text: 'Free trial configuration updated.' });
      onRefreshBootstrap();
      await loadAdmin();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Failed to update trial settings.' });
    }
  };

  const handleAddPackage = async (e: React.FormEvent, productId: string) => {
    e.preventDefault();
    try {
      await apiRequest(`/api/v1/admin/products/${productId}/packages`, {
        method: 'POST',
        token: authToken,
        body: newPkgForm,
      });
      setNewPkgProductId(null);
      setNewPkgForm({
        name: '',
        billingCycle: 'ANNUAL',
        priceUsd: 149,
        deviceLimit: 3,
        offlineGraceDays: 14,
      });
      setNotice({ type: 'success', text: 'New pricing package added and published to storefront.' });
      onRefreshBootstrap();
      await loadAdmin();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Could not add package.' });
    }
  };

  const handleSavePackage = async (packageId: string) => {
    const edit = pkgEdits[packageId];
    if (!edit) return;
    try {
      await apiRequest(`/api/v1/admin/packages/${packageId}`, {
        method: 'PATCH',
        token: authToken,
        body: edit,
      });
      setNotice({ type: 'success', text: 'Package pricing and limits updated for new orders.' });
      onRefreshBootstrap();
      await loadAdmin();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Package update failed.' });
    }
  };

  const handleDeletePackage = async (packageId: string) => {
    try {
      await apiRequest(`/api/v1/admin/packages/${packageId}`, {
        method: 'DELETE',
        token: authToken,
      });
      setNotice({ type: 'success', text: 'Pricing package deleted.' });
      onRefreshBootstrap();
      await loadAdmin();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Could not delete package.' });
    }
  };

  const handlePublishRelease = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/v1/admin/releases', {
        method: 'POST',
        token: authToken,
        body: newRelease,
      });
      setNewRelease((p) => ({ ...p, version: '', releaseNotes: '' }));
      setNotice({ type: 'success', text: 'Software release published.' });
      onRefreshBootstrap();
      await loadAdmin();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Release creation failed.' });
    }
  };

  const handleUpdateRelease = async (
    releaseId: string,
    patch: { stage?: ReleaseStage; installPolicy?: UpdateInstallPolicy; rolloutPercent?: number },
  ) => {
    try {
      await apiRequest(`/api/v1/admin/releases/${releaseId}`, {
        method: 'PATCH',
        token: authToken,
        body: patch,
      });
      setNotice({ type: 'success', text: 'Release policy updated.' });
      onRefreshBootstrap();
      await loadAdmin();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Release update failed.' });
    }
  };

  const handleSimulateCrashSpike = async (releaseId: string) => {
    try {
      await apiRequest(`/api/v1/admin/releases/${releaseId}/crash-report`, {
        method: 'POST',
        token: authToken,
        body: { errorRatePercent: 4.8, crashCount: 28 },
      });
      setNotice({ type: 'error', text: 'Crash spike alert triggered on release. Use One-Click Rollback if needed.' });
      await loadAdmin();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Crash telemetry update failed.' });
    }
  };

  const handleRollbackRelease = async (releaseId: string) => {
    try {
      const res = await apiRequest<{ restoredVersion: string; product?: SoftwareProduct }>(
        `/api/v1/admin/releases/${releaseId}/rollback`,
        {
          method: 'POST',
          token: authToken,
        },
      );
      if (res.product?.id) {
        const rolledProductId = res.product.id;
        setInstallerUploadVersions((p) => {
          const next = { ...p };
          delete next[rolledProductId];
          return next;
        });
      }
      setNotice({
        type: 'success',
        text: `One-click rollback complete. Restored stable version v${res.restoredVersion}.`,
      });
      onRefreshBootstrap();
      await loadAdmin();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Rollback failed.' });
    }
  };

  const handleDeleteRelease = async (releaseId: string) => {
    try {
      await apiRequest(`/api/v1/admin/releases/${releaseId}`, {
        method: 'DELETE',
        token: authToken,
      });
      setNotice({ type: 'success', text: 'Release record deleted.' });
      onRefreshBootstrap();
      await loadAdmin();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Could not delete release.' });
    }
  };

  const handleSaveBannerAndNotice = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/v1/admin/banner', {
        method: 'PATCH',
        token: authToken,
        body: {
          enabled: bannerForm.enabled,
          tone: bannerForm.tone,
          message: bannerForm.message,
          startsAt: bannerForm.startsAt ? new Date(bannerForm.startsAt).toISOString() : '',
          endsAt: bannerForm.endsAt ? new Date(bannerForm.endsAt).toISOString() : '',
          linkLabel: bannerForm.linkLabel,
          linkUrl: bannerForm.linkUrl,
        },
      });
      await apiRequest('/api/v1/admin/maintenance', {
        method: 'PATCH',
        token: authToken,
        body: { noticeMessage: bannerForm.maintenanceNotice },
      });
      setNotice({ type: 'success', text: 'Public storefront banner and notice saved.' });
      onRefreshBootstrap();
      await loadAdmin();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Failed to save public notice.' });
    }
  };

  const handleCreateKbArticle = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const steps = kbForm.stepsText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);
      await apiRequest('/api/v1/admin/knowledge', {
        method: 'POST',
        token: authToken,
        body: {
          title: kbForm.title,
          category: kbForm.category,
          productName: kbForm.productName || undefined,
          summary: kbForm.summary,
          steps,
          published: true,
        },
      });
      setKbForm({ title: '', category: 'LICENSING', productName: '', summary: '', stepsText: '' });
      setNotice({ type: 'success', text: 'Knowledge base article published.' });
      onRefreshBootstrap();
      await loadAdmin();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Failed to create FAQ article.' });
    }
  };

  const handleToggleKbArticle = async (articleId: string, published: boolean) => {
    try {
      await apiRequest(`/api/v1/admin/knowledge/${articleId}`, {
        method: 'PATCH',
        token: authToken,
        body: { published },
      });
      onRefreshBootstrap();
      await loadAdmin();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Update failed.' });
    }
  };

  const handleDeleteKbArticle = async (articleId: string) => {
    try {
      await apiRequest(`/api/v1/admin/knowledge/${articleId}`, {
        method: 'DELETE',
        token: authToken,
      });
      onRefreshBootstrap();
      await loadAdmin();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Delete failed.' });
    }
  };

  const handleAcknowledgeAlert = async (alertId: string) => {
    try {
      await apiRequest(`/api/v1/admin/security-alerts/${alertId}/acknowledge`, {
        method: 'POST',
        token: authToken,
      });
      await loadAdmin();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Could not acknowledge alert.' });
    }
  };

  const handleVerifyAuditChain = async () => {
    try {
      const res = await apiRequest<{ verification: { valid: boolean; checkedCount: number; brokenAtSeq?: number } }>(
        '/api/v1/admin/audit/verify',
        {
          method: 'POST',
          token: authToken,
        },
      );
      setNotice({
        type: res.verification.valid ? 'success' : 'error',
        text: res.verification.valid
          ? `Tamper check passed: all ${res.verification.checkedCount} SHA-256 audit entries are intact.`
          : `Tamper alert: hash mismatch detected at entry #${res.verification.brokenAtSeq ?? 'unknown'}!`,
      });
      await loadAdmin();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Audit verification failed.' });
    }
  };

  const handleExportBackup = async () => {
    setBackupBusy(true);
    try {
      const res = await apiRequest<{
        exportedAt: string;
        exportedBy: string;
        integrityHash: string;
        snapshot: Record<string, unknown>;
      }>('/api/v1/admin/backup/export', { token: authToken });
      const blob = new Blob([JSON.stringify(res, null, 2)], { type: 'application/json;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `dhroon-backup-${res.exportedAt.slice(0, 10)}.json`;
      link.click();
      URL.revokeObjectURL(url);
      setNotice({
        type: 'success',
        text: `Sanitized backup exported (SHA-256: ${res.integrityHash.slice(0, 12)}...).`,
      });
      await loadAdmin();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Backup export failed.' });
    } finally {
      setBackupBusy(false);
    }
  };

  const handleUpdateBackupConfig = async (patch: { autoScheduleEnabled?: boolean; intervalHours?: number }) => {
    try {
      await apiRequest('/api/v1/admin/backup/config', {
        method: 'PATCH',
        token: authToken,
        body: patch,
      });
      setNotice({ type: 'success', text: 'Automated backup schedule updated.' });
      await loadAdmin();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Failed to update schedule.' });
    }
  };

  const handleOrgVerification = async (orgId: string, decision: 'VERIFIED' | 'REJECTED') => {
    try {
      await apiRequest(`/api/v1/admin/organizations/${orgId}/verify`, {
        method: 'POST',
        token: authToken,
        body: { decision },
      });
      setNotice({ type: 'success', text: `Organization marked ${decision}.` });
      await loadAdmin();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Verification action failed.' });
    }
  };

  const handleSuccessionDecision = async (orgId: string, reqId: string, decision: 'APPROVED' | 'REJECTED') => {
    try {
      await apiRequest(`/api/v1/admin/organizations/${orgId}/succession/${reqId}/decision`, {
        method: 'POST',
        token: authToken,
        body: { decision },
      });
      setNotice({ type: 'success', text: `CEO transfer ${decision.toLowerCase()}.` });
      await loadAdmin();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Succession decision failed.' });
    }
  };

  const handleClosureDecision = async (orgId: string, closureId: string, decision: 'APPROVED' | 'REJECTED') => {
    try {
      await apiRequest(`/api/v1/admin/organizations/${orgId}/closure/${closureId}/decision`, {
        method: 'POST',
        token: authToken,
        body: { decision },
      });
      setNotice({ type: 'success', text: `Organization closure ${decision.toLowerCase()}.` });
      await loadAdmin();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Closure decision failed.' });
    }
  };

  const handleRecoveryDecision = async (recId: string, decision: 'APPROVED' | 'REJECTED') => {
    try {
      await apiRequest(`/api/v1/admin/recovery/${recId}/decision`, {
        method: 'POST',
        token: authToken,
        body: { decision },
      });
      setNotice({ type: 'success', text: `Recovery application ${decision.toLowerCase()}.` });
      await loadAdmin();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Recovery decision failed.' });
    }
  };

  const handleUpdateTicket = async (
    ticketId: string,
    status: 'OPEN' | 'IN_PROGRESS' | 'ESCALATED' | 'RESOLVED',
    reply?: string,
  ) => {
    try {
      await apiRequest(`/api/v1/admin/tickets/${ticketId}`, {
        method: 'PATCH',
        token: authToken,
        body: { status, reply },
      });
      if (reply) setTicketReplies((p) => ({ ...p, [ticketId]: '' }));
      setNotice({ type: 'success', text: 'Support ticket updated.' });
      await loadAdmin();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Ticket update failed.' });
    }
  };

  const handleCreateStaffAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/v1/admin/staff', {
        method: 'POST',
        token: authToken,
        body: newStaffForm,
      });
      setNewStaffForm({
        fullName: '',
        email: '',
        password: '',
        adminRole: 'SUPPORT_AGENT',
        permissions: [...ROLE_PRESETS.SUPPORT_AGENT],
      });
      setNotice({ type: 'success', text: 'Staff admin account created. They can sign in with their email, password, and MFA code.' });
      await loadAdmin();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Failed to create staff admin.' });
    }
  };

  const handleUpdateStaffAdmin = async (
    staffId: string,
    patch: { status?: 'ACTIVE' | 'SUSPENDED'; adminRole?: AdminRole; permissions?: AdminPermission[] },
  ) => {
    try {
      await apiRequest(`/api/v1/admin/staff/${staffId}`, {
        method: 'PATCH',
        token: authToken,
        body: patch,
      });
      setNotice({ type: 'success', text: 'Staff admin account updated.' });
      await loadAdmin();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Could not update staff admin.' });
    }
  };

  const handleRemoveStaffAdmin = async (staffId: string) => {
    try {
      await apiRequest(`/api/v1/admin/staff/${staffId}`, {
        method: 'DELETE',
        token: authToken,
      });
      setNotice({ type: 'success', text: 'Staff admin removed.' });
      await loadAdmin();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Could not remove staff admin.' });
    }
  };

  const handleToggleMaintenance = async (patch: Partial<MaintenanceConfig>) => {
    try {
      await apiRequest('/api/v1/admin/maintenance', {
        method: 'PATCH',
        token: authToken,
        body: patch,
      });
      setNotice({ type: 'success', text: 'Maintenance mode setting updated.' });
      onRefreshBootstrap();
      await loadAdmin();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Maintenance toggle failed.' });
    }
  };

  const handleSaveDomains = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/v1/admin/domains', {
        method: 'PATCH',
        token: authToken,
        body: domainForm,
      });
      setNotice({
        type: 'success',
        text: `Domain routing saved (${domainForm.primaryDomain} / ${domainForm.superAdminDomain}).`,
      });
      onRefreshBootstrap();
      await loadAdmin();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Domain update failed.' });
    }
  };

  if (!data) {
    return (
      <div className="min-h-[calc(100vh-65px)] bg-[#F8FAFC]">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-12 space-y-4">
          {notice && (
            <div className="p-3.5 rounded-xl border border-red-200 bg-red-50 text-xs text-red-700 flex items-center justify-between gap-3">
              <span>{notice.text}</span>
              <button type="button" onClick={loadAdmin} className="underline shrink-0 cursor-pointer">
                Retry
              </button>
            </div>
          )}
          <div className={`${ADMIN_UI.card} px-6 py-8 text-xs text-slate-500`}>
            Loading Super Admin console...
          </div>
        </div>
      </div>
    );
  }

  const ordersList = Array.isArray(data.orders) ? data.orders : [];
  const refundRequestsList = Array.isArray(data.refundRequests) ? data.refundRequests : [];
  const organizationsList = Array.isArray(data.organizations) ? data.organizations : [];
  const supportTicketsList = Array.isArray(data.supportTickets) ? data.supportTickets : [];
  const releasesList = Array.isArray(data.releases) ? data.releases : [];
  const licensesList = Array.isArray(data.licenses) ? data.licenses : [];
  const productsList = Array.isArray(data.products) ? data.products : [];
  const staffAdminsList = Array.isArray(data.staffAdmins) ? data.staffAdmins : [];
  const couponsList = Array.isArray(data.coupons) ? data.coupons : [];
  const recoveryRequestsList = Array.isArray(data.recoveryRequests) ? data.recoveryRequests : [];
  const auditLogsList = Array.isArray(data.auditLogs) ? data.auditLogs : [];

  const pendingOrdersCount = ordersList.filter((o) => o.status === 'PENDING_VERIFICATION').length;
  const pendingRefundsCount = refundRequestsList.filter((r) => r.status === 'PENDING').length;
  const pendingOrgCount = organizationsList.filter((o) => o.verificationStatus === 'PENDING_REVIEW').length;
  const pendingRecoveryCount = recoveryRequestsList.filter((r) => r.status === 'PENDING_REVIEW').length;
  const openTicketsCount = supportTicketsList.filter((t) => t.status !== 'RESOLVED').length;
  const unackedAlertsCount = (data.securityAlerts ?? []).filter((a) => !a.acknowledged).length;
  const crashAlertReleasesCount = releasesList.filter(
    (r) => r.stage !== 'ROLLED_BACK' && (r.errorRatePercent >= 1.5 || r.crashCount >= 10),
  ).length;
  const approvedRefunds = refundRequestsList.filter((r) => r.status === 'APPROVED');
  const settledAllOrdersTotal = ordersList
    .filter((o) => o.status === 'CONFIRMED' || o.status === 'REFUNDED')
    .reduce((sum, o) => sum + o.totalUsd, 0);
  const allApprovedRefundsTotal = approvedRefunds.reduce((sum, r) => sum + r.amountUsd, 0);
  const unrecordedAllRefundsTotal = ordersList
    .filter((o) => o.status === 'REFUNDED' && !approvedRefunds.some((r) => r.orderId === o.id))
    .reduce((sum, o) => sum + o.totalUsd, 0);
  const confirmedRevenue = Math.max(0, settledAllOrdersTotal - allApprovedRefundsTotal - unrecordedAllRefundsTotal);

  // Monthly Revenue & Payment Reconciliation Metrics
  const availableMonths = Array.from(
    new Set(ordersList.map((o) => (o.createdAt ?? '').slice(0, 7)).filter(Boolean)),
  ).sort((a, b) => b.localeCompare(a));

  const filteredReportOrders =
    reportMonth === 'ALL'
      ? ordersList
      : ordersList.filter((o) => (o.createdAt ?? '').startsWith(reportMonth));

  const settledReportOrders = filteredReportOrders.filter(
    (o) => o.status === 'CONFIRMED' || o.status === 'REFUNDED',
  );
  const settledReportOrderIds = new Set(settledReportOrders.map((o) => o.id));
  const reportGrossSubtotal = settledReportOrders.reduce(
    (sum, o) => sum + (o.subtotalUsd ?? (o.items ?? []).reduce((s, it) => s + it.commercialSnapshot.priceUsd, 0)),
    0,
  );
  const reportDiscounts = settledReportOrders.reduce((sum, o) => sum + (o.discountUsd ?? 0), 0);
  const reportTaxCollected = settledReportOrders.reduce((sum, o) => sum + (o.taxUsd ?? 0), 0);
  const reportSettledTotal = settledReportOrders.reduce((sum, o) => sum + o.totalUsd, 0);
  const recordedReportRefunds = approvedRefunds
    .filter((r) => settledReportOrderIds.has(r.orderId))
    .reduce((sum, r) => sum + r.amountUsd, 0);
  const legacyUnrecordedReportRefunds = settledReportOrders
    .filter((o) => o.status === 'REFUNDED' && !approvedRefunds.some((r) => r.orderId === o.id))
    .reduce((sum, o) => sum + o.totalUsd, 0);
  const reportRefundedTotal = recordedReportRefunds + legacyUnrecordedReportRefunds;
  const reportNetRevenue = Math.max(0, reportSettledTotal - reportRefundedTotal);

  const confirmedReportOrders = filteredReportOrders.filter((o) => o.status === 'CONFIRMED');
  const methodBreakdown = (['PAYLEDGER', 'MANUAL_BANK', 'GATEWAY', 'DIRECT_MERCHANT'] as const).map((method) => {
    const matching = confirmedReportOrders.filter((o) => o.paymentMethod === method);
    return {
      method,
      count: matching.length,
      total: matching.reduce((s, o) => s + o.totalUsd, 0),
    };
  });

  const csvSafeCell = (raw: string | number | undefined): string => {
    const str = String(raw ?? '');
    const neutralized = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
    return `"${neutralized.replace(/"/g, '""')}"`;
  };

  const handleExportReconciliationCsv = () => {
    const header = [
      'OrderNumber',
      'Date',
      'Status',
      'PaymentMethod',
      'BankReference',
      'Products',
      'SubtotalUSD',
      'PromoCode',
      'DiscountUSD',
      'TaxLabel',
      'TaxUSD',
      'TotalUSD',
    ];
    const rows = filteredReportOrders.map((o) => {
      const sub = o.subtotalUsd ?? o.items.reduce((s, it) => s + it.commercialSnapshot.priceUsd, 0);
      const prodNames = o.items.map((it) => `${it.commercialSnapshot.productName} (${it.commercialSnapshot.packageName})`).join('; ');
      return [
        csvSafeCell(o.orderNumber),
        csvSafeCell(o.createdAt.slice(0, 10)),
        csvSafeCell(o.status),
        csvSafeCell(o.paymentMethod),
        csvSafeCell(o.bankReference ?? ''),
        csvSafeCell(prodNames),
        csvSafeCell(sub.toFixed(2)),
        csvSafeCell(o.discountCode ?? ''),
        csvSafeCell((o.discountUsd ?? 0).toFixed(2)),
        csvSafeCell(o.taxLabel ?? ''),
        csvSafeCell((o.taxUsd ?? 0).toFixed(2)),
        csvSafeCell(o.totalUsd.toFixed(2)),
      ].join(',');
    });
    const csvContent = [header.join(','), ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `dhroon-reconciliation-${reportMonth}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const activeLicensesCount = licensesList.filter((l) => l.status === 'ACTIVE').length;
  const activePermissionCount = isMasterOperator
    ? PERMISSION_LABELS.length
    : (currentUser.adminPermissions?.length ?? 0);

  // Non-master staff admins are strictly locked to their assigned role's view mode.
  // Master Admins can switch between role lenses (Master, Auditor, Support, Product Mgr) to simplify focus.
  const effectiveViewRole: AdminRole = isMasterOperator ? selectedViewRole : assignedRole;
  const activeViewProfile = ADMIN_ROLE_VIEWS[effectiveViewRole];

  const handleViewRoleChange = (nextRole: AdminRole) => {
    if (!isMasterOperator) return;
    setSelectedViewRole(nextRole);
    const nextProfile = ADMIN_ROLE_VIEWS[nextRole];
    if (!nextProfile.tabs.includes(tab)) {
      setTab(nextProfile.defaultTab);
    }
  };

  const navItems: Array<{
    id: AdminTab;
    label: string;
    subtitle: string;
    icon: React.ComponentType<{ className?: string }>;
    badgeCount?: number;
    writePerms?: AdminPermission[];
  }> = [
    {
      id: 'OVERVIEW',
      label: 'Overview',
      subtitle: 'KPI summary, pending action queues, and daily activation trends.',
      icon: LayoutDashboard,
    },
    {
      id: 'COMMERCE',
      label: effectiveViewRole === 'RELEASE_MANAGER' ? 'Promos & Billing' : 'Orders & Billing',
      subtitle:
        effectiveViewRole === 'RELEASE_MANAGER'
          ? 'Create promotional discount coupons and review VAT configuration.'
          : 'Verify bank transfers, manage refunds, reconcile revenue, and configure VAT or promo codes.',
      icon: CreditCard,
      badgeCount:
        hasPermission('orders:verify') || hasPermission('refunds:decide')
          ? pendingOrdersCount + pendingRefundsCount
          : undefined,
      writePerms: ['orders:verify', 'refunds:decide', 'catalog:manage'],
    },
    {
      id: 'LICENSES',
      label: 'Licenses & PCs',
      subtitle: 'Search license IDs, control device bindings, hardware tolerance, and quarterly resets.',
      icon: KeyRound,
      writePerms: ['licenses:control'],
    },
    {
      id: 'CATALOG_RELEASES',
      label: 'Software & Releases',
      subtitle: 'Upload desktop installers, manage pricing packages, release rollout stages, and FAQ.',
      icon: Package,
      badgeCount: crashAlertReleasesCount,
      writePerms: ['catalog:manage', 'releases:publish'],
    },
    {
      id: 'ORGANIZATIONS',
      label: 'Orgs & Support',
      subtitle: 'Verify organizations, approve CEO transfers, review recovery forms, and resolve tickets.',
      icon: Building2,
      badgeCount: pendingOrgCount + pendingRecoveryCount + openTicketsCount,
      writePerms: ['orgs:verify', 'support:manage'],
    },
    {
      id: 'CUSTOMERS',
      label: 'Customers',
      subtitle: 'Inspect registered customers, revoke active sessions, or suspend abusive accounts.',
      icon: UserCheck,
      badgeCount: (data.customers ?? []).filter((c) => c.status === 'SUSPENDED').length || undefined,
      writePerms: ['orgs:verify', 'support:manage'],
    },
    {
      id: 'ADMIN_TEAM',
      label: 'Admin Team',
      subtitle: 'Delegate scoped staff admin roles and review active RBAC permissions.',
      icon: Users,
      writePerms: ['admins:manage'],
    },
    {
      id: 'AUDIT_MAINTENANCE',
      label: effectiveViewRole === 'FINANCE_AUDITOR' ? 'Security & Audit Logs' : 'Security & Audit',
      subtitle:
        effectiveViewRole === 'FINANCE_AUDITOR'
          ? 'Inspect security alerts and verify SHA-256 tamper-evident audit chain integrity.'
          : 'Inspect failed login alerts, SHA-256 audit chain integrity, backups, maintenance, and domains.',
      icon: ShieldCheck,
      badgeCount: unackedAlertsCount,
      writePerms: ['system:settings'],
    },
  ];

  const visibleNavItems =
    effectiveViewRole === 'MASTER_ADMIN'
      ? navItems
      : navItems.filter(
          (item) =>
            activeViewProfile.tabs.includes(item.id) ||
            (!isMasterOperator && Boolean(item.writePerms?.some((p) => hasPermission(p)))),
        );

  const visibleTabIds = visibleNavItems.map((item) => item.id);
  const currentTab: AdminTab = visibleTabIds.includes(tab) ? tab : activeViewProfile.defaultTab;
  const activeNav = visibleNavItems.find((item) => item.id === currentTab) ?? visibleNavItems[0];
  const activeNavReadOnly =
    activeNav.writePerms !== undefined && !activeNav.writePerms.some((p) => hasPermission(p));

  return (
    <div className="min-h-[calc(100vh-65px)] bg-[#F8FAFC]">
      <div
        className={`max-w-[1440px] mx-auto px-4 sm:px-6 py-6 flex flex-col lg:flex-row gap-6 items-start ${
          invoiceOrder || reconciliationModalOpen ? 'print:hidden' : ''
        }`}
      >
        {/* Fixed 252px Desktop Sidebar */}
        <aside className={`hidden lg:flex lg:flex-col w-[252px] shrink-0 ${ADMIN_UI.card} p-3.5 space-y-4 sticky top-20`}>
          <div className="px-2.5 pt-1 pb-3.5 border-b border-slate-200 space-y-1">
            <div className="text-xs font-semibold text-slate-900 truncate">{currentUser.fullName}</div>
            <div className="text-[11px] font-mono text-slate-500 truncate">
              {assignedRole}
            </div>
            <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1 tabular-nums">
              <span>{isMasterOperator ? 'Full RBAC access' : `${activePermissionCount}/${PERMISSION_LABELS.length} scopes`}</span>
              <span>{staffAdminsList.length} staff</span>
            </div>
          </div>

          <div className="px-2.5 pb-3.5 border-b border-slate-200 space-y-1">
            <div className="flex items-center justify-between text-[11px] font-medium text-slate-600">
              <span>Workspace Mode</span>
              {!isMasterOperator && (
                <Lock className="w-3 h-3 text-slate-400" aria-label="Role view locked" />
              )}
            </div>
            <div className="text-xs font-semibold text-slate-900">{activeViewProfile.label}</div>
            <p className="text-[11px] text-slate-500 leading-relaxed">{activeViewProfile.description}</p>
          </div>

          <nav aria-label="Super Admin sections" className="space-y-1">
            {visibleNavItems.map((item) => {
              const Icon = item.icon;
              const isActive = currentTab === item.id;
              const isReadOnlySection =
                item.writePerms !== undefined && !item.writePerms.some((p) => hasPermission(p));
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`w-full flex items-center justify-between gap-2.5 px-3 py-2 text-xs font-medium rounded-lg transition-colors duration-150 text-left cursor-pointer ${
                    isActive
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </span>
                  <span className="flex items-center gap-1.5 shrink-0">
                    {isReadOnlySection && (
                      <Lock
                        aria-label="Read-only scope"
                        className={`w-3 h-3 ${isActive ? 'text-slate-300' : 'text-slate-400'}`}
                      />
                    )}
                    {item.badgeCount !== undefined && item.badgeCount > 0 && (
                      <span
                        className={`font-mono text-[11px] tabular-nums ${
                          isActive ? 'text-amber-300' : 'text-amber-700 font-semibold'
                        }`}
                      >
                        {item.badgeCount}
                      </span>
                    )}
                  </span>
                </button>
              );
            })}
          </nav>

          <div className="pt-3.5 border-t border-slate-200 px-2.5 text-[11px] text-slate-500 space-y-1.5">
            <div className="flex items-center justify-between">
              <span>Audit Chain</span>
              <span
                className={`font-mono font-semibold ${
                  data.auditVerification?.valid ? 'text-emerald-700' : 'text-red-700'
                }`}
              >
                {data.auditVerification?.valid ? 'VERIFIED' : 'ALERT'}
              </span>
            </div>
            <div className="flex items-center justify-between tabular-nums">
              <span>Logged Events</span>
              <span className="font-mono text-slate-900">{data.auditVerification?.checkedCount ?? 0}</span>
            </div>
            <div className="flex items-center justify-between tabular-nums">
              <span>Catalog Products</span>
              <span className="font-mono text-slate-900">{productsList.length}</span>
            </div>
          </div>
        </aside>

        {/* Main Workspace Area */}
        <div className="flex-1 min-w-0 w-full space-y-5">
          {/* Mobile Section Switcher */}
          <nav
            aria-label="Mobile Super Admin navigation"
            className={`lg:hidden flex ${ADMIN_UI.subTabTrack}`}
          >
            {visibleNavItems.map((item) => {
              const Icon = item.icon;
              const isActive = currentTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`inline-flex items-center gap-1.5 ${ADMIN_UI.subTabBtn(isActive)}`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>
                    {item.label}
                    {item.badgeCount && item.badgeCount > 0 ? ` (${item.badgeCount})` : ''}
                  </span>
                </button>
              );
            })}
          </nav>

          {/* Contextual Workspace Header */}
          <div className={`${ADMIN_UI.card} px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3`}>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="font-display text-lg font-semibold text-slate-900 tracking-tight">
                  {activeNav.label}
                </h1>
                {activeNavReadOnly && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-mono text-slate-500">
                    <Lock className="w-3 h-3" />
                    Read-Only
                  </span>
                )}
              </div>
              <p className={ADMIN_UI.sectionDesc}>{activeNav.subtitle}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              {isMasterOperator && (
                <select
                  aria-label="Admin role view mode"
                  value={effectiveViewRole}
                  onChange={(e) => handleViewRoleChange(e.target.value as AdminRole)}
                  className={`${ADMIN_UI.select} py-1.5 font-medium`}
                >
                  {ADMIN_ROLE_VIEW_LIST.map((profile) => (
                    <option key={profile.role} value={profile.role}>
                      View: {profile.label}
                    </option>
                  ))}
                </select>
              )}
              <CurrencySelector
                compact
                value={currency}
                onChange={onCurrencyChange}
                ariaLabel="Super Admin display currency selector"
              />
              <button
                type="button"
                onClick={loadAdmin}
                className={ADMIN_UI.btnSecondary}
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Refresh</span>
              </button>
            </div>
          </div>

          {notice && (
            <div
              className={`px-4 py-3 rounded-xl border text-xs flex items-center justify-between gap-3 ${
                notice.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-red-50 border-red-200 text-red-700'
              }`}
            >
              <span>{notice.text}</span>
              <button type="button" onClick={() => setNotice(null)} className="underline shrink-0 cursor-pointer">
                Dismiss
              </button>
            </div>
          )}

          {currentTab === 'OVERVIEW' && (
            <AdminOverviewSection
              currency={currency}
              viewRole={effectiveViewRole}
              visibleTabs={visibleTabIds}
              confirmedRevenue={confirmedRevenue}
              pendingOrdersCount={pendingOrdersCount}
              pendingRefundsCount={pendingRefundsCount}
              pendingOrgCount={pendingOrgCount}
              pendingRecoveryCount={pendingRecoveryCount}
              openTicketsCount={openTicketsCount}
              crashAlertReleasesCount={crashAlertReleasesCount}
              unackedAlertsCount={unackedAlertsCount}
              activeLicensesCount={activeLicensesCount}
              totalLicensesCount={licensesList.length}
              productsCount={productsList.length}
              releasesCount={releasesList.length}
              auditVerification={data.auditVerification ?? { valid: true, checkedCount: 0 }}
              dailyTrends={data.dailyTrends ?? []}
              customersCount={data.customersCount ?? 0}
              trendDays={trendDays}
              trendMetricMode={trendMetricMode}
              onTrendDaysChange={setTrendDays}
              onTrendMetricModeChange={setTrendMetricMode}
              onNavigateTab={(nextTab, orgSubTab) => {
                if (orgSubTab) setPreferredOrgSubTab(orgSubTab);
                setTab(nextTab);
              }}
            />
          )}

          {currentTab === 'COMMERCE' && (
            <ApprovalsLicensesTab
              orders={ordersList}
              refundRequests={refundRequestsList}
              coupons={couponsList}
              currency={currency}
              hasPermission={hasPermission}
              onSelectInvoice={setInvoiceOrder}
              onOrderDecision={handleOrderDecision}
              onRefundDecision={handleRefundDecision}
              reportMonth={reportMonth}
              availableMonths={availableMonths}
              onReportMonthChange={setReportMonth}
              onExportReconciliationCsv={handleExportReconciliationCsv}
              onOpenReconciliationModal={() => setReconciliationModalOpen(true)}
              reportGrossSubtotal={reportGrossSubtotal}
              reportDiscounts={reportDiscounts}
              reportTaxCollected={reportTaxCollected}
              reportRefundedTotal={reportRefundedTotal}
              reportNetRevenue={reportNetRevenue}
              methodBreakdown={methodBreakdown}
              couponForm={couponForm}
              onCouponFormChange={setCouponForm}
              onCreateCoupon={handleCreateCoupon}
              onToggleCoupon={handleToggleCoupon}
              onDeleteCoupon={handleDeleteCoupon}
              taxForm={taxForm}
              onTaxFormChange={setTaxForm}
              onSaveTaxConfig={handleSaveTaxConfig}
              paymentAccounts={data.paymentAccounts ?? []}
              payledgerStatus={data.payledgerStatus}
              primaryDomain={data.domainConfig?.primaryDomain ?? 'dhroon.digital'}
              paymentAccountForm={paymentAccountForm}
              onPaymentAccountFormChange={setPaymentAccountForm}
              onCreatePaymentAccount={handleCreatePaymentAccount}
              onTogglePaymentAccount={handleTogglePaymentAccount}
              onDeletePaymentAccount={handleDeletePaymentAccount}
              preferredSubTab={effectiveViewRole === 'RELEASE_MANAGER' ? 'PROMOS_TAX' : 'APPROVALS'}
            />
          )}

          {currentTab === 'LICENSES' && (
            <LicensesSection
              licenses={licensesList}
              deviceTrials={data.deviceTrials ?? []}
              products={productsList}
              primaryDomain={data.domainConfig?.primaryDomain ?? 'dhroon.digital'}
              hasPermission={hasPermission}
              expandedLicenseId={expandedLicenseId}
              onToggleExpandedLicense={setExpandedLicenseId}
              onLicenseState={handleLicenseState}
              onResetReplacements={handleResetReplacements}
              onChangeTolerance={handleChangeTolerance}
              onDeactivateDevice={handleDeactivateDevice}
              onAppTrialControl={handleAppTrialControl}
              onGenerateBulkLicenses={handleGenerateBulkLicenses}
            />
          )}

        {currentTab === 'CATALOG_RELEASES' && (
          <CatalogReleasesTab
            products={productsList}
            releases={releasesList}
            knowledgeBase={data.knowledgeBase ?? []}
            hasPermission={hasPermission}
            showNewProductForm={showNewProductForm}
            onToggleNewProductForm={() => setShowNewProductForm((v) => !v)}
            newProductForm={newProductForm}
            onNewProductFormChange={setNewProductForm}
            newProductFile={newProductFile}
            onNewProductFileChange={setNewProductFile}
            onCreateProduct={handleCreateProduct}
            trialEdits={trialEdits}
            onTrialEditsChange={setTrialEdits}
            onSaveTrial={handleSaveTrial}
            newPkgProductId={newPkgProductId}
            onToggleNewPkgProduct={(productId) =>
              setNewPkgProductId((cur) => (cur === productId ? null : productId))
            }
            newPkgForm={newPkgForm}
            onNewPkgFormChange={setNewPkgForm}
            onAddPackage={handleAddPackage}
            pkgEdits={pkgEdits}
            onPkgEditsChange={setPkgEdits}
            onSavePackage={handleSavePackage}
            installerUploadVersions={installerUploadVersions}
            onInstallerVersionChange={(productId, version) =>
              setInstallerUploadVersions((p) => ({ ...p, [productId]: version }))
            }
            uploadingProductId={uploadingProductId}
            uploadProgress={uploadProgress}
            installerUploadStatus={installerUploadStatus}
            onUploadInstaller={handleUploadInstaller}
            onRemoveInstaller={handleRemoveInstaller}
            onDeleteProduct={handleDeleteProduct}
            onDeletePackage={handleDeletePackage}
            youtubeUrlEdits={youtubeUrlEdits}
            onYoutubeUrlEditChange={(productId, url) =>
              setYoutubeUrlEdits((p) => ({ ...p, [productId]: url }))
            }
            mediaBusyProductId={mediaBusyProductId}
            onSaveYoutubeUrl={handleSaveYoutubeUrl}
            onUploadProductMedia={handleUploadProductMedia}
            onSetCoverImage={handleSetCoverImage}
            onDeleteProductMedia={handleDeleteProductMedia}
            newRelease={newRelease}
            onNewReleaseChange={setNewRelease}
            onPublishRelease={handlePublishRelease}
            onUpdateRelease={handleUpdateRelease}
            onSimulateCrashSpike={handleSimulateCrashSpike}
            onRollbackRelease={handleRollbackRelease}
            onDeleteRelease={handleDeleteRelease}
            kbForm={kbForm}
            onKbFormChange={setKbForm}
            onCreateKbArticle={handleCreateKbArticle}
            onToggleKbArticle={handleToggleKbArticle}
            onDeleteKbArticle={handleDeleteKbArticle}
          />
        )}

        {currentTab === 'ORGANIZATIONS' && (
          <OrgsSupportTab
            authToken={authToken}
            organizations={organizationsList}
            recoveryRequests={recoveryRequestsList}
            supportTickets={supportTicketsList}
            ticketReplies={ticketReplies}
            hasPermission={hasPermission}
            preferredSubTab={preferredOrgSubTab}
            onOrgVerification={handleOrgVerification}
            onSuccessionDecision={handleSuccessionDecision}
            onClosureDecision={handleClosureDecision}
            onRecoveryDecision={handleRecoveryDecision}
            onTicketReplyChange={(ticketId, value) =>
              setTicketReplies((p) => ({ ...p, [ticketId]: value }))
            }
            onUpdateTicket={handleUpdateTicket}
          />
        )}

        {currentTab === 'CUSTOMERS' && (
          <CustomersTab
            customers={data.customers ?? []}
            hasPermission={hasPermission}
            onUpdateCustomerStatus={handleUpdateCustomerStatus}
            onRevokeCustomerSessions={handleRevokeCustomerSessions}
          />
        )}

        {currentTab === 'ADMIN_TEAM' && (
          <AdminTeamTab
            staffAdmins={staffAdminsList}
            currentUser={currentUser}
            hasPermission={hasPermission}
            newStaffForm={newStaffForm}
            onNewStaffFormChange={setNewStaffForm}
            onCreateStaffAdmin={handleCreateStaffAdmin}
            onUpdateStaffAdmin={handleUpdateStaffAdmin}
            onRemoveStaffAdmin={handleRemoveStaffAdmin}
          />
        )}

        {currentTab === 'AUDIT_MAINTENANCE' && (
          <AuditMaintenanceTab
            authToken={authToken}
            hasPermission={hasPermission}
            simplifiedAuditOnly={effectiveViewRole === 'FINANCE_AUDITOR'}
            bannerForm={bannerForm}
            onBannerFormChange={setBannerForm}
            onSaveBannerAndNotice={handleSaveBannerAndNotice}
            maintenance={
              data.maintenance ?? {
                website: false,
                customerDashboard: false,
                licenseApi: false,
                updateServer: false,
                noticeMessage: '',
              }
            }
            onToggleMaintenance={handleToggleMaintenance}
            backupConfig={data.backupConfig}
            backupBusy={backupBusy}
            onUpdateBackupConfig={handleUpdateBackupConfig}
            onExportBackup={handleExportBackup}
            securityAlerts={data.securityAlerts ?? []}
            unackedAlertsCount={unackedAlertsCount}
            onAcknowledgeAlert={handleAcknowledgeAlert}
            smsDeliveryLogs={data.smsDeliveryLogs ?? []}
            smsGatewayConfigured={Boolean(data.smsGatewayConfigured)}
            onSendTestSms={handleSendTestSms}
            domainForm={domainForm}
            onDomainFormChange={setDomainForm}
            onSaveDomains={handleSaveDomains}
            auditLogs={auditLogsList}
            auditVerification={data.auditVerification ?? { valid: true, checkedCount: 0 }}
            onVerifyAuditChain={handleVerifyAuditChain}
            auditSearch={auditSearch}
            onAuditSearchChange={setAuditSearch}
            auditActorFilter={auditActorFilter}
            onAuditActorFilterChange={setAuditActorFilter}
            auditDateFrom={auditDateFrom}
            onAuditDateFromChange={setAuditDateFrom}
            auditDateTo={auditDateTo}
            onAuditDateToChange={setAuditDateTo}
          />
        )}
        </div>
      </div>

      <InvoiceModal
        order={invoiceOrder}
        currency={currency}
        taxRegistrationNumber={data.taxConfig?.registrationNumber}
        billedToLabel="Account / Org Reference"
        billedToPrimary={invoiceOrder ? (invoiceOrder.organizationId ?? invoiceOrder.accountId) : ''}
        totalLabel="Total"
        showTopCloseButton
        onClose={() => setInvoiceOrder(null)}
      />

      <ReconciliationModal
        open={reconciliationModalOpen}
        reportMonth={reportMonth}
        currency={currency}
        reportGrossSubtotal={reportGrossSubtotal}
        reportDiscounts={reportDiscounts}
        reportTaxCollected={reportTaxCollected}
        reportRefundedTotal={reportRefundedTotal}
        reportNetRevenue={reportNetRevenue}
        filteredReportOrders={filteredReportOrders}
        onClose={() => setReconciliationModalOpen(false)}
      />
    </div>
  );
};
