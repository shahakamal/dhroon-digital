export interface OptimizedImageSources {
  webpSrc: string | null;
  placeholderSrc: string | null;
  fallbackSrc: string;
}

const KNOWN_LOCAL_ASSETS = new Set([
  '/src/assets/images/hero_desktop_suite_1795764160085.jpg',
  '/src/assets/images/product_cad_studio_1795764161392.jpg',
  '/src/assets/images/product_clinic_ops_1795764160941.jpg',
  '/src/assets/images/product_ledger_desktop_1795764161244.jpg',
]);

/**
 * Resolves a local raster asset URL to its optimized WebP display image
 * and ultra-lightweight WebP placeholder asset when available.
 */
export function resolveOptimizedImageUrls(imageUrl: string): OptimizedImageSources {
  const clean = imageUrl.trim();
  if (KNOWN_LOCAL_ASSETS.has(clean)) {
    const base = clean.replace(/\.jpg$/i, '');
    return {
      webpSrc: `${base}.webp`,
      placeholderSrc: `${base}.placeholder.webp`,
      fallbackSrc: clean,
    };
  }
  return {
    webpSrc: null,
    placeholderSrc: null,
    fallbackSrc: clean,
  };
}
