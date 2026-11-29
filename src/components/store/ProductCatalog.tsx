import React, { useEffect, useState } from 'react';
import { Check, Download, HardDrive } from 'lucide-react';
import type { SoftwarePackage, SoftwareProduct } from '../../types';
import { formatMoney, type CurrencyCode } from '../../utils/currency';
import { CurrencySelector } from '../common/CurrencySelector';
import { OptimizedImage } from '../common/OptimizedImage';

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

  const getActivePackage = (product: SoftwareProduct): SoftwarePackage => {
    const selectedId = selectedPackages[product.id];
    return product.packages.find((pk) => pk.id === selectedId) ?? product.packages[0];
  };

  return (
    <section id="catalog" className="max-w-[1140px] mx-auto px-6 py-12 border-t border-[#E2E8F0]">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
        <div>
          <h2 className="font-display text-2xl font-semibold text-[#0F172A]">Software Products</h2>
          <p className="text-sm text-[#64748B] mt-1">
            Choose a software product and plan below, or download the free installer first.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <CurrencySelector
            value={currency}
            onChange={onCurrencyChange}
            ariaLabel="Storefront currency selector"
          />
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg border border-[#E2E8F0] w-fit overflow-x-auto">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => onCategoryFilterChange(cat)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  categoryFilter === cat ? 'bg-white text-[#0F172A] shadow-xs' : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                {cat === 'ALL' ? 'All' : cat}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {products.map((product) => {
          const activePkg = getActivePackage(product);
          const isHighlighted = highlightedProductId === product.id;
          return (
            <article
              key={product.id}
              id={`product-${product.id}`}
              className={`bg-white rounded-xl overflow-hidden flex flex-col justify-between transition-shadow ${
                isHighlighted
                  ? 'border-2 border-[#0F172A] shadow-md'
                  : 'border border-[#E2E8F0]'
              }`}
            >
              <div>
                {!imageErrors[product.id] ? (
                  <OptimizedImage
                    src={product.imageUrl}
                    alt={`${product.name} desktop software preview`}
                    width={800}
                    height={597}
                    aspectClassName="aspect-[4/3] border-b border-[#E2E8F0]"
                    onError={() => onImageError(product.id)}
                  />
                ) : (
                  <div className="aspect-[4/3] bg-slate-100 border-b border-[#E2E8F0] flex items-center justify-center text-slate-400">
                    <HardDrive className="w-8 h-8" />
                  </div>
                )}

                <div className="p-5">
                  <div className="text-xs text-[#64748B] mb-1">
                    {product.category} · v{product.latestVersion}
                    {product.trialEnabled && product.trialDays > 0 ? ` · ${product.trialDays}-day free trial` : ''}
                  </div>
                  <h3 className="font-display text-lg font-semibold text-[#0F172A]">{product.name}</h3>
                  <p className="text-xs text-[#475569] mt-1.5 leading-relaxed">{product.tagline}</p>

                  <div className="mt-4">
                    <label className="block text-[11px] font-medium text-[#64748B] mb-1.5">
                      Select Plan
                    </label>
                    <select
                      value={activePkg.id}
                      onChange={(e) => onSelectPackage(product.id, e.target.value)}
                      className="w-full px-3 py-2 text-xs font-medium text-[#0F172A] bg-slate-50 border border-[#CBD5E1] rounded-lg"
                    >
                      {product.packages.map((pkg) => (
                        <option key={pkg.id} value={pkg.id}>
                          {pkg.name} — {formatMoney(pkg.priceUsd, currency, { compactDecimals: true })}{' '}
                          {pkg.billingCycle === 'ONCE'
                            ? '(Lifetime)'
                            : pkg.billingCycle === 'MONTHLY'
                            ? '/ mo'
                            : '/ yr'}
                        </option>
                      ))}
                    </select>
                  </div>

                  <ul className="mt-4 space-y-1.5 text-xs text-[#334155]">
                    {activePkg.features.slice(0, 3).map((feat) => (
                      <li key={feat} className="flex items-start gap-2">
                        <Check className="w-3.5 h-3.5 text-[#16A34A] shrink-0 mt-0.5" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="p-5 pt-4 border-t border-[#E2E8F0] space-y-2.5">
                <div className="flex items-baseline justify-between">
                  <div>
                    <span className="font-mono text-2xl font-semibold text-[#0F172A] tabular-nums">
                      {formatMoney(activePkg.priceUsd, currency, { compactDecimals: true })}
                    </span>
                    <span className="text-xs text-[#64748B] ml-1">
                      {activePkg.billingCycle === 'ONCE'
                        ? 'one-time'
                        : activePkg.billingCycle === 'MONTHLY'
                        ? '/ month'
                        : '/ year'}
                    </span>
                  </div>
                  <span className="text-xs text-[#64748B] font-mono tabular-nums">
                    {activePkg.deviceLimit} PC{activePkg.deviceLimit > 1 ? 's' : ''} · {activePkg.offlineGraceDays}d offline
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onBuyPackage(product, activePkg)}
                    className="flex-1 py-2 px-4 text-xs font-medium text-white bg-[#1E40AF] rounded-lg hover:bg-[#1E3A8A] transition-colors"
                  >
                    Buy Now
                  </button>
                  {product.installerFileName ? (
                    <a
                      href={`/api/v1/public/products/${product.id}/download`}
                      download={product.installerFileName}
                      title={`Download ${product.installerFileName} (${product.installerSizeMb} MB)`}
                      className="py-2 px-3 text-xs font-medium text-[#334155] bg-white border border-[#CBD5E1] rounded-lg hover:bg-slate-50 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download</span>
                    </a>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onOpenInstallerModal(product)}
                      className="py-2 px-3 text-xs font-medium text-[#334155] bg-white border border-[#CBD5E1] rounded-lg hover:bg-slate-50 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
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
    </section>
  );
};
