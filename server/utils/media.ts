import fs from 'fs';
import path from 'path';

export const MEDIA_DIR = path.resolve(process.cwd(), 'data', 'media');
export const MAX_MEDIA_BYTES = 10 * 1024 * 1024; // 10 MB per screenshot/photo
export const MAX_GALLERY_IMAGES_PER_PRODUCT = 12;

const ALLOWED_MEDIA_EXTENSIONS: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
};

export function resolveSafeMediaPath(storedName: string): string | null {
  if (!storedName || storedName.includes('/') || storedName.includes('\\') || storedName.includes('..')) {
    return null;
  }
  const resolved = path.resolve(MEDIA_DIR, storedName);
  if (!resolved.startsWith(MEDIA_DIR + path.sep)) {
    return null;
  }
  return resolved;
}

export function extractLocalMediaFilename(mediaUrl: string): string | null {
  const prefix = '/api/v1/public/media/';
  if (!mediaUrl.startsWith(prefix)) return null;
  const rawName = mediaUrl.slice(prefix.length).split('?')[0].trim();
  if (!rawName || rawName.includes('/') || rawName.includes('\\') || rawName.includes('..')) {
    return null;
  }
  return rawName;
}

export function detectImageExtensionAndMime(
  buf: Buffer,
  rawHeaderName?: string,
): { ext: string; mime: string } | null {
  if (buf.length < 12) return null;

  // PNG magic: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return { ext: '.png', mime: 'image/png' };
  }

  // JPEG magic: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { ext: '.jpg', mime: 'image/jpeg' };
  }

  // GIF magic: GIF87a or GIF89a
  const gifSig = buf.subarray(0, 6).toString('ascii');
  if (gifSig === 'GIF87a' || gifSig === 'GIF89a') {
    return { ext: '.gif', mime: 'image/gif' };
  }

  // WEBP magic: RIFF....WEBP
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { ext: '.webp', mime: 'image/webp' };
  }

  // Reject anything that fails magic byte check regardless of filename
  void rawHeaderName;
  return null;
}

export function getMimeForMediaFile(fileName: string): string {
  const ext = path.extname(fileName).toLowerCase();
  return ALLOWED_MEDIA_EXTENSIONS[ext] || 'application/octet-stream';
}

const YOUTUBE_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'youtu.be',
  'www.youtu.be',
  'youtube-nocookie.com',
  'www.youtube-nocookie.com',
]);

export function extractYoutubeVideoId(rawInput: unknown): string | null {
  if (typeof rawInput !== 'string') return null;
  const trimmed = rawInput.trim();
  if (!trimmed || trimmed.length > 512) return null;

  // Support bare 11-char ID if accidentally pasted, or full URL
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) {
    return trimmed;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed.startsWith('http://') || trimmed.startsWith('https://') ? trimmed : `https://${trimmed}`);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
  const host = parsed.hostname.toLowerCase();
  if (!YOUTUBE_HOSTS.has(host)) return null;

  let candidate = '';
  if (host === 'youtu.be' || host === 'www.youtu.be') {
    candidate = parsed.pathname.split('/').filter(Boolean)[0] ?? '';
  } else if (parsed.pathname === '/watch') {
    candidate = parsed.searchParams.get('v') ?? '';
  } else {
    const parts = parsed.pathname.split('/').filter(Boolean);
    if (parts.length >= 2 && (parts[0] === 'embed' || parts[0] === 'shorts' || parts[0] === 'live' || parts[0] === 'v')) {
      candidate = parts[1];
    }
  }

  return /^[a-zA-Z0-9_-]{11}$/.test(candidate) ? candidate : null;
}

export function normalizeYoutubeWatchUrl(rawInput: unknown): string | null {
  const id = extractYoutubeVideoId(rawInput);
  return id ? `https://www.youtube.com/watch?v=${id}` : null;
}

export function isValidProductImageReference(rawUrl: unknown): string | null {
  if (typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 1024) return null;

  if (trimmed.startsWith('/api/v1/public/media/')) {
    const name = extractLocalMediaFilename(trimmed);
    return name ? `/api/v1/public/media/${name}` : null;
  }

  if (trimmed.startsWith('/src/assets/images/') && !trimmed.includes('..')) {
    return trimmed;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return null;
    if (parsed.username || parsed.password) return null;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host.endsWith('.localhost') ||
      host.endsWith('.local') ||
      host.endsWith('.internal')
    ) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}
