import React, { useState } from 'react';
import { AlertTriangle, BookOpen, Download, Lock, Plus, RotateCcw, Trash2, Upload } from 'lucide-react';
import { ADMIN_UI } from './constants';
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
  newRelease,
  onNewReleaseChange,
  onPublishRelease,
  onUpdateRelease,
  onSimulateCrashSpike,
  onRollbackRelease,
  kbForm,
  onKbFormChange,
  onCreateKbArticle,
  onToggleKbArticle,
  onDeleteKbArticle,
}) => {
  const [subTab, setSubTab] = useState<'PRODUCTS' | 'RELEASES' | 'KNOWLEDGE'>('PRODUCTS');
  const canManageCatalog = hasPermission('catalog:manage');
  const canPublishReleases = hasPermission('releases:publish');
  const canManageKb = hasPermission('support:manage') || canManageCatalog;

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
                    placeholder="Product Name (e.g. Vektor Payroll)"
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
                <input
                  type="text"
                  required
                  placeholder="Short product description / tagline"
                  value={newProductForm.tagline}
                  onChange={(e) => onNewProductFormChange((p) => ({ ...p, tagline: e.target.value }))}
                  className={ADMIN_UI.input}
                />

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
                    placeholder="Price USD"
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
                        ? `Selected: ${newProductFile.name} (${(newProductFile.size / (1024 * 1024)).toFixed(2)} MB)`
                        : 'Attach Installer File (Optional: .exe / .msi / .zip / .rar)'}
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
                    </div>
                  )}
                </div>

                {newPkgProductId === prod.id && canManageCatalog && (
                  <form onSubmit={(e) => onAddPackage(e, prod.id)} className="px-6 py-4 bg-slate-50/70 border-b border-slate-200 grid grid-cols-1 sm:grid-cols-6 gap-2.5 items-center">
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
                      placeholder="$ Price"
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
                          ? `${prod.installerSizeMb} MB · SHA-256: ${prod.installerSha256.slice(0, 16)}... · Uploaded ${
                              prod.installerUploadedAt ? new Date(prod.installerUploadedAt).toLocaleDateString() : ''
                            }`
                          : 'Allowed: .exe, .msi, .zip, .rar, .7z, .dmg, .pkg, .deb, .apk (up to 250 MB)'}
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
                          {prod.installerFileName && (
                            <button
                              type="button"
                              onClick={() => onRemoveInstaller(prod.id)}
                              className={ADMIN_UI.btnDangerOutline}
                              aria-label={`Remove uploaded file for ${prod.name}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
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
                            <span>USD $</span>
                            <input
                              type="number"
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
                            <button
                              type="button"
                              onClick={() => onSavePackage(pkg.id)}
                              className={ADMIN_UI.btnPrimary}
                            >
                              Save
                            </button>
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
                      <button
                        type="button"
                        onClick={() => onDeleteKbArticle(kb.id)}
                        className="text-red-700 hover:text-red-800 cursor-pointer"
                        aria-label={`Delete ${kb.title}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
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
