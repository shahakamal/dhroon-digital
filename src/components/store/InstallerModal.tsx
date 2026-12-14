import React, { useEffect } from 'react';
import { Download, X } from 'lucide-react';
import type { SoftwareProduct } from '../../types';

interface InstallerModalProps {
  product: SoftwareProduct | null;
  onClose: () => void;
}

export const InstallerModal: React.FC<InstallerModalProps> = ({ product, onClose }) => {
  useEffect(() => {
    if (!product) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [product, onClose]);

  if (!product) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
    >
      <div className="bg-white border border-[#E2E8F0] rounded-xl max-w-md w-full p-6">
        <div className="flex items-start justify-between gap-4 mb-4">
          <div>
            <h3 className="font-display text-base font-semibold text-[#0F172A]">
              {product.name} Installer
            </h3>
            <p className="text-xs text-[#64748B] mt-0.5">
              Free public download. Activate with your License ID after installing.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-[#64748B] hover:text-[#0F172A]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="bg-slate-50 border border-[#E2E8F0] rounded-lg p-3.5 space-y-2 text-xs">
          <div className="flex justify-between">
            <span className="text-[#64748B]">Version</span>
            <span className="font-mono">{product.latestVersion} (Windows x64)</span>
          </div>
          {product.installerFileName && (
            <div className="flex justify-between gap-3">
              <span className="text-[#64748B]">File</span>
              <span className="font-mono text-[#16A34A] truncate">{product.installerFileName}</span>
            </div>
          )}
          <div className="flex justify-between">
            <span className="text-[#64748B]">Size</span>
            <span className="font-mono">{product.installerSizeMb} MB</span>
          </div>
          <div>
            <div className="text-[#64748B] mb-0.5">SHA-256</div>
            <div className="font-mono text-[11px] break-all">{product.installerSha256}</div>
          </div>
        </div>

        {!product.installerFileName && (
          <div className="mt-3 p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900">
            No installer binary has been uploaded for {product.name} yet. Upload the application file from Super Admin → Software &amp; Releases to enable direct app download.
          </div>
        )}

        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 text-xs border border-[#CBD5E1] rounded-lg"
          >
            Close
          </button>
          <a
            href={`data:text/plain;charset=utf-8,${encodeURIComponent(
              `Installer: ${product.name} v${product.latestVersion}\nFile: ${product.installerFileName ?? 'manifest-only'}\nSHA256: ${product.installerSha256}\nCert: ${product.installerPublisherCert}\n`,
            )}`}
            download={`${product.slug}-${product.latestVersion}-sha256.txt`}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#0F172A] border border-[#CBD5E1] rounded-lg hover:bg-slate-50"
          >
            Manifest (.txt)
          </a>
          {product.installerFileName && (
            <a
              href={`/api/v1/public/products/${product.id}/download`}
              download={product.installerFileName}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#1E40AF] rounded-lg hover:bg-[#1E3A8A]"
            >
              <Download className="w-3.5 h-3.5" />
              Download App ({product.installerSizeMb} MB)
            </a>
          )}
        </div>
      </div>
    </div>
  );
};
