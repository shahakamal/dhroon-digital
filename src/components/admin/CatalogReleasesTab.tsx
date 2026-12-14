import React, { useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Check,
  Copy,
  Download,
  ImagePlus,
  Lock,
  Play,
  Plus,
  RotateCcw,
  Star,
  Trash2,
  Upload,
} from 'lucide-react';
import { ADMIN_UI } from './constants';
import { getYoutubeThumbnailUrl, parseYoutubeVideoId } from '../../utils/youtube';
import type {
  AdminPermission,
  KnowledgeArticle,
  ReleaseStage,
  SoftwareProduct,
  SoftwareRelease,
  UpdateInstallPolicy,
} from '../../types';

interface CatalogReleasesTabProps {
  products: SoftwareProduct[];
  releases: SoftwareRelease[];
  knowledgeBase: KnowledgeArticle[];
  hasPermission: (perm: AdminPermission) => boolean;
  showNewProductForm: boolean;
  onToggleNewProductForm: () => void;
  newProductForm: {
    name: string;
    category: string;
    tagline: string;
    latestVersion: string;
    youtubeUrl: string;
    trialEnabled: boolean;
    trialDays: number;
    pkgName: string;
    billingCycle: 'MONTHLY' | 'ANNUAL' | 'ONCE';
    priceUsd: number;
    deviceLimit: number;
    offlineGraceDays: number;
  };
  onNewProductFormChange: React.Dispatch<
    React.SetStateAction<{
      name: string;
      category: string;
      tagline: string;
      latestVersion: string;
      youtubeUrl: string;
      trialEnabled: boolean;
      trialDays: number;
      pkgName: string;
      billingCycle: 'MONTHLY' | 'ANNUAL' | 'ONCE';
      priceUsd: number;
      deviceLimit: number;
      offlineGraceDays: number;
    }>
  >;
  newProductFile: File | null;
  onNewProductFileChange: (file: File | null) => void;
  onCreateProduct: (e: React.FormEvent) => void;
  trialEdits: Record<string, { trialEnabled: boolean; trialDays: number }>;
  onTrialEditsChange: React.Dispatch<
    React.SetStateAction<Record<string, { trialEnabled: boolean; trialDays: number }>>
  >;
  onSaveTrial: (productId: string) => void;
  newPkgProductId: string | null;
  onToggleNewPkgProduct: (productId: string) => void;
  newPkgForm: {
    name: string;
    billingCycle: 'MONTHLY' | 'ANNUAL' | 'ONCE';
    priceUsd: number;
    deviceLimit: number;
    offlineGraceDays: number;
  };
  onNewPkgFormChange: React.Dispatch<
    React.SetStateAction<{
      name: string;
      billingCycle: 'MONTHLY' | 'ANNUAL' | 'ONCE';
      priceUsd: number;
      deviceLimit: number;
      offlineGraceDays: number;
    }>
  >;
  onAddPackage: (e: React.FormEvent, productId: string) => void;
  pkgEdits: Record<string, { priceUsd: number; deviceLimit: number; offlineGraceDays: number }>;
  onPkgEditsChange: React.Dispatch<
    React.SetStateAction<Record<string, { priceUsd: number; deviceLimit: number; offlineGraceDays: number }>>
  >;
  onSavePackage: (packageId: string) => void;
  installerUploadVersions: Record<string, string>;
  onInstallerVersionChange: (productId: string, version: string) => void;
  uploadingProductId: string | null;
  uploadProgress: number;
  installerUploadStatus: Record<string, { type: 'success' | 'error'; text: string }>;
  onUploadInstaller: (product: SoftwareProduct, file: File) => void;
  onRemoveInstaller: (productId: string) => void;
  onDeleteProduct: (productId: string) => void;
  onDeletePackage: (packageId: string) => void;
  youtubeUrlEdits: Record<string, string>;
  onYoutubeUrlEditChange: (productId: string, url: string) => void;
  mediaBusyProductId: string | null;
  onSaveYoutubeUrl: (productId: string, urlOverride?: string) => void;
  onUploadProductMedia: (productId: string, files: FileList, role: 'cover' | 'gallery') => void;
  onSetCoverImage: (productId: string, imageUrl: string) => void;
  onDeleteProductMedia: (productId: string, imageUrl: string) => void;
  newRelease: {
    productId: string;
    version: string;
    stage: ReleaseStage;
    installPolicy: UpdateInstallPolicy;
    releaseNotes: string;
  };
  onNewReleaseChange: React.Dispatch<
    React.SetStateAction<{
      productId: string;
      version: string;
      stage: ReleaseStage;
      installPolicy: UpdateInstallPolicy;
      releaseNotes: string;
    }>
  >;
  onPublishRelease: (e: React.FormEvent) => void;
  onUpdateRelease: (
    releaseId: string,
    patch: { stage?: ReleaseStage; installPolicy?: UpdateInstallPolicy; rolloutPercent?: number },
  ) => void;
  onSimulateCrashSpike: (releaseId: string) => void;
  onRollbackRelease: (releaseId: string) => void;
  onDeleteRelease: (releaseId: string) => void;
  kbForm: {
    title: string;
    category: KnowledgeArticle['category'];
    productName: string;
    summary: string;
    stepsText: string;
  };
  onKbFormChange: React.Dispatch<
    React.SetStateAction<{
      title: string;
      category: KnowledgeArticle['category'];
      productName: string;
      summary: string;
      stepsText: string;
    }>
  >;
  onCreateKbArticle: (e: React.FormEvent) => void;
  onToggleKbArticle: (articleId: string, published: boolean) => void;
  onDeleteKbArticle: (articleId: string) => void;
}

