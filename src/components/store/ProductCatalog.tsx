import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Check,
  Download,
  HardDrive,
  Images,
  Play,
  Search,
  X,
} from 'lucide-react';
import type { BillingCycle, SoftwarePackage, SoftwareProduct } from '../../types';
import { formatMoney, type CurrencyCode } from '../../utils/currency';
import { getYoutubeEmbedUrl } from '../../utils/youtube';
import { CurrencySelector } from '../common/CurrencySelector';
import { OptimizedImage } from '../common/OptimizedImage';
import { ProductMediaModal } from './ProductMediaModal';

interface ProductCatalogProps {
  products: SoftwareProduct[];
  categories: string[];
  categoryFilter: string;
  onCategoryFilterChange: (cat: string) => void;
  selectedPackages: Record<string, string>;
  onSelectPackage: (productId: string, packageId: string) => void;
  currency: CurrencyCode;
  onCurrencyChange: (code: CurrencyCode) => void;
  imageErrors: Record<string, boolean>;
  onImageError: (key: string) => void;
  onBuyPackage: (product: SoftwareProduct, pkg: SoftwarePackage) => void;
  onOpenInstallerModal: (product: SoftwareProduct) => void;
}

type BillingFilter = 'ALL' | BillingCycle;
type SortMode = 'FEATURED' | 'PRICE_ASC' | 'PRICE_DESC';

const BILLING_FILTER_OPTIONS: Array<{ value: BillingFilter; label: string }> = [
  { value: 'ALL', label: 'All Plans' },
  { value: 'MONTHLY', label: 'Monthly' },
  { value: 'ANNUAL', label: 'Annual' },
  { value: 'ONCE', label: 'Lifetime' },
];

const CYCLE_SHORT: Record<BillingCycle, string> = {
  MONTHLY: '/ mo',
  ANNUAL: '/ yr',
  ONCE: 'Lifetime',
};

