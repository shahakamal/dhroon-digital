import React, { useEffect, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  HardDrive,
  Images,
  Monitor,
  Play,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { SoftwarePackage, SoftwareProduct } from '../../types';
import { formatMoney, type CurrencyCode } from '../../utils/currency';
import { getYoutubeEmbedUrl, getYoutubeThumbnailUrl } from '../../utils/youtube';

interface ProductMediaModalProps {
  product: SoftwareProduct;
  activePackage: SoftwarePackage;
  currency: CurrencyCode;
  initialMode?: 'VIDEO' | 'IMAGE';
  initialImageIndex?: number;
  onSelectPackage?: (productId: string, packageId: string) => void;
  onClose: () => void;
  onBuyPackage: (product: SoftwareProduct, pkg: SoftwarePackage) => void;
  onOpenInstallerModal?: (product: SoftwareProduct) => void;
}

const CYCLE_SHORT_LABELS: Record<string, string> = {
  MONTHLY: '/ mo',
  ANNUAL: '/ yr',
  ONCE: 'one-time',
};

export const ProductMediaModal: React.FC<ProductMediaModalProps> = ({
  product,
  activePackage,
  currency,
  initialMode = 'IMAGE',
  initialImageIndex = 0,
  onSelectPackage,
  onClose,
  onBuyPackage,
  onOpenInstallerModal,
}) => {
  const embedUrl = getYoutubeEmbedUrl(product.youtubeUrl);
  const ytThumb = getYoutubeThumbnailUrl(product.youtubeUrl);
  const allImages = Array.from(
    new Set([product.imageUrl, ...(product.galleryImages ?? [])].filter(Boolean)),
  );

  const [activeSlot, setActiveSlot] = useState<'VIDEO' | number>(() => {
    if (initialMode === 'VIDEO' && embedUrl) return 'VIDEO';
    if (initialImageIndex >= 0 && initialImageIndex < allImages.length) return initialImageIndex;
    return embedUrl && allImages.length === 0 ? 'VIDEO' : 0;
  });
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [localPkgId, setLocalPkgId] = useState(activePackage.id);

  useEffect(() => {
    setLocalPkgId(activePackage.id);
  }, [activePackage.id]);

  const currentPkg = product.packages.find((pk) => pk.id === localPkgId) ?? activePackage;

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowRight' && allImages.length > 0) {
        setActiveSlot((prev) => {
          if (prev === 'VIDEO') return 0;
          if (prev + 1 >= allImages.length) return embedUrl ? 'VIDEO' : 0;
          return prev + 1;
        });
      } else if (e.key === 'ArrowLeft' && allImages.length > 0) {
        setActiveSlot((prev) => {
          if (prev === 'VIDEO') return allImages.length - 1;
          if (prev - 1 < 0) return embedUrl ? 'VIDEO' : allImages.length - 1;
          return prev - 1;
        });
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [allImages.length, embedUrl, onClose]);

  const currentImageUrl = typeof activeSlot === 'number' ? allImages[activeSlot] : null;

  const handleChoosePackage = (packageId: string) => {
    setLocalPkgId(packageId);
    onSelectPackage?.(product.id, packageId);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`${product.name} details and media`}
      onClick={onClose}
    >
      <div
        className="bg-white border border-[#E2E8F0] rounded-xl w-full max-w-5xl overflow-hidden flex flex-col max-h-[92vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Modal Header */}
        <div className="px-6 py-4 border-b border-[#E2E8F0] flex items-center justify-between gap-4 shrink-0">
          <div className="min-w-0">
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
            <h3 className="font-display text-lg font-semibold text-[#0F172A] truncate mt-0.5">
              {product.name}
            </h3>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {embedUrl && (
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg border border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => setActiveSlot('VIDEO')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    activeSlot === 'VIDEO'
                      ? 'bg-white text-[#0F172A] shadow-xs'
                      : 'text-[#475569] hover:text-[#0F172A]'
                  }`}
                >
                  <Play className="w-3.5 h-3.5 text-[#DC2626]" />
                  <span>Video Demo</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveSlot((prev) => (typeof prev === 'number' ? prev : 0))}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    typeof activeSlot === 'number'
                      ? 'bg-white text-[#0F172A] shadow-xs'
                      : 'text-[#475569] hover:text-[#0F172A]'
                  }`}
                >
                  <Images className="w-3.5 h-3.5" />
                  <span>Photos ({allImages.length})</span>
                </button>
              </div>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close product details"
              className="w-9 h-9 inline-flex items-center justify-center text-[#64748B] hover:text-[#0F172A] rounded-lg hover:bg-slate-100 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Two-Column Contiguous PDP Layout */}
        <div className="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-12">
          {/* Left Gallery & Installer Specs */}
          <div className="lg:col-span-7 border-b lg:border-b-0 lg:border-r border-[#E2E8F0] flex flex-col bg-slate-50/40">
            <div className="bg-slate-950 relative flex items-center justify-center aspect-[16/10] w-full overflow-hidden">
              {activeSlot === 'VIDEO' && embedUrl ? (
                <iframe
                  src={embedUrl}
                  title={`${product.name} YouTube Video`}
                  className="w-full h-full border-0"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                  referrerPolicy="strict-origin-when-cross-origin"
                  allowFullScreen
                />
              ) : currentImageUrl && !failedImages[currentImageUrl] ? (
                <img
                  src={currentImageUrl}
                  alt={`${product.name} preview ${(typeof activeSlot === 'number' ? activeSlot : 0) + 1}`}
                  referrerPolicy="no-referrer"
                  onError={() => setFailedImages((p) => ({ ...p, [currentImageUrl]: true }))}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="flex flex-col items-center justify-center text-slate-400 p-8">
                  <HardDrive className="w-10 h-10 mb-2" />
                  <span className="text-xs">{product.name}</span>
                </div>
              )}

              {typeof activeSlot === 'number' && allImages.length > 1 && (
                <>
                  <button
                    type="button"
                    aria-label="Previous photo"
                    onClick={() =>
                      setActiveSlot((prev) =>
                        typeof prev === 'number' ? (prev - 1 + allImages.length) % allImages.length : 0,
                      )
                    }
                    className="absolute left-3 top-1/2 -translate-y-1/2 p-2 rounded-full bg-slate-900/75 text-white hover:bg-slate-900 transition-colors cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Next photo"
                    onClick={() =>
                      setActiveSlot((prev) =>
                        typeof prev === 'number' ? (prev + 1) % allImages.length : 0,
                      )
                    }
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-2 rounded-full bg-slate-900/75 text-white hover:bg-slate-900 transition-colors cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </>
              )}
            </div>

            {(embedUrl || allImages.length > 1) && (
              <div className="px-5 py-3 bg-white border-b border-[#E2E8F0] flex items-center gap-2.5 overflow-x-auto">
                {embedUrl && (
                  <button
                    type="button"
                    onClick={() => setActiveSlot('VIDEO')}
                    className={`relative w-20 aspect-[16/10] rounded-lg overflow-hidden border-2 shrink-0 bg-slate-900 cursor-pointer ${
                      activeSlot === 'VIDEO' ? 'border-[#1E40AF]' : 'border-transparent hover:border-slate-300'
                    }`}
                  >
                    {ytThumb && (
                      <img
                        src={ytThumb}
                        alt={`${product.name} video thumbnail`}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover opacity-80"
                      />
                    )}
                    <div className="absolute inset-0 bg-slate-950/35 flex flex-col items-center justify-center text-white">
                      <Play className="w-3.5 h-3.5 fill-white" />
                      <span className="text-[10px] font-medium mt-0.5">Video</span>
                    </div>
                  </button>
                )}
                {allImages.map((imgUrl, idx) => (
                  <button
                    key={imgUrl}
                    type="button"
                    onClick={() => setActiveSlot(idx)}
                    className={`w-20 aspect-[16/10] rounded-lg overflow-hidden border-2 shrink-0 bg-slate-100 cursor-pointer ${
                      activeSlot === idx ? 'border-[#1E40AF]' : 'border-transparent hover:border-slate-300'
                    }`}
                  >
                    {!failedImages[imgUrl] ? (
                      <img
                        src={imgUrl}
                        alt={`${product.name} thumbnail ${idx + 1}`}
                        referrerPolicy="no-referrer"
                        onError={() => setFailedImages((p) => ({ ...p, [imgUrl]: true }))}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-slate-400">
                        <HardDrive className="w-4 h-4" />
                      </div>
                    )}
                  </button>
                ))}
              </div>
            )}

            {/* Description & Desktop Verification Specs */}
            <div className="p-6 space-y-5">
              <div>
                <h4 className="text-xs font-semibold text-[#0F172A] mb-1.5">Overview</h4>
                <p className="text-sm text-[#475569] leading-relaxed">
                  {product.description || product.tagline}
                </p>
              </div>

              <div className="pt-4 border-t border-[#E2E8F0] grid grid-cols-2 sm:grid-cols-3 gap-4 text-xs">
                <div>
                  <div className="text-[#64748B]">Platform</div>
                  <div className="font-medium text-[#0F172A] mt-0.5 inline-flex items-center gap-1.5">
                    <Monitor className="w-3.5 h-3.5 text-[#475569]" />
                    <span>Windows 10 / 11</span>
                  </div>
                </div>
                <div>
                  <div className="text-[#64748B]">Installer Size</div>
                  <div className="font-mono font-medium text-[#0F172A] tabular-nums mt-0.5">
                    {product.installerSizeMb} MB
                  </div>
                </div>
                <div>
                  <div className="text-[#64748B]">Code Signature</div>
                  <div className="font-medium text-[#0F172A] mt-0.5 inline-flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-[#16A34A]" />
                    <span>SHA-256 Verified</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Right Contiguous Purchase Module */}
          <div className="lg:col-span-5 p-6 flex flex-col justify-between gap-6 bg-white">
            <div className="space-y-5">
              <div>
                <div className="text-xs font-medium text-[#64748B] mb-2">Choose License Edition</div>
                <div className="space-y-2">
                  {product.packages.map((pkg) => {
                    const selected = pkg.id === currentPkg.id;
                    return (
                      <button
                        key={pkg.id}
                        type="button"
                        onClick={() => handleChoosePackage(pkg.id)}
                        className={`w-full text-left px-4 py-3 rounded-lg border transition-colors cursor-pointer flex items-center justify-between gap-3 ${
                          selected
                            ? 'border-[#0F172A] bg-slate-50'
                            : 'border-[#E2E8F0] bg-white hover:border-slate-300'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-[#0F172A] truncate">{pkg.name}</div>
                          <div className="text-xs text-[#64748B] mt-0.5 tabular-nums">
                            {pkg.deviceLimit} PC{pkg.deviceLimit > 1 ? 's' : ''}
                            <span aria-hidden="true"> · </span>
                            {pkg.userSeatLimit} seat{pkg.userSeatLimit > 1 ? 's' : ''}
                            <span aria-hidden="true"> · </span>
                            {pkg.offlineGraceDays}d offline
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="font-mono text-sm font-semibold text-[#0F172A] tabular-nums">
                            {formatMoney(pkg.priceUsd, currency, { compactDecimals: true })}
                          </div>
                          <div className="text-[11px] text-[#64748B]">
                            {CYCLE_SHORT_LABELS[pkg.billingCycle] ?? pkg.billingCycle}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="pt-4 border-t border-[#E2E8F0]">
                <div className="text-xs font-medium text-[#64748B] mb-2.5">
                  Included in {currentPkg.name}
                </div>
                <ul className="space-y-2 text-xs text-[#334155]">
                  {currentPkg.features.map((feat) => (
                    <li key={feat} className="flex items-start gap-2">
                      <Check className="w-3.5 h-3.5 text-[#16A34A] shrink-0 mt-0.5" />
                      <span className="leading-relaxed">{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="pt-5 border-t border-[#E2E8F0] space-y-3">
              <div className="flex items-baseline justify-between gap-3">
                <div>
                  <span className="font-mono text-2xl font-bold text-[#0F172A] tabular-nums">
                    {formatMoney(currentPkg.priceUsd, currency, { compactDecimals: true })}
                  </span>
                  <span className="text-xs text-[#64748B] ml-1.5">
                    {currentPkg.billingCycle === 'ONCE'
                      ? 'one-time payment'
                      : currentPkg.billingCycle === 'MONTHLY'
                      ? '/ month'
                      : '/ year'}
                  </span>
                </div>
                <span className="text-xs text-[#64748B] tabular-nums">
                  {currentPkg.targetAudience}
                </span>
              </div>

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onBuyPackage(product, currentPkg);
                  }}
                  className="flex-1 min-h-[44px] py-2.5 px-5 text-sm font-medium text-white bg-[#1E40AF] rounded-lg hover:bg-[#1E3A8A] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Buy {currentPkg.name}
                </button>
                {product.installerFileName ? (
                  <a
                    href={`/api/v1/public/products/${product.id}/download`}
                    download={product.installerFileName}
                    className="min-h-[44px] py-2.5 px-4 text-xs font-medium text-[#0F172A] bg-white border border-[#CBD5E1] rounded-lg hover:bg-slate-50 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <Download className="w-4 h-4" />
                    <span>Installer</span>
                  </a>
                ) : onOpenInstallerModal ? (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenInstallerModal(product);
                    }}
                    className="min-h-[44px] py-2.5 px-4 text-xs font-medium text-[#0F172A] bg-white border border-[#CBD5E1] rounded-lg hover:bg-slate-50 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    <span>Installer</span>
                  </button>
                ) : null}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