export const CatalogReleasesTab: React.FC<CatalogReleasesTabProps> = ({
  products,
  releases,
  knowledgeBase,
  hasPermission,
  showNewProductForm,
  onToggleNewProductForm,
  newProductForm,
  onNewProductFormChange,
  newProductFile,
  onNewProductFileChange,
  onCreateProduct,
  trialEdits,
  onTrialEditsChange,
  onSaveTrial,
  newPkgProductId,
  onToggleNewPkgProduct,
  newPkgForm,
  onNewPkgFormChange,
  onAddPackage,
  pkgEdits,
  onPkgEditsChange,
  onSavePackage,
  installerUploadVersions,
  onInstallerVersionChange,
  uploadingProductId,
  uploadProgress,
  installerUploadStatus,
  onUploadInstaller,
  onRemoveInstaller,
  onDeleteProduct,
  onDeletePackage,
  youtubeUrlEdits,
  onYoutubeUrlEditChange,
  mediaBusyProductId,
  onSaveYoutubeUrl,
  onUploadProductMedia,
  onSetCoverImage,
  onDeleteProductMedia,
  newRelease,
  onNewReleaseChange,
  onPublishRelease,
  onUpdateRelease,
  onSimulateCrashSpike,
  onRollbackRelease,
  onDeleteRelease,
  kbForm,
  onKbFormChange,
  onCreateKbArticle,
  onToggleKbArticle,
  onDeleteKbArticle,
}) => {
  const [subTab, setSubTab] = useState<'PRODUCTS' | 'RELEASES' | 'KNOWLEDGE'>('PRODUCTS');
  const [confirmDelete, setConfirmDelete] = useState<{
    type: 'product' | 'installer' | 'package' | 'release' | 'kb';
    id: string;
  } | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const canManageCatalog = hasPermission('catalog:manage');
  const canPublishReleases = hasPermission('releases:publish');
  const canManageKb = hasPermission('support:manage') || canManageCatalog;

  const copyToken = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(value);
      setTimeout(() => setCopiedKey((prev) => (prev === value ? null : prev)), 1500);
    } catch {
      // Clipboard may be unavailable in restricted contexts
    }
  };

  const formatMbSize = (mb: number) =>
    mb >= 1024 ? `${(mb / 1024).toFixed(2)} GB` : `${mb} MB`;

  const formatFileBytes = (bytes: number) => {
    const mb = bytes / (1024 * 1024);
    return mb >= 1024 ? `${(mb / 1024).toFixed(2)} GB` : `${mb.toFixed(2)} MB`;
  };

  const crashAlertCount = releases.filter(
    (r) => r.stage !== 'ROLLED_BACK' && (r.errorRatePercent >= 1.5 || r.crashCount >= 10),
  ).length;

  return (
    <div className="space-y-5">
      <div className={ADMIN_UI.subTabTrack}>
        <button
          type="button"
          onClick={() => setSubTab('PRODUCTS')}
          className={ADMIN_UI.subTabBtn(subTab === 'PRODUCTS')}
        >
          Products & Installers ({products.length})
        </button>
        <button
          type="button"
          onClick={() => setSubTab('RELEASES')}
          className={ADMIN_UI.subTabBtn(subTab === 'RELEASES')}
        >
          Release Pipeline{crashAlertCount > 0 ? ` (${crashAlertCount} alert)` : ` (${releases.length})`}
        </button>
        <button
          type="button"
          onClick={() => setSubTab('KNOWLEDGE')}
          className={ADMIN_UI.subTabBtn(subTab === 'KNOWLEDGE')}
        >
          Help & FAQ ({knowledgeBase.length})
        </button>
      </div>

      {subTab === 'PRODUCTS' && (
        <div className="space-y-5">
          {!canManageCatalog && !canPublishReleases && (
            <div className={ADMIN_UI.readOnlyBanner}>
              <Lock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <span>Read-only access: your role cannot modify products, pricing packages, or installer binaries.</span>
            </div>
          )}

          {/* Header Bar + New Product Drawer */}
          <div className={`${ADMIN_UI.card} overflow-hidden`}>
            <div className={ADMIN_UI.cardHeader}>
              <div>
                <h2 className={ADMIN_UI.sectionTitle}>Software Products, Plans & Free Trials</h2>
                <p className={ADMIN_UI.sectionDesc}>
                  Create desktop products, configure free trials, update pricing plans, and upload signed binaries.
                </p>
              </div>
              {canManageCatalog && (
                <button
                  type="button"
                  onClick={onToggleNewProductForm}
                  className={showNewProductForm ? ADMIN_UI.btnSecondary : ADMIN_UI.btnPrimary}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{showNewProductForm ? 'Cancel' : 'New Software Product'}</span>
                </button>
              )}
            </div>

            {showNewProductForm && canManageCatalog && (
              <form onSubmit={onCreateProduct} className="p-6 bg-slate-50/70 border-t border-slate-200 space-y-4 text-xs">
                <div className="font-display font-semibold text-slate-900">Publish New Desktop Software</div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    type="text"
                    required
                    placeholder="Product Name (e.g. Dhroon Payroll)"
                    value={newProductForm.name}
                    onChange={(e) => onNewProductFormChange((p) => ({ ...p, name: e.target.value }))}
                    className={ADMIN_UI.input}
                  />
                  <input
                    type="text"
                    required
                    placeholder="Category (e.g. HR & Payroll)"
                    value={newProductForm.category}
                    onChange={(e) => onNewProductFormChange((p) => ({ ...p, category: e.target.value }))}
                    className={ADMIN_UI.input}
                  />
                  <input
                    type="text"
                    required
                    placeholder="Version (e.g. 1.0.0)"
                    value={newProductForm.latestVersion}
                    onChange={(e) => onNewProductFormChange((p) => ({ ...p, latestVersion: e.target.value }))}
                    className={`${ADMIN_UI.input} font-mono`}
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    required
                    placeholder="Short product description / tagline"
                    value={newProductForm.tagline}
                    onChange={(e) => onNewProductFormChange((p) => ({ ...p, tagline: e.target.value }))}
                    className={ADMIN_UI.input}
                  />
                  <input
                    type="url"
                    placeholder="YouTube Demo Video Link (Optional)"
                    value={newProductForm.youtubeUrl}
                    onChange={(e) => onNewProductFormChange((p) => ({ ...p, youtubeUrl: e.target.value }))}
                    className={ADMIN_UI.input}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-5 gap-3 items-center pt-3 border-t border-slate-200">
                  <input
                    type="text"
                    required
                    placeholder="Initial Plan Name"
                    value={newProductForm.pkgName}
                    onChange={(e) => onNewProductFormChange((p) => ({ ...p, pkgName: e.target.value }))}
                    className={ADMIN_UI.input}
                  />
                  <select
                    value={newProductForm.billingCycle}
                    onChange={(e) =>
                      onNewProductFormChange((p) => ({
                        ...p,
                        billingCycle: e.target.value as 'MONTHLY' | 'ANNUAL' | 'ONCE',
                      }))
                    }
                    className={`${ADMIN_UI.select} w-full`}
                  >
                    <option value="MONTHLY">Monthly Subscription</option>
                    <option value="ANNUAL">Annual Subscription</option>
                    <option value="ONCE">One-Time Lifetime</option>
                  </select>
                  <input
                    type="number"
                    min={1}
                    required
                    placeholder="Price (USDT)"
                    value={newProductForm.priceUsd}
                    onChange={(e) => onNewProductFormChange((p) => ({ ...p, priceUsd: Number(e.target.value) }))}
                    className={`${ADMIN_UI.input} font-mono`}
                  />
                  <input
                    type="number"
                    min={1}
                    required
                    placeholder="Device Limit"
                    value={newProductForm.deviceLimit}
                    onChange={(e) => onNewProductFormChange((p) => ({ ...p, deviceLimit: Number(e.target.value) }))}
                    className={`${ADMIN_UI.input} font-mono`}
                  />
                  <input
                    type="number"
                    min={0}
                    required
                    placeholder="Offline Days"
                    value={newProductForm.offlineGraceDays}
                    onChange={(e) => onNewProductFormChange((p) => ({ ...p, offlineGraceDays: Number(e.target.value) }))}
                    className={`${ADMIN_UI.input} font-mono`}
                  />
                </div>

                <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
                  <label
                    htmlFor="new-product-installer-file"
                    className={ADMIN_UI.btnSecondary}
                  >
                    <Upload className="w-3.5 h-3.5 text-slate-700" />
                    <span>
                      {newProductFile
                        ? `Selected: ${newProductFile.name} (${formatFileBytes(newProductFile.size)})`
                        : 'Attach Installer File up to 10 GB (Optional: .exe / .msi / .zip / .rar)'}
                    </span>
                    <input
                      id="new-product-installer-file"
                      type="file"
                      accept=".exe,.msi,.msix,.msixbundle,.appx,.zip,.rar,.7z,.tar,.tar.gz,.tgz,.dmg,.pkg,.deb,.rpm,.AppImage,.apk,.aab,.bin,.iso"
                      onChange={(e) => onNewProductFileChange(e.target.files?.[0] ?? null)}
                      className="sr-only"
                    />
                  </label>
                  {newProductFile && (
                    <button
                      type="button"
                      onClick={() => onNewProductFileChange(null)}
                      className="text-red-700 hover:underline cursor-pointer"
                    >
                      Clear File
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="flex items-center gap-3">
                    <label className="flex items-center gap-2 cursor-pointer text-slate-700">
                      <input
                        type="checkbox"
                        checked={newProductForm.trialEnabled}
                        onChange={(e) => onNewProductFormChange((p) => ({ ...p, trialEnabled: e.target.checked }))}
                      />
                      <span>Enable Free Trial</span>
                    </label>
                    {newProductForm.trialEnabled && (
                      <label className="flex items-center gap-1.5 text-slate-600">
                        <span>Days:</span>
                        <input
                          type="number"
                          min={1}
                          max={90}
                          value={newProductForm.trialDays}
                          onChange={(e) => onNewProductFormChange((p) => ({ ...p, trialDays: Number(e.target.value) }))}
                          className="w-16 px-2.5 py-1.5 font-mono text-slate-900 bg-white border border-slate-300 rounded-lg"
                        />
                      </label>
                    )}
                  </div>
                  <button
                    type="submit"
                    className={ADMIN_UI.btnPrimary}
                  >
                    Create Product & Publish
                  </button>
                </div>
              </form>
            )}
          </div>

          {/* Flat Single-Elevation Product Cards */}
          {products.map((prod) => {
            const tEdit = trialEdits[prod.id] ?? {
              trialEnabled: prod.trialEnabled,
              trialDays: prod.trialDays,
            };
            return (
              <div key={prod.id} className={`${ADMIN_UI.card} overflow-hidden text-xs`}>
                <div className={ADMIN_UI.cardHeader}>
                  <div>
                    <div className="font-display text-sm font-semibold text-slate-900">{prod.name}</div>
                    <div className="text-slate-500 mt-0.5 tabular-nums">
                      {prod.category} · <span className="font-mono">v{prod.latestVersion}</span> · {prod.packages.length} plan{prod.packages.length === 1 ? '' : 's'}
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px]">
                      <button
                        type="button"
                        onClick={() => copyToken(prod.id)}
                        title="Copy Product ID"
                        className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 font-mono cursor-pointer transition-colors"
                      >
                        <span className="font-sans text-slate-500">ID:</span>
                        <span className="font-semibold text-slate-900">{prod.id}</span>
                        {copiedKey === prod.id ? (
                          <Check className="w-3 h-3 text-emerald-600" />
                        ) : (
                          <Copy className="w-3 h-3 text-slate-400" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => copyToken(prod.slug)}
                        title="Copy Product Slug"
                        className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 font-mono cursor-pointer transition-colors"
                      >
                        <span className="font-sans text-slate-500">Slug:</span>
                        <span className="font-semibold text-slate-900">{prod.slug}</span>
                        {copiedKey === prod.slug ? (
                          <Check className="w-3 h-3 text-emerald-600" />
                        ) : (
                          <Copy className="w-3 h-3 text-slate-400" />
                        )}
                      </button>
                    </div>
                  </div>
                  {canManageCatalog && (
                    <div className="flex flex-wrap items-center gap-2.5">
                      <label className="flex items-center gap-1.5 cursor-pointer text-slate-700">
                        <input
                          type="checkbox"
                          checked={tEdit.trialEnabled}
                          onChange={(e) =>
                            onTrialEditsChange((p) => ({
                              ...p,
                              [prod.id]: { ...tEdit, trialEnabled: e.target.checked },
                            }))
                          }
                        />
                        <span>Trial</span>
                      </label>
                      {tEdit.trialEnabled && (
                        <input
                          type="number"
                          min={1}
                          max={90}
                          aria-label={`Trial days for ${prod.name}`}
                          value={tEdit.trialDays}
                          onChange={(e) =>
                            onTrialEditsChange((p) => ({
                              ...p,
                              [prod.id]: { ...tEdit, trialDays: Number(e.target.value) },
                            }))
                          }
                          className="w-16 px-2.5 py-1.5 font-mono border border-slate-300 rounded-lg bg-white"
                        />
                      )}
                      <button
                        type="button"
                        onClick={() => onSaveTrial(prod.id)}
                        className={ADMIN_UI.btnSecondary}
                      >
                        Save Trial
                      </button>
                      <button
                        type="button"
                        onClick={() => onToggleNewPkgProduct(prod.id)}
                        className={ADMIN_UI.btnSecondary}
                      >
                        {newPkgProductId === prod.id ? 'Close' : '+ Add Package'}
                      </button>
                      {confirmDelete?.type === 'product' && confirmDelete.id === prod.id ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmDelete(null);
                              onDeleteProduct(prod.id);
                            }}
                            className={ADMIN_UI.btnDangerSolid}
                          >
                            Confirm Delete App
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDelete(null)}
                            className={ADMIN_UI.btnSecondary}
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDelete({ type: 'product', id: prod.id })}
                          className={ADMIN_UI.btnDangerOutline}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete App</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {newPkgProductId === prod.id && canManageCatalog && (
                  <form onSubmit={(e) => onAddPackage(e, prod.id)} className="px-6 py-4 bg-slate-50/70 border-b border-slate-200 grid grid-cols-1 sm:grid-cols-7 gap-2.5 items-center">
                    <input
                      type="text"
                      required
                      placeholder="Plan name"
                      value={newPkgForm.name}
                      onChange={(e) => onNewPkgFormChange((p) => ({ ...p, name: e.target.value }))}
                      className={`${ADMIN_UI.input} sm:col-span-2`}
                    />
                    <select
                      value={newPkgForm.billingCycle}
                      onChange={(e) =>
                        onNewPkgFormChange((p) => ({
                          ...p,
                          billingCycle: e.target.value as 'MONTHLY' | 'ANNUAL' | 'ONCE',
                        }))
                      }
                      className={`${ADMIN_UI.select} w-full`}
                    >
                      <option value="MONTHLY">Monthly</option>
                      <option value="ANNUAL">Annual</option>
                      <option value="ONCE">Lifetime</option>
                    </select>
                    <input
                      type="number"
                      min={1}
                      required
                      placeholder="Price (USDT)"
                      value={newPkgForm.priceUsd}
                      onChange={(e) => onNewPkgFormChange((p) => ({ ...p, priceUsd: Number(e.target.value) }))}
                      className={`${ADMIN_UI.input} font-mono`}
                    />
                    <input
                      type="number"
                      min={1}
                      required
                      placeholder="PCs"
                      value={newPkgForm.deviceLimit}
                      onChange={(e) => onNewPkgFormChange((p) => ({ ...p, deviceLimit: Number(e.target.value) }))}
                      className={`${ADMIN_UI.input} font-mono`}
                    />
                    <input
                      type="number"
                      min={0}
                      required
                      placeholder="Grace (d)"
                      aria-label="Offline grace days"
                      value={newPkgForm.offlineGraceDays}
                      onChange={(e) => onNewPkgFormChange((p) => ({ ...p, offlineGraceDays: Number(e.target.value) }))}
                      className={`${ADMIN_UI.input} font-mono`}
                    />
                    <button type="submit" className={ADMIN_UI.btnPrimary}>
                      Add Plan
                    </button>
                  </form>
                )}

                {/* Installer Upload Section separated by hairline border */}
                <div className="px-6 py-4 bg-slate-50/60 border-b border-slate-200 space-y-2.5">
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <div className="space-y-0.5 min-w-0">
                      <div className="font-medium text-slate-900 flex flex-wrap items-center gap-2">
                        <span>Application Installer Binary</span>
                        {prod.installerFileName ? (
                          <span className="font-mono text-emerald-700">{prod.installerFileName}</span>
                        ) : (
                          <span className="text-slate-500">No file uploaded yet</span>
                        )}
                      </div>
                      <div className="font-mono text-[11px] text-slate-500 truncate tabular-nums">
                        {prod.installerFileName
                          ? `${formatMbSize(prod.installerSizeMb)} · SHA-256: ${(prod.installerSha256 ?? '').slice(0, 16)}... · Uploaded ${
                              prod.installerUploadedAt ? new Date(prod.installerUploadedAt).toLocaleDateString() : ''
                            }`
                          : 'Allowed: .exe, .msi, .zip, .rar, .7z, .dmg, .pkg, .deb, .apk, .iso (up to 10 GB)'}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {prod.installerFileName && (
                        <a
                          href={`/api/v1/public/products/${prod.id}/download`}
                          download={prod.installerFileName}
                          className={ADMIN_UI.btnSecondary}
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Download</span>
                        </a>
                      )}
                      {(canManageCatalog || canPublishReleases) && (
                        <>
                          <input
                            type="text"
                            aria-label={`Build version for ${prod.name}`}
                            placeholder="Version"
                            value={installerUploadVersions[prod.id] ?? prod.latestVersion}
                            onChange={(e) => onInstallerVersionChange(prod.id, e.target.value)}
                            className="w-24 px-2.5 py-2 font-mono text-xs border border-slate-300 rounded-lg bg-white"
                          />
                          <label
                            htmlFor={`installer-upload-${prod.id}`}
                            className={`${ADMIN_UI.btnPrimary} ${
                              uploadingProductId === prod.id ? 'opacity-60 cursor-wait' : ''
                            }`}
                          >
                            <Upload className="w-3.5 h-3.5" />
                            <span>
                              {uploadingProductId === prod.id
                                ? `Uploading ${uploadProgress}%`
                                : prod.installerFileName
                                ? 'Replace File'
                                : 'Upload App File'}
                            </span>
                            <input
                              id={`installer-upload-${prod.id}`}
                              type="file"
                              disabled={uploadingProductId === prod.id}
                              accept=".exe,.msi,.msix,.msixbundle,.appx,.zip,.rar,.7z,.tar,.tar.gz,.tgz,.dmg,.pkg,.deb,.rpm,.AppImage,.apk,.aab,.bin,.iso"
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (file) onUploadInstaller(prod, file);
                                e.target.value = '';
                              }}
                              className="sr-only"
                            />
                          </label>
                          {prod.installerFileName &&
                            (confirmDelete?.type === 'installer' && confirmDelete.id === prod.id ? (
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setConfirmDelete(null);
                                    onRemoveInstaller(prod.id);
                                  }}
                                  className={ADMIN_UI.btnDangerSolid}
                                >
                                  Confirm Delete File
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDelete(null)}
                                  className={ADMIN_UI.btnSecondary}
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDelete({ type: 'installer', id: prod.id })}
                                className={ADMIN_UI.btnDangerOutline}
                                aria-label={`Delete uploaded file for ${prod.name}`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>Delete File</span>
                              </button>
                            ))}
                        </>
                      )}
                    </div>
                  </div>

                  {uploadingProductId === prod.id && (
                    <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-slate-900 transition-all duration-150"
                        style={{ width: `${uploadProgress}%` }}
                      />
                    </div>
                  )}

                  {installerUploadStatus[prod.id] && (
                    <div
                      className={`text-[11px] font-medium ${
                        installerUploadStatus[prod.id].type === 'success' ? 'text-emerald-700' : 'text-red-700'
                      }`}
                    >
                      {installerUploadStatus[prod.id].text}
                    </div>
                  )}
                </div>

                {/* Photos & YouTube Demo Video */}
                <div className="px-6 py-4 bg-white border-b border-slate-200 space-y-3">
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <div>
                      <div className="font-medium text-slate-900">
                        Showcase Photos &amp; YouTube Demo Video
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                        {parseYoutubeVideoId(prod.youtubeUrl)
                          ? 'YouTube video linked'
                          : 'No YouTube video linked yet'}{' '}
                        ·{' '}
                        {(() => {
                          const extraCount = (prod.galleryImages ?? []).filter((u) => u !== prod.imageUrl).length;
                          const totalPhotos = 1 + extraCount;
                          return `${totalPhotos} total photo${totalPhotos === 1 ? '' : 's'}`;
                        })()}
                      </div>
                    </div>

                    {canManageCatalog && (
                      <div className="flex flex-wrap items-center gap-2">
                        <label
                          htmlFor={`media-cover-${prod.id}`}
                          className={`${ADMIN_UI.btnSecondary} ${
                            mediaBusyProductId === prod.id ? 'opacity-60 cursor-wait' : ''
                          }`}
                        >
                          <ImagePlus className="w-3.5 h-3.5" />
                          <span>Change Main Cover</span>
                          <input
                            id={`media-cover-${prod.id}`}
                            type="file"
                            disabled={mediaBusyProductId === prod.id}
                            accept="image/png,image/jpeg,image/webp,image/gif"
                            onChange={(e) => {
                              if (e.target.files && e.target.files.length > 0) {
                                onUploadProductMedia(prod.id, e.target.files, 'cover');
                              }
                              e.target.value = '';
                            }}
                            className="sr-only"
                          />
                        </label>
                        <label
                          htmlFor={`media-gallery-${prod.id}`}
                          className={`${ADMIN_UI.btnPrimary} ${
                            mediaBusyProductId === prod.id ? 'opacity-60 cursor-wait' : ''
                          }`}
                        >
                          <ImagePlus className="w-3.5 h-3.5" />
                          <span>Add Gallery Photos</span>
                          <input
                            id={`media-gallery-${prod.id}`}
                            type="file"
                            multiple
                            disabled={mediaBusyProductId === prod.id}
                            accept="image/png,image/jpeg,image/webp,image/gif"
                            onChange={(e) => {
                              if (e.target.files && e.target.files.length > 0) {
                                onUploadProductMedia(prod.id, e.target.files, 'gallery');
                              }
                              e.target.value = '';
                            }}
                            className="sr-only"
                          />
                        </label>
                      </div>
                    )}
                  </div>

                  {/* YouTube Link Input */}
                  {canManageCatalog && (
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                      <div className="relative flex-1 flex items-center">
                        <Play className="w-3.5 h-3.5 text-red-600 absolute left-3 pointer-events-none" />
                        <input
                          type="url"
                          aria-label={`YouTube video URL for ${prod.name}`}
                          placeholder="Paste YouTube video link (e.g. https://www.youtube.com/watch?v=... or youtu.be/...)"
                          value={youtubeUrlEdits[prod.id] ?? prod.youtubeUrl ?? ''}
                          onChange={(e) => onYoutubeUrlEditChange(prod.id, e.target.value)}
                          className={`${ADMIN_UI.input} pl-8 font-mono`}
                        />
                      </div>
                      <button
                        type="button"
                        disabled={mediaBusyProductId === prod.id}
                        onClick={() => onSaveYoutubeUrl(prod.id)}
                        className={ADMIN_UI.btnSecondary}
                      >
                        Save Video
                      </button>
                      {prod.youtubeUrl && (
                        <button
                          type="button"
                          disabled={mediaBusyProductId === prod.id}
                          onClick={() => {
                            onYoutubeUrlEditChange(prod.id, '');
                            onSaveYoutubeUrl(prod.id, '');
                          }}
                          className={ADMIN_UI.btnDangerOutline}
                        >
                          Remove Video
                        </button>
                      )}
                    </div>
                  )}

                  {/* Photo + Video Thumbnails Preview */}
                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    {prod.youtubeUrl && getYoutubeThumbnailUrl(prod.youtubeUrl) && (
                      <div className="w-32 border border-slate-200 rounded-lg overflow-hidden bg-slate-900">
                        <div className="relative aspect-[16/10]">
                          <img
                            src={getYoutubeThumbnailUrl(prod.youtubeUrl)!}
                            alt={`${prod.name} YouTube preview`}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover opacity-85"
                          />
                          <div className="absolute inset-0 flex items-center justify-center bg-slate-950/25 text-white">
                            <Play className="w-4 h-4 fill-white" />
                          </div>
                        </div>
                        <div className="px-2 py-1 bg-slate-50 text-[10px] font-medium text-slate-700 truncate">
                          YouTube Video
                        </div>
                      </div>
                    )}

                    {/* Main Cover Card */}
                    <div className="w-32 border border-slate-300 rounded-lg overflow-hidden bg-slate-50">
                      <div className="aspect-[16/10] bg-slate-100 overflow-hidden">
                        <img
                          src={prod.imageUrl}
                          alt={`${prod.name} cover`}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="px-2 py-1 flex items-center justify-between gap-1 text-[10px] text-slate-700 font-medium">
                        <span className="truncate">Main Cover</span>
                        <Star className="w-3 h-3 text-amber-500 fill-amber-500 shrink-0" />
                      </div>
                    </div>

                    {/* Additional Gallery Photos */}
                    {(prod.galleryImages ?? [])
                      .filter((imgUrl) => imgUrl !== prod.imageUrl)
                      .map((imgUrl, idx) => (
                      <div
                        key={imgUrl}
                        className="w-32 border border-slate-200 rounded-lg overflow-hidden bg-white"
                      >
                        <div className="aspect-[16/10] bg-slate-100 overflow-hidden">
                          <img
                            src={imgUrl}
                            alt={`${prod.name} photo ${idx + 1}`}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        </div>
                        {canManageCatalog && (
                          <div className="px-1.5 py-1 flex items-center justify-between gap-1 bg-slate-50 border-t border-slate-200">
                            <button
                              type="button"
                              disabled={mediaBusyProductId === prod.id || prod.imageUrl === imgUrl}
                              onClick={() => onSetCoverImage(prod.id, imgUrl)}
                              className="text-[10px] font-medium text-slate-700 hover:text-slate-900 disabled:opacity-40 cursor-pointer"
                            >
                              {prod.imageUrl === imgUrl ? 'Cover' : 'Set Cover'}
                            </button>
                            <button
                              type="button"
                              disabled={mediaBusyProductId === prod.id}
                              onClick={() => onDeleteProductMedia(prod.id, imgUrl)}
                              className="text-[10px] font-medium text-red-700 hover:underline cursor-pointer"
                            >
                              Delete
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                {/* Package Rows */}
                <div className={ADMIN_UI.dividerList}>
                  {prod.packages.map((pkg) => {
                    const edit = pkgEdits[pkg.id] ?? {
                      priceUsd: pkg.priceUsd,
                      deviceLimit: pkg.deviceLimit,
                      offlineGraceDays: pkg.offlineGraceDays,
                    };
                    return (
                      <div key={pkg.id} className="px-6 py-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                        <div>
                          <span className="font-medium text-slate-900">{pkg.name}</span>{' '}
                          <span className="text-slate-500">({pkg.billingCycle})</span>
                        </div>
                        <div className="flex flex-wrap items-center gap-3">
                          <label className="flex items-center gap-1.5 text-slate-500">
                            <span>USDT</span>
                            <input
                              type="number"
                              min={1}
                              step="any"
                              disabled={!canManageCatalog}
                              value={edit.priceUsd}
                              onChange={(e) =>
                                onPkgEditsChange((p) => ({
                                  ...p,
                                  [pkg.id]: { ...edit, priceUsd: Number(e.target.value) },
                                }))
                              }
                              className="w-20 px-2.5 py-1.5 font-mono text-slate-900 border border-slate-300 rounded-lg bg-white"
                            />
                          </label>
                          <label className="flex items-center gap-1.5 text-slate-500">
                            <span>PCs</span>
                            <input
                              type="number"
                              min={1}
                              disabled={!canManageCatalog}
                              value={edit.deviceLimit}
                              onChange={(e) =>
                                onPkgEditsChange((p) => ({
                                  ...p,
                                  [pkg.id]: { ...edit, deviceLimit: Number(e.target.value) },
                                }))
                              }
                              className="w-16 px-2.5 py-1.5 font-mono text-slate-900 border border-slate-300 rounded-lg bg-white"
                            />
                          </label>
                          <label className="flex items-center gap-1.5 text-slate-500">
                            <span>Grace(d)</span>
                            <input
                              type="number"
                              min={0}
                              disabled={!canManageCatalog}
                              value={edit.offlineGraceDays}
                              onChange={(e) =>
                                onPkgEditsChange((p) => ({
                                  ...p,
                                  [pkg.id]: { ...edit, offlineGraceDays: Number(e.target.value) },
                                }))
                              }
                              className="w-16 px-2.5 py-1.5 font-mono text-slate-900 border border-slate-300 rounded-lg bg-white"
                            />
                          </label>
                          {canManageCatalog && (
                            <>
                              <button
                                type="button"
                                onClick={() => onSavePackage(pkg.id)}
                                className={ADMIN_UI.btnPrimary}
                              >
                                Save
                              </button>
                              {prod.packages.length > 1 &&
                                (confirmDelete?.type === 'package' && confirmDelete.id === pkg.id ? (
                                  <div className="flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setConfirmDelete(null);
                                        onDeletePackage(pkg.id);
                                      }}
                                      className={ADMIN_UI.btnDangerSolid}
                                    >
                                      Confirm
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDelete(null)}
                                      className={ADMIN_UI.btnSecondary}
                                    >
                                      Cancel
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDelete({ type: 'package', id: pkg.id })}
                                    className={ADMIN_UI.btnDangerOutline}
                                    aria-label={`Delete package ${pkg.name}`}
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                    <span>Delete</span>
                                  </button>
                                ))}
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {subTab === 'RELEASES' && (
        <div className="space-y-4">
          {!canPublishReleases && (
            <div className={ADMIN_UI.readOnlyBanner}>
              <Lock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <span>Read-only access: your role does not include release publishing or rollback permissions.</span>
            </div>
          )}

          <div className={`${ADMIN_UI.card} overflow-hidden`}>
            <div className={ADMIN_UI.cardHeader}>
              <div>
                <h2 className={ADMIN_UI.sectionTitle}>Windows Release Pipeline</h2>
                <p className={ADMIN_UI.sectionDesc}>
                  Manage build rollout stages, install policies, crash telemetry, and instant version rollback.
                </p>
              </div>
              <span className="font-mono text-xs text-slate-500 tabular-nums">{releases.length} releases</span>
            </div>

            {canPublishReleases && (
              <form onSubmit={onPublishRelease} className="p-6 bg-slate-50/70 border-b border-slate-200 grid grid-cols-1 sm:grid-cols-5 gap-2.5 text-xs">
                <select
                  value={newRelease.productId}
                  onChange={(e) => onNewReleaseChange((p) => ({ ...p, productId: e.target.value }))}
                  className={`${ADMIN_UI.select} w-full`}
                >
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  required
                  placeholder="Version (e.g. 4.6.3)"
                  value={newRelease.version}
                  onChange={(e) => onNewReleaseChange((p) => ({ ...p, version: e.target.value }))}
                  className={`${ADMIN_UI.input} font-mono`}
                />
                <select
                  value={newRelease.stage}
                  onChange={(e) => onNewReleaseChange((p) => ({ ...p, stage: e.target.value as ReleaseStage }))}
                  className={`${ADMIN_UI.select} w-full`}
                >
                  <option value="DEVELOPMENT">DEVELOPMENT</option>
                  <option value="INTERNAL_TESTING">INTERNAL_TESTING</option>
                  <option value="BETA">BETA</option>
                  <option value="STAGED_ROLLOUT">STAGED_ROLLOUT</option>
                  <option value="GA">GA</option>
                </select>
                <select
                  value={newRelease.installPolicy}
                  onChange={(e) =>
                    onNewReleaseChange((p) => ({ ...p, installPolicy: e.target.value as UpdateInstallPolicy }))
                  }
                  className={`${ADMIN_UI.select} w-full`}
                >
                  <option value="MANUAL_APPROVAL">MANUAL_APPROVAL</option>
                  <option value="SCHEDULED">SCHEDULED</option>
                  <option value="AUTOMATIC">AUTOMATIC</option>
                </select>
                <button
                  type="submit"
                  disabled={products.length === 0 || !newRelease.productId}
                  className={ADMIN_UI.btnPrimary}
                >
                  Publish Build
                </button>
                <input
                  type="text"
                  placeholder="Release notes..."
                  value={newRelease.releaseNotes}
                  onChange={(e) => onNewReleaseChange((p) => ({ ...p, releaseNotes: e.target.value }))}
                  className={`${ADMIN_UI.input} sm:col-span-5`}
                />
              </form>
            )}

            <div className={ADMIN_UI.dividerList}>
              {releases.map((rel) => {
                const isHighCrash = rel.stage !== 'ROLLED_BACK' && (rel.errorRatePercent >= 1.5 || rel.crashCount >= 10);
                return (
                  <div
                    key={rel.id}
                    className={`px-6 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 ${
                      isHighCrash ? 'bg-red-50/40' : ''
                    }`}
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2 font-semibold text-slate-900">
                        <span>
                          {rel.productName} <span className="font-mono text-slate-700">v{rel.version}</span>
                        </span>
                        <span
                          className={`font-mono text-[11px] tabular-nums ${
                            isHighCrash ? 'text-red-700' : 'text-slate-500'
                          }`}
                        >
                          {rel.errorRatePercent}% error · {rel.crashCount} crashes
                        </span>
                        {isHighCrash && (
                          <span className="inline-flex items-center gap-1 font-mono text-[11px] text-red-700">
                            <AlertTriangle className="w-3.5 h-3.5" />
                            CRASH ALERT
                          </span>
                        )}
                        {rel.stage === 'ROLLED_BACK' && (
                          <span className="font-mono text-[11px] text-amber-700">
                            ROLLED BACK → v{rel.rolledBackToVersion}
                          </span>
                        )}
                      </div>
                      <div className="text-slate-500 mt-0.5">{rel.releaseNotes}</div>
                    </div>
                    {canPublishReleases && (
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <select
                          aria-label={`Stage for ${rel.productName} ${rel.version}`}
                          value={rel.stage}
                          onChange={(e) =>
                            onUpdateRelease(rel.id, { stage: e.target.value as ReleaseStage })
                          }
                          className={`${ADMIN_UI.select} font-mono py-1.5`}
                        >
                          <option value="DEVELOPMENT">DEVELOPMENT</option>
                          <option value="INTERNAL_TESTING">INTERNAL_TESTING</option>
                          <option value="BETA">BETA</option>
                          <option value="STAGED_ROLLOUT">STAGED_ROLLOUT</option>
                          <option value="GA">GA</option>
                          <option value="ROLLED_BACK">ROLLED_BACK</option>
                        </select>
                        <select
                          aria-label={`Install policy for ${rel.productName} ${rel.version}`}
                          value={rel.installPolicy}
                          onChange={(e) =>
                            onUpdateRelease(rel.id, {
                              installPolicy: e.target.value as UpdateInstallPolicy,
                            })
                          }
                          className={`${ADMIN_UI.select} font-mono py-1.5`}
                        >
                          <option value="MANUAL_APPROVAL">MANUAL_APPROVAL</option>
                          <option value="SCHEDULED">SCHEDULED</option>
                          <option value="AUTOMATIC">AUTOMATIC</option>
                        </select>
                        {rel.stage !== 'ROLLED_BACK' && (
                          <>
                            <button
                              type="button"
                              onClick={() => onSimulateCrashSpike(rel.id)}
                              className={ADMIN_UI.btnSecondary}
                            >
                              Test Crash Alert
                            </button>
                            <button
                              type="button"
                              onClick={() => onRollbackRelease(rel.id)}
                              className={ADMIN_UI.btnDangerSolid}
                            >
                              <RotateCcw className="w-3 h-3" />
                              <span>One-Click Rollback</span>
                            </button>
                          </>
                        )}
                        {confirmDelete?.type === 'release' && confirmDelete.id === rel.id ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setConfirmDelete(null);
                                onDeleteRelease(rel.id);
                              }}
                              className={ADMIN_UI.btnDangerSolid}
                            >
                              Confirm Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDelete(null)}
                              className={ADMIN_UI.btnSecondary}
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDelete({ type: 'release', id: rel.id })}
                            className={ADMIN_UI.btnDangerOutline}
                            aria-label={`Delete release ${rel.productName} v${rel.version}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Delete</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {subTab === 'KNOWLEDGE' && (
        <div className="space-y-4">
          {!canManageKb && (
            <div className={ADMIN_UI.readOnlyBanner}>
              <Lock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <span>Read-only access: requires support or catalog management permissions to publish FAQ guides.</span>
            </div>
          )}

          <div className={`${ADMIN_UI.card} overflow-hidden`}>
            <div className={ADMIN_UI.cardHeader}>
              <div className="flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-slate-700" />
                <div>
                  <h2 className={ADMIN_UI.sectionTitle}>Customer Portal Knowledge Base & FAQ</h2>
                  <p className={ADMIN_UI.sectionDesc}>
                    Publish troubleshooting guides and FAQs for Customer Portal and storefront visitors.
                  </p>
                </div>
              </div>
              <span className="font-mono text-xs text-slate-500 tabular-nums">{knowledgeBase.length} articles</span>
            </div>

            {canManageKb && (
              <form onSubmit={onCreateKbArticle} className="p-6 bg-slate-50/70 border-b border-slate-200 space-y-3 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <input
                    type="text"
                    required
                    placeholder="Article Title"
                    value={kbForm.title}
                    onChange={(e) => onKbFormChange((p) => ({ ...p, title: e.target.value }))}
                    className={ADMIN_UI.input}
                  />
                  <select
                    value={kbForm.category}
                    onChange={(e) =>
                      onKbFormChange((p) => ({ ...p, category: e.target.value as KnowledgeArticle['category'] }))
                    }
                    className={`${ADMIN_UI.select} w-full`}
                  >
                    <option value="LICENSING">LICENSING</option>
                    <option value="OFFLINE">OFFLINE</option>
                    <option value="BILLING">BILLING</option>
                    <option value="UPDATES">UPDATES</option>
                    <option value="ORGANIZATION">ORGANIZATION</option>
                  </select>
                  <input
                    type="text"
                    placeholder="Product Name (optional)"
                    value={kbForm.productName}
                    onChange={(e) => onKbFormChange((p) => ({ ...p, productName: e.target.value }))}
                    className={ADMIN_UI.input}
                  />
                </div>
                <input
                  type="text"
                  required
                  placeholder="Short summary..."
                  value={kbForm.summary}
                  onChange={(e) => onKbFormChange((p) => ({ ...p, summary: e.target.value }))}
                  className={ADMIN_UI.input}
                />
                <textarea
                  rows={2}
                  placeholder="Steps (one step per line)..."
                  value={kbForm.stepsText}
                  onChange={(e) => onKbFormChange((p) => ({ ...p, stepsText: e.target.value }))}
                  className={ADMIN_UI.input}
                />
                <button type="submit" className={ADMIN_UI.btnPrimary}>
                  Publish FAQ Article
                </button>
              </form>
            )}

            <div className={ADMIN_UI.dividerList}>
              {knowledgeBase.map((kb) => (
                <div key={kb.id} className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="font-semibold text-slate-900">
                      <span className="font-mono text-slate-600 mr-2">{kb.category}</span>
                      {kb.title}
                    </div>
                    <div className="text-slate-500 mt-0.5">{kb.summary}</div>
                  </div>
                  {canManageKb && (
                    <div className="flex items-center gap-3 shrink-0">
                      <button
                        type="button"
                        onClick={() => onToggleKbArticle(kb.id, !kb.published)}
                        className="text-slate-700 font-medium hover:text-slate-900 underline cursor-pointer"
                      >
                        {kb.published ? 'Unpublish' : 'Publish'}
                      </button>
                      {confirmDelete?.type === 'kb' && confirmDelete.id === kb.id ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmDelete(null);
                              onDeleteKbArticle(kb.id);
                            }}
                            className={ADMIN_UI.btnDangerSolid}
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDelete(null)}
                            className={ADMIN_UI.btnSecondary}
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDelete({ type: 'kb', id: kb.id })}
                          className="text-red-700 hover:text-red-800 cursor-pointer"
                          aria-label={`Delete ${kb.title}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
