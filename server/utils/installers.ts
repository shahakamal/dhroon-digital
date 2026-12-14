import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type { SoftwareProduct, SoftwareRelease } from '../../src/types';

export const INSTALLERS_DIR = path.resolve(process.cwd(), 'data', 'installers');
export const INSTALLERS_TMP_DIR = path.resolve(INSTALLERS_DIR, '.tmp');
export const MAX_INSTALLER_BYTES = 10 * 1024 * 1024 * 1024; // 10 GB
export const ALLOWED_INSTALLER_EXTENSIONS = [
  '.tar.gz',
  '.msixbundle',
  '.appimage',
  '.exe',
  '.msi',
  '.msix',
  '.appx',
  '.zip',
  '.rar',
  '.7z',
  '.tar',
  '.tgz',
  '.dmg',
  '.pkg',
  '.deb',
  '.rpm',
  '.apk',
  '.aab',
  '.bin',
  '.iso',
];

export function sanitizePublicProduct(product: SoftwareProduct): SoftwareProduct {
  const { installerStoredName: _stored, installerUploadedBy: _by, ...pub } = product;
  return pub;
}

export function sanitizePublicRelease(release: SoftwareRelease): SoftwareRelease {
  const { installerStoredName: _stored, ...pub } = release;
  return pub;
}

export function resolveSafeInstallerPath(storedName: string): string | null {
  if (!storedName || storedName.includes('/') || storedName.includes('\\') || storedName.includes('..')) {
    return null;
  }
  const resolved = path.resolve(INSTALLERS_DIR, storedName);
  if (!resolved.startsWith(INSTALLERS_DIR + path.sep)) {
    return null;
  }
  return resolved;
}

export function resolveSafeUploadSessionDir(uploadId: string): string | null {
  if (!/^[a-f0-9]{24}$/.test(uploadId)) {
    return null;
  }
  const resolved = path.resolve(INSTALLERS_TMP_DIR, uploadId);
  if (!resolved.startsWith(INSTALLERS_TMP_DIR + path.sep)) {
    return null;
  }
  return resolved;
}

export function sanitizeInstallerFilename(rawHeader: string | undefined): { safeName: string; ext: string } | null {
  if (!rawHeader) return null;
  let decoded = rawHeader;
  try {
    decoded = decodeURIComponent(rawHeader);
  } catch {
    return null;
  }
  const rawBase = path.basename(decoded).trim();
  const lower = rawBase.toLowerCase();
  const matchedExt = ALLOWED_INSTALLER_EXTENSIONS.find((ext) => lower.endsWith(ext));
  if (!matchedExt) return null;
  const stemRaw = rawBase.slice(0, rawBase.length - matchedExt.length);
  const safeStem = stemRaw.replace(/[^a-zA-Z0-9._-]/g, '_').replace(/^_+/, '').slice(0, 96) || 'installer';
  const safeName = `${safeStem}${matchedExt}`;
  return { safeName, ext: matchedExt };
}

export function computeFileSha256(filePath: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    const stream = fs.createReadStream(filePath);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('end', () => resolve(hash.digest('hex')));
    stream.on('error', (err) => reject(err));
  });
}

export interface PendingChunkUpload {
  uploadId: string;
  productId: string;
  safeName: string;
  targetVersion: string;
  totalSize: number;
  totalChunks: number;
  receivedChunks: Set<number>;
  createdAtMs: number;
  lastActivityMs: number;
}

export const pendingChunkUploads = new Map<string, PendingChunkUpload>();

export function cleanupExpiredChunkUploads(): void {
  const cutoff = Date.now() - 6 * 60 * 60_000; // 6 hours inactivity window for multi-GB uploads
  for (const [id, session] of pendingChunkUploads.entries()) {
    if (session.lastActivityMs < cutoff) {
      pendingChunkUploads.delete(id);
      const dir = resolveSafeUploadSessionDir(id);
      if (dir && fs.existsSync(dir)) {
        try {
          fs.rmSync(dir, { recursive: true, force: true });
        } catch {
          // Ignore cleanup errors
        }
      }
    }
  }
}
