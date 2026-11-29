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
  Users,
} from 'lucide-react';
import { apiRequest } from '../../api/client';
import { CurrencySelector } from '../common/CurrencySelector';
import { InvoiceModal } from '../common/InvoiceModal';
import { AdminOverviewSection } from './AdminOverviewSection';
import { ApprovalsLicensesTab } from './ApprovalsLicensesTab';
import { CatalogReleasesTab } from './CatalogReleasesTab';
import { LicensesSection } from './LicensesSection';
import { OrgsSupportTab } from './OrgsSupportTab';
import { AdminTeamTab } from './AdminTeamTab';
import { AuditMaintenanceTab } from './AuditMaintenanceTab';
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
  MaintenanceConfig,
  Order,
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
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    setSelectedViewRole(assignedRole);
    setTab(ADMIN_ROLE_VIEWS[assignedRole].defaultTab);
  }, [currentUser.id, assignedRole]);

  // New Release form
  const [newRelease, setNewRelease] = useState({
    productId: 'prod_ledger',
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
  const [reportMonth, setReportMonth] = useState<string>('ALL');
  const [invoiceOrder, setInvoiceOrder] = useState<Order | null>(null);
  const [reconciliationModalOpen, setReconciliationModalOpen] = useState(false);
  const [expandedLicenseId, setExpandedLicenseId] = useState<string | null>(null);

  // Banner Editor, Knowledge Base, Audit Search Filters & Backup state
  const [bannerForm, setBannerForm] = useState<{
    enabled: boolean;
    tone: 'INFO' | 'WARNING' | 'CRITICAL';
    message: string;
    maintenanceNotice: string;
  }>({
    enabled: false,
    tone: 'INFO',
    message: '',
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

  const hasPermission = (perm: AdminPermission): boolean => {
    if (isMasterOperator) return true;
    if (Array.isArray(currentUser.adminPermissions)) {
      return currentUser.adminPermissions.includes(perm);
    }
    return false;
  };

  const loadAdmin = useCallback(async () => {
    try {
      const res = await apiRequest<AdminOverviewResponse>('/api/v1/admin/overview', {
        token: authToken,
      });
      setData(res);
      setDomainForm(res.domainConfig);
      if (res.taxConfig) setTaxForm(res.taxConfig);
      setBannerForm({
        enabled: res.publicBanner?.enabled ?? false,
        tone: res.publicBanner?.tone ?? 'INFO',
        message: res.publicBanner?.message ?? '',
        maintenanceNotice: res.maintenance.noticeMessage ?? '',
      });

      const initialPkgEdits: Record<string, { priceUsd: number; deviceLimit: number; offlineGraceDays: number }> = {};
      const initialTrialEdits: Record<string, { trialEnabled: boolean; trialDays: number }> = {};
      for (const p of res.products) {
        initialTrialEdits[p.id] = {
          trialEnabled: p.trialEnabled,
          trialDays: p.trialDays,
        };
        for (const pk of p.packages) {
          initialPkgEdits[pk.id] = {
            priceUsd: pk.priceUsd,
            deviceLimit: pk.deviceLimit,
            offlineGraceDays: pk.offlineGraceDays,
          };
        }
      }
      setPkgEdits(initialPkgEdits);
      setTrialEdits(initialTrialEdits);
      if (res.products.length > 0) {
        setNewRelease((prev) =>
          res.products.some((p) => p.id === prev.productId)
            ? prev
            : { ...prev, productId: res.products[0].id },
        );
      }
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
        text: decision === 'APPROVE' ? 'Payment verified and license issued.' : 'Bank transfer rejected.',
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

  const handleUploadInstaller = async (product: SoftwareProduct, file: File) => {
    const targetVersion = (installerUploadVersions[product.id] ?? product.latestVersion).trim() || product.latestVersion;
    const CHUNK_SIZE = 4 * 1024 * 1024;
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
      if (file.size > 250 * 1024 * 1024) {
        throw new Error('File exceeds the 250 MB maximum upload limit.');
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
      onRefreshBootstrap();
      await loadAdmin();
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Installer upload failed.';
      setNotice({ type: 'error', text: errMsg });
      setInstallerUploadStatus((p) => ({ ...p, [product.id]: { type: 'error', text: errMsg } }));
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
      setNotice({ type: 'success', text: 'Uploaded installer file removed.' });
      setInstallerUploadStatus((p) => {
        const next = { ...p };
        delete next[productId];
        return next;
      });
      onRefreshBootstrap();
      await loadAdmin();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Could not remove installer.' });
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
        trialEnabled: true,
        trialDays: 14,
        pkgName: 'Standard Annual',
        billingCycle: 'ANNUAL',
        priceUsd: 99,
        deviceLimit: 2,
        offlineGraceDays: 14,
      });
      if (fileToUpload) {
        await handleUploadInstaller(created.product, fileToUpload);
      } else {
        setNotice({ type: 'success', text: 'New software product added to the public storefront.' });
        onRefreshBootstrap();
        await loadAdmin();
      }
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Could not create software product.' });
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
      const res = await apiRequest<{ restoredVersion: string }>(`/api/v1/admin/releases/${releaseId}/rollback`, {
        method: 'POST',
        token: authToken,
      });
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
      link.download = `vektor-backup-${res.exportedAt.slice(0, 10)}.json`;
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
    patch: { status?: 'ACTIVE' | 'SUSPENDED'; adminRole?: AdminRole },
  ) => {
    try {
      await apiRequest(`/api/v1/admin/staff/${staffId}`, {
        method: 'PATCH',
        token: authToken,
        body: patch,
      });
      setNotice({ type: 'success', text: 'Staff admin role or status updated.' });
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

  const pendingOrdersCount = data.orders.filter((o) => o.status === 'PENDING_VERIFICATION').length;
  const pendingRefundsCount = data.refundRequests.filter((r) => r.status === 'PENDING').length;
  const pendingOrgCount = data.organizations.filter((o) => o.verificationStatus === 'PENDING_REVIEW').length;
  const openTicketsCount = data.supportTickets.filter((t) => t.status !== 'RESOLVED').length;
  const unackedAlertsCount = (data.securityAlerts ?? []).filter((a) => !a.acknowledged).length;
  const crashAlertReleasesCount = data.releases.filter(
    (r) => r.stage !== 'ROLLED_BACK' && (r.errorRatePercent >= 1.5 || r.crashCount >= 10),
  ).length;
  const confirmedRevenue = data.orders
    .filter((o) => o.status === 'CONFIRMED')
    .reduce((sum, o) => sum + o.totalUsd, 0);

  // Monthly Revenue & Payment Reconciliation Metrics
  const availableMonths = Array.from(
    new Set(data.orders.map((o) => o.createdAt.slice(0, 7))),
  ).sort((a, b) => b.localeCompare(a));

  const filteredReportOrders =
    reportMonth === 'ALL'
      ? data.orders
      : data.orders.filter((o) => o.createdAt.startsWith(reportMonth));

  const confirmedReportOrders = filteredReportOrders.filter((o) => o.status === 'CONFIRMED');
  const reportGrossSubtotal = confirmedReportOrders.reduce(
    (sum, o) => sum + (o.subtotalUsd ?? o.items.reduce((s, it) => s + it.commercialSnapshot.priceUsd, 0)),
    0,
  );
  const reportDiscounts = confirmedReportOrders.reduce((sum, o) => sum + (o.discountUsd ?? 0), 0);
  const reportTaxCollected = confirmedReportOrders.reduce((sum, o) => sum + (o.taxUsd ?? 0), 0);
  const reportConfirmedTotal = confirmedReportOrders.reduce((sum, o) => sum + o.totalUsd, 0);
  const reportRefundedTotal = filteredReportOrders
    .filter((o) => o.status === 'REFUNDED')
    .reduce((sum, o) => sum + o.totalUsd, 0);
  const reportNetRevenue = Math.max(0, reportConfirmedTotal - reportRefundedTotal);

  const methodBreakdown = (['GATEWAY', 'DIRECT_MERCHANT', 'MANUAL_BANK'] as const).map((method) => {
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
    link.download = `vektor-reconciliation-${reportMonth}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const activeLicensesCount = data.licenses.filter((l) => l.status === 'ACTIVE').length;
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
      badgeCount: pendingOrgCount + openTicketsCount,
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
              <span>{data.staffAdmins.length} staff</span>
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
                  data.auditVerification.valid ? 'text-emerald-700' : 'text-red-700'
                }`}
              >
                {data.auditVerification.valid ? 'VERIFIED' : 'ALERT'}
              </span>
            </div>
            <div className="flex items-center justify-between tabular-nums">
              <span>Logged Events</span>
              <span className="font-mono text-slate-900">{data.auditVerification.checkedCount}</span>
            </div>
            <div className="flex items-center justify-between tabular-nums">
              <span>Catalog Products</span>
              <span className="font-mono text-slate-900">{data.products.length}</span>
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
              openTicketsCount={openTicketsCount}
              crashAlertReleasesCount={crashAlertReleasesCount}
              unackedAlertsCount={unackedAlertsCount}
              activeLicensesCount={activeLicensesCount}
              totalLicensesCount={data.licenses.length}
              productsCount={data.products.length}
              releasesCount={data.releases.length}
              auditVerification={data.auditVerification}
              dailyTrends={data.dailyTrends ?? []}
              customersCount={data.customersCount}
              trendDays={trendDays}
              trendMetricMode={trendMetricMode}
              onTrendDaysChange={setTrendDays}
              onTrendMetricModeChange={setTrendMetricMode}
              onNavigateTab={setTab}
            />
          )}

          {currentTab === 'COMMERCE' && (
            <ApprovalsLicensesTab
              orders={data.orders}
              refundRequests={data.refundRequests}
              coupons={data.coupons}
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
              preferredSubTab={effectiveViewRole === 'RELEASE_MANAGER' ? 'PROMOS_TAX' : 'APPROVALS'}
            />
          )}

          {currentTab === 'LICENSES' && (
            <LicensesSection
              licenses={data.licenses}
              deviceTrials={data.deviceTrials ?? []}
              hasPermission={hasPermission}
              expandedLicenseId={expandedLicenseId}
              onToggleExpandedLicense={setExpandedLicenseId}
              onLicenseState={handleLicenseState}
              onResetReplacements={handleResetReplacements}
              onChangeTolerance={handleChangeTolerance}
              onDeactivateDevice={handleDeactivateDevice}
              onAppTrialControl={handleAppTrialControl}
            />
          )}

        {currentTab === 'CATALOG_RELEASES' && (
          <CatalogReleasesTab
            products={data.products}
            releases={data.releases}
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
            newRelease={newRelease}
            onNewReleaseChange={setNewRelease}
            onPublishRelease={handlePublishRelease}
            onUpdateRelease={handleUpdateRelease}
            onSimulateCrashSpike={handleSimulateCrashSpike}
            onRollbackRelease={handleRollbackRelease}
            kbForm={kbForm}
            onKbFormChange={setKbForm}
            onCreateKbArticle={handleCreateKbArticle}
            onToggleKbArticle={handleToggleKbArticle}
            onDeleteKbArticle={handleDeleteKbArticle}
          />
        )}

        {currentTab === 'ORGANIZATIONS' && (
          <OrgsSupportTab
            organizations={data.organizations}
            recoveryRequests={data.recoveryRequests}
            supportTickets={data.supportTickets}
            ticketReplies={ticketReplies}
            hasPermission={hasPermission}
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

        {currentTab === 'ADMIN_TEAM' && (
          <AdminTeamTab
            staffAdmins={data.staffAdmins}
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
            hasPermission={hasPermission}
            simplifiedAuditOnly={effectiveViewRole === 'FINANCE_AUDITOR'}
            bannerForm={bannerForm}
            onBannerFormChange={setBannerForm}
            onSaveBannerAndNotice={handleSaveBannerAndNotice}
            maintenance={data.maintenance}
            onToggleMaintenance={handleToggleMaintenance}
            backupConfig={data.backupConfig}
            backupBusy={backupBusy}
            onUpdateBackupConfig={handleUpdateBackupConfig}
            onExportBackup={handleExportBackup}
            securityAlerts={data.securityAlerts ?? []}
            unackedAlertsCount={unackedAlertsCount}
            onAcknowledgeAlert={handleAcknowledgeAlert}
            domainForm={domainForm}
            onDomainFormChange={setDomainForm}
            onSaveDomains={handleSaveDomains}
            auditLogs={data.auditLogs}
            auditVerification={data.auditVerification}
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
