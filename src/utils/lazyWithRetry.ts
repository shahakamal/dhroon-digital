import { lazy, type ComponentType } from 'react';

const RELOAD_GUARD_KEY = 'dhroon_chunk_reload_at';

function isChunkLoadError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return /failed to fetch dynamically imported module|importing a module script failed|loading chunk|loading css chunk|error loading dynamically imported module/i.test(
    msg,
  );
}

export function lazyWithRetry<T extends ComponentType<any>>(
  importer: () => Promise<{ default: T }>,
) {
  return lazy(async () => {
    const delays = [0, 300, 900];
    let lastError: unknown;

    for (let i = 0; i < delays.length; i += 1) {
      if (delays[i] > 0) {
        await new Promise((resolve) => setTimeout(resolve, delays[i]));
      }
      try {
        return await importer();
      } catch (err) {
        lastError = err;
        if (!isChunkLoadError(err)) {
          throw err;
        }
      }
    }

    if (typeof window !== 'undefined' && isChunkLoadError(lastError)) {
      try {
        const lastReloadRaw = window.sessionStorage.getItem(RELOAD_GUARD_KEY);
        const lastReload = lastReloadRaw ? Number(lastReloadRaw) : 0;
        if (!Number.isFinite(lastReload) || Date.now() - lastReload > 15_000) {
          window.sessionStorage.setItem(RELOAD_GUARD_KEY, String(Date.now()));
          window.location.reload();
          return await new Promise<{ default: T }>(() => {});
        }
      } catch {
        // Ignore sessionStorage restrictions in sandboxed iframes
      }
    }

    throw lastError;
  });
}