export const ProductCatalog: React.FC<ProductCatalogProps> = ({
  products,
  categories,
  categoryFilter,
  onCategoryFilterChange,
  selectedPackages,
  onSelectPackage,
  currency,
  onCurrencyChange,
  imageErrors,
  onImageError,
  onBuyPackage,
  onOpenInstallerModal,
}) => {
  const [highlightedProductId, setHighlightedProductId] = useState<string | null>(null);
  const [previewIndices, setPreviewIndices] = useState<Record<string, number>>({});
  const [searchQuery, setSearchQuery] = useState('');
  const [billingFilter, setBillingFilter] = useState<BillingFilter>('ALL');
  const [sortMode, setSortMode] = useState<SortMode>('FEATURED');
  const [mediaModalState, setMediaModalState] = useState<{
    product: SoftwareProduct;
    mode: 'VIDEO' | 'IMAGE';
    imageIndex: number;
  } | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || products.length === 0) return;
    const params = new URLSearchParams(window.location.search);
    const targetProductId = params.get('product')?.trim();
    if (!targetProductId || !products.some((p) => p.id === targetProductId)) return;
    setHighlightedProductId(targetProductId);
    const el = document.getElementById(`product-${targetProductId}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [products]);

  const getActivePackage = (product: SoftwareProduct): SoftwarePackage | undefined => {
    const selectedId = selectedPackages[product.id];
    const explicit = product.packages.find((pk) => pk.id === selectedId);
    if (billingFilter !== 'ALL') {
      if (explicit && explicit.billingCycle === billingFilter) return explicit;
      const matchingCycle = product.packages.find((pk) => pk.billingCycle === billingFilter);
      if (matchingCycle) return matchingCycle;
    }
    return explicit ?? product.packages[0];
  };

  const getProductImages = (product: SoftwareProduct): string[] =>
    Array.from(new Set([product.imageUrl, ...(product.galleryImages ?? [])].filter(Boolean)));

  const visibleProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = products.filter((product) => {
      if (billingFilter !== 'ALL' && !product.packages.some((pk) => pk.billingCycle === billingFilter)) {
        return false;
      }
      if (!q) return true;
      const hay = [
        product.name,
        product.category,
        product.tagline,
        product.description,
        ...product.packages.flatMap((pk) => [pk.name, pk.targetAudience, ...pk.features]),
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });

    if (sortMode === 'FEATURED') return list;

    return [...list].sort((a, b) => {
      const aPkg = a.packages.find((pk) => pk.id === selectedPackages[a.id]) ?? a.packages[0];
      const bPkg = b.packages.find((pk) => pk.id === selectedPackages[b.id]) ?? b.packages[0];
      const aPrice =
        billingFilter !== 'ALL'
          ? (a.packages.find((pk) => pk.billingCycle === billingFilter)?.priceUsd ?? aPkg?.priceUsd ?? 0)
          : (aPkg?.priceUsd ?? 0);
      const bPrice =
        billingFilter !== 'ALL'
          ? (b.packages.find((pk) => pk.billingCycle === billingFilter)?.priceUsd ?? bPkg?.priceUsd ?? 0)
          : (bPkg?.priceUsd ?? 0);
      return sortMode === 'PRICE_ASC' ? aPrice - bPrice : bPrice - aPrice;
    });
  }, [billingFilter, products, searchQuery, selectedPackages, sortMode]);

  const hasActiveFilters =
    categoryFilter !== 'ALL' || billingFilter !== 'ALL' || searchQuery.trim().length > 0 || sortMode !== 'FEATURED';

  const resetAllFilters = () => {
    setSearchQuery('');
    setBillingFilter('ALL');
    setSortMode('FEATURED');
    onCategoryFilterChange('ALL');
  };

  // Balance 2-column grid for 2 or 4 items (prevents orphan single card on row 2); 3-column for 3, 5, 6+ items
  const gridColumnsClass =
    visibleProducts.length === 1
      ? 'grid-cols-1 max-w-2xl'
      : visibleProducts.length === 2 || visibleProducts.length === 4
      ? 'grid-cols-1 md:grid-cols-2'
      : 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3';

  return (
    <section id="catalog" className="max-w-[1140px] mx-auto px-6 py-14 border-t border-[#E2E8F0]">
      {/* Section Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-5 pb-6 border-b border-[#E2E8F0]">
        <div>
          <p className="text-xs font-medium text-[#64748B] mb-1.5">
            Desktop Licensing Catalog
            <span aria-hidden="true"> · </span>
            <span className="tabular-nums">{visibleProducts.length} software {visibleProducts.length === 1 ? 'suite' : 'suites'}</span>
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[#0F172A] text-balance">
            Software Products &amp; Plans
          </h2>
          <p className="text-sm text-[#475569] mt-1.5 max-w-[60ch] leading-relaxed">
            Compare editions, inspect screenshots or video demos, download the Windows installer free, and activate with instant server-verified licensing.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <CurrencySelector
            value={currency}
            onChange={onCurrencyChange}
            ariaLabel="Storefront currency selector"
          />
        </div>
      </div>

      {/* Search, Category, Billing & Sort Bar */}
      <div className="py-5 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Search Input */}
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search software, industry, or feature..."
              aria-label="Search software catalog"
              className="w-full min-h-[40px] pl-10 pr-9 py-2 text-xs text-[#0F172A] bg-white border border-[#CBD5E1] rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]/25 focus-visible:border-[#1E40AF]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#64748B] hover:text-[#0F172A] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Billing Cycle Filter + Sort */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div
              role="group"
              aria-label="Filter by billing cycle"
              className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg border border-[#E2E8F0] overflow-x-auto"
            >
              {BILLING_FILTER_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setBillingFilter(opt.value)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    billingFilter === opt.value
                      ? 'bg-white text-[#0F172A] shadow-xs'
                      : 'text-[#475569] hover:text-[#0F172A]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <select
              aria-label="Sort products"
              value={sortMode}
              onChange={(e) => setSortMode(e.target.value as SortMode)}
              className="min-h-[40px] px-3 py-2 text-xs font-medium text-[#0F172A] bg-white border border-[#CBD5E1] rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]/25 cursor-pointer"
            >
              <option value="FEATURED">Sort: Featured</option>
              <option value="PRICE_ASC">Price: Low to High</option>
              <option value="PRICE_DESC">Price: High to Low</option>
            </select>
          </div>
        </div>

        {/* Category Filter Bar */}
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div
            role="group"
            aria-label="Filter by category"
            className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg border border-[#E2E8F0] w-fit max-w-full overflow-x-auto"
          >
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => onCategoryFilterChange(cat)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  categoryFilter === cat
                    ? 'bg-white text-[#0F172A] shadow-xs'
                    : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                {cat === 'ALL' ? 'All Categories' : cat}
              </button>
            ))}
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetAllFilters}
              className="text-xs font-medium text-[#1E40AF] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Reset filters
            </button>
          )}
        </div>
      </div>

      {/* Empty State */}
      {products.length === 0 ? (
        <div className="mt-4 py-14 px-6 bg-white border border-[#E2E8F0] rounded-xl text-center space-y-2">
          <HardDrive className="w-8 h-8 text-slate-400 mx-auto" />
          <h3 className="text-base font-semibold text-[#0F172A]">Software Catalog Coming Soon</h3>
          <p className="text-xs text-[#64748B] max-w-md mx-auto">
            No software packages have been published to the storefront yet. Add your first software product from Super Admin → Software &amp; Releases.
          </p>
        </div>
      ) : visibleProducts.length === 0 ? (
        <div className="mt-4 py-14 px-6 bg-white border border-[#E2E8F0] rounded-xl text-center space-y-3">
          <HardDrive className="w-8 h-8 text-slate-400 mx-auto" />
          <div>
            <h3 className="text-base font-semibold text-[#0F172A]">No matching software found</h3>
            <p className="text-xs text-[#64748B] mt-1">
              Try clearing your search query or switching category and billing filters.
            </p>
          </div>
          <button
            type="button"
            onClick={resetAllFilters}
            className="inline-flex items-center justify-center min-h-[40px] px-4 py-2 text-xs font-medium text-white bg-[#1E40AF] rounded-lg hover:bg-[#1E3A8A] transition-colors cursor-pointer"
          >
            Show All Software
          </button>
        </div>
      ) : (
        <div className={`mt-4 grid ${gridColumnsClass} gap-7`}>
          {visibleProducts.map((product) => {
            const activePkg = getActivePackage(product);
            if (!activePkg) return null;
            const isHighlighted = highlightedProductId === product.id;
            const allImages = getProductImages(product);
            const activeImgIdx = Math.min(previewIndices[product.id] ?? 0, Math.max(0, allImages.length - 1));
            const activeImageUrl = allImages[activeImgIdx] || product.imageUrl;
            const imgErrorKey = `${product.id}:${activeImageUrl}`;
            const hasYoutubeVideo = Boolean(getYoutubeEmbedUrl(product.youtubeUrl));
            const hasMediaStrip = hasYoutubeVideo || allImages.length > 1;
            const displayedPackages =
              billingFilter !== 'ALL'
                ? product.packages.filter((pk) => pk.billingCycle === billingFilter)
                : product.packages;

            return (
              <article
                key={product.id}
                id={`product-${product.id}`}
                className={`bg-white rounded-xl overflow-hidden flex flex-col justify-between transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md ${
                  isHighlighted
                    ? 'border-2 border-[#0F172A] shadow-md'
                    : 'border border-[#E2E8F0] hover:border-slate-300'
                }`}
              >
                <div>
                  {/* Preview Image */}
                  <div className="relative group">
                    <button
                      type="button"
                      onClick={() =>
                        setMediaModalState({
                          product,
                          mode: 'IMAGE',
                          imageIndex: activeImgIdx,
                        })
                      }
                      aria-label={`Inspect ${product.name} details and screenshots`}
                      className="block w-full text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]"
                    >
                      {!imageErrors[imgErrorKey] && !imageErrors[product.id] ? (
                        <OptimizedImage
                          src={activeImageUrl}
                          alt={`${product.name} desktop software preview`}
                          width={800}
                          height={600}
                          aspectClassName="aspect-[4/3] border-b border-[#E2E8F0]"
                          className="transition-transform duration-200 group-hover:scale-[1.02]"
                          onError={() => onImageError(imgErrorKey)}
                        />
                      ) : (
                        <div className="aspect-[4/3] bg-slate-100 border-b border-[#E2E8F0] flex flex-col items-center justify-center text-slate-400 gap-2">
                          <HardDrive className="w-8 h-8" />
                          <span className="text-xs font-medium text-slate-500">{product.name}</span>
                        </div>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setMediaModalState({
                          product,
                          mode: hasYoutubeVideo ? 'VIDEO' : 'IMAGE',
                          imageIndex: activeImgIdx,
                        })
                      }
                      className="absolute bottom-3 right-3 px-3 py-1.5 text-xs font-medium text-white bg-slate-900/80 backdrop-blur-[2px] rounded-lg hover:bg-slate-900 inline-flex items-center gap-1.5 transition-opacity opacity-90 group-hover:opacity-100 cursor-pointer"
                    >
                      {hasYoutubeVideo ? (
                        <>
                          <Play className="w-3 h-3 fill-white" />
                          <span>Demo &amp; Specs</span>
                        </>
                      ) : (
                        <>
                          <span>Specs &amp; Plans</span>
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        </>
                      )}
                    </button>
                  </div>

                  {/* Optional Thumbnail Strip */}
                  {hasMediaStrip && (
                    <div className="px-5 py-2.5 bg-slate-50/70 border-b border-[#E2E8F0] flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 overflow-x-auto">
                        {allImages.slice(0, 4).map((url, idx) => (
                          <button
                            key={url}
                            type="button"
                            onClick={() => setPreviewIndices((p) => ({ ...p, [product.id]: idx }))}
                            aria-label={`Preview photo ${idx + 1} for ${product.name}`}
                            className={`w-10 h-7 rounded overflow-hidden border shrink-0 bg-white cursor-pointer ${
                              activeImgIdx === idx
                                ? 'border-[#1E40AF] ring-1 ring-[#1E40AF]/25'
                                : 'border-[#CBD5E1] opacity-80 hover:opacity-100'
                            }`}
                          >
                            <img
                              src={url}
                              alt=""
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          </button>
                        ))}
                        {allImages.length > 4 && (
                          <button
                            type="button"
                            onClick={() =>
                              setMediaModalState({ product, mode: 'IMAGE', imageIndex: 4 })
                            }
                            className="px-2 h-7 text-[11px] font-mono text-[#475569] bg-white border border-[#CBD5E1] rounded hover:text-[#0F172A] shrink-0 cursor-pointer"
                          >
                            +{allImages.length - 4}
                          </button>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {hasYoutubeVideo && (
                          <button
                            type="button"
                            onClick={() =>
                              setMediaModalState({ product, mode: 'VIDEO', imageIndex: 0 })
                            }
                            className="px-2.5 py-1 text-[11px] font-medium text-[#0F172A] bg-white border border-[#CBD5E1] rounded-md hover:border-[#0F172A] inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            <Play className="w-3 h-3 text-[#DC2626] fill-[#DC2626]" />
                            <span>Video</span>
                          </button>
                        )}
                        {allImages.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setMediaModalState({ product, mode: 'IMAGE', imageIndex: activeImgIdx })
                            }
                            className="px-2 py-1 text-[11px] font-medium text-[#475569] bg-white border border-[#CBD5E1] rounded-md hover:text-[#0F172A] inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            <Images className="w-3 h-3" />
                            <span>{allImages.length}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Body */}
                  <div className="p-6 space-y-5">
                    <div>
                      <div className="text-xs text-[#64748B] tabular-nums">
                        {product.category}
                        <span aria-hidden="true"> · </span>
                        v{product.latestVersion}
                        {product.trialEnabled && product.trialDays > 0 ? (
                          <>
                            <span aria-hidden="true"> · </span>
                            {product.trialDays}-day free trial
                          </>
                        ) : null}
                      </div>
                      <div className="mt-1.5 flex items-baseline justify-between gap-3">
                        <h3 className="font-display text-xl font-semibold tracking-tight text-[#0F172A]">
                          {product.name}
                        </h3>
                        <button
                          type="button"
                          onClick={() =>
                            setMediaModalState({
                              product,
                              mode: 'IMAGE',
                              imageIndex: activeImgIdx,
                            })
                          }
                          className="text-xs font-medium text-[#1E40AF] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          Full Specs
                        </button>
                      </div>
                      <p className="text-sm text-[#475569] mt-1.5 leading-relaxed">{product.tagline}</p>
                    </div>

                    {/* Interactive Plan Tier Selector */}
                    <div>
                      <div className="flex items-center justify-between text-xs mb-2">
                        <span className="font-medium text-[#334155]">Select Edition</span>
                        <span className="text-[#64748B] truncate max-w-[220px]">
                          {activePkg.targetAudience}
                        </span>
                      </div>

                      {displayedPackages.length <= 4 ? (
                        <div className="grid grid-cols-2 gap-2">
                          {displayedPackages.map((pkg) => {
                            const selected = pkg.id === activePkg.id;
                            return (
                              <button
                                key={pkg.id}
                                type="button"
                                onClick={() => onSelectPackage(product.id, pkg.id)}
                                aria-pressed={selected}
                                className={`px-3 py-2 rounded-lg border text-left transition-colors cursor-pointer ${
                                  selected
                                    ? 'bg-[#0F172A] text-white border-[#0F172A]'
                                    : 'bg-slate-50/70 text-[#0F172A] border-[#CBD5E1] hover:border-slate-400 hover:bg-white'
                                }`}
                              >
                                <div className="text-xs font-semibold truncate">{pkg.name}</div>
                                <div
                                  className={`mt-0.5 text-[11px] font-mono tabular-nums truncate ${
                                    selected ? 'text-slate-300' : 'text-[#64748B]'
                                  }`}
                                >
                                  {formatMoney(pkg.priceUsd, currency, { compactDecimals: true })}{' '}
                                  {CYCLE_SHORT[pkg.billingCycle]}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      ) : (
                        <select
                          aria-label={`Select plan for ${product.name}`}
                          value={activePkg.id}
                          onChange={(e) => onSelectPackage(product.id, e.target.value)}
                          className="w-full min-h-[40px] px-3 py-2 text-xs font-medium text-[#0F172A] bg-slate-50 border border-[#CBD5E1] rounded-lg"
                        >
                          {displayedPackages.map((pkg) => (
                            <option key={pkg.id} value={pkg.id}>
                              {pkg.name} — {formatMoney(pkg.priceUsd, currency, { compactDecimals: true })}{' '}
                              {CYCLE_SHORT[pkg.billingCycle]}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>

                    {/* Active Package Capabilities */}
                    <div className="pt-4 border-t border-slate-100">
                      <ul className="space-y-1.5 text-xs text-[#334155]">
                        {activePkg.features.slice(0, 3).map((feat) => (
                          <li key={feat} className="flex items-start gap-2">
                            <Check className="w-3.5 h-3.5 text-[#16A34A] shrink-0 mt-0.5" />
                            <span>{feat}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>

                {/* Aligned Price & Action Footer */}
                <div className="px-6 py-4 bg-slate-50/60 border-t border-[#E2E8F0] space-y-3">
                  <div className="flex items-baseline justify-between gap-2">
                    <div>
                      <span className="font-mono text-2xl font-bold text-[#0F172A] tabular-nums">
                        {formatMoney(activePkg.priceUsd, currency, { compactDecimals: true })}
                      </span>
                      <span className="text-xs text-[#64748B] ml-1.5">
                        {activePkg.billingCycle === 'ONCE'
                          ? 'one-time'
                          : activePkg.billingCycle === 'MONTHLY'
                          ? '/ month'
                          : '/ year'}
                      </span>
                    </div>
                    <span className="text-xs text-[#64748B] font-mono tabular-nums whitespace-nowrap">
                      {activePkg.deviceLimit} PC{activePkg.deviceLimit > 1 ? 's' : ''}
                      <span aria-hidden="true"> · </span>
                      {activePkg.offlineGraceDays}d offline
                    </span>
                  </div>

                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => onBuyPackage(product, activePkg)}
                      className="flex-1 min-h-[42px] py-2 px-4 text-xs font-medium text-white bg-[#1E40AF] rounded-lg hover:bg-[#1E3A8A] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Buy Now
                    </button>
                    {product.installerFileName ? (
                      <a
                        href={`/api/v1/public/products/${product.id}/download`}
                        download={product.installerFileName}
                        title={`Download ${product.installerFileName} (${product.installerSizeMb} MB)`}
                        className="min-h-[42px] py-2 px-4 text-xs font-medium text-[#334155] bg-white border border-[#CBD5E1] rounded-lg hover:bg-slate-50 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Download</span>
                      </a>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onOpenInstallerModal(product)}
                        className="min-h-[42px] py-2 px-4 text-xs font-medium text-[#334155] bg-white border border-[#CBD5E1] rounded-lg hover:bg-slate-50 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Download</span>
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {mediaModalState && (() => {
        const modalActivePackage = getActivePackage(mediaModalState.product);
        if (!modalActivePackage) return null;
        return (
          <ProductMediaModal
            product={mediaModalState.product}
            activePackage={modalActivePackage}
            currency={currency}
            initialMode={mediaModalState.mode}
            initialImageIndex={mediaModalState.imageIndex}
            onSelectPackage={onSelectPackage}
            onClose={() => setMediaModalState(null)}
            onBuyPackage={onBuyPackage}
            onOpenInstallerModal={onOpenInstallerModal}
          />
        );
      })()}
    </section>
  );
};
