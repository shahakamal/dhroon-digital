export type WebVitalsSurface = 'PUBLIC_STORE' | 'CUSTOMER_PORTAL' | 'SUPER_ADMIN';

export interface WebVitalsReportPayload {
  surface: WebVitalsSurface;
  path: string;
  lcpMs?: number;
  cls?: number;
  fidMs?: number;
  ttfbMs?: number;
}

interface LayoutShiftEntry extends PerformanceEntry {
  value: number;
  hadRecentInput: boolean;
}

interface FirstInputEntry extends PerformanceEntry {
  processingStart: number;
}

let initialized = false;
let currentSurface: WebVitalsSurface = 'PUBLIC_STORE';

export function setWebVitalsSurface(surface: WebVitalsSurface): void {
  currentSurface = surface;
}

function detectDefaultSurface(): WebVitalsSurface {
  if (typeof window === 'undefined') return 'PUBLIC_STORE';
  const host = window.location.hostname.toLowerCase();
  const path = window.location.pathname.toLowerCase();
  if (host.startsWith('superadmin.') || path === '/superadmin' || path.startsWith('/superadmin/')) {
    return 'SUPER_ADMIN';
  }
  return 'PUBLIC_STORE';
}

function getNavigationTtfbMs(): number | undefined {
  if (typeof performance === 'undefined' || typeof performance.getEntriesByType !== 'function') {
    return undefined;
  }
  const navEntries = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
  if (!navEntries || navEntries.length === 0) return undefined;
  const responseStart = navEntries[0].responseStart;
  if (!Number.isFinite(responseStart) || responseStart < 0) return undefined;
  return Math.round(responseStart * 10) / 10;
}

/**
 * Lightweight native PerformanceObserver tracker for Core Web Vitals (LCP, CLS, FID).
 * Uses buffered entries and flushes once per page load via sendBeacon / keepalive fetch
 * so initial rendering and lighthouse performance remain unaffected.
 */
export function initWebVitalsMonitoring(): () => void {
  if (initialized || typeof window === 'undefined' || typeof PerformanceObserver === 'undefined') {
    return () => {};
  }
  initialized = true;
  currentSurface = detectDefaultSurface();

  let lcpMs: number | undefined;
  let fidMs: number | undefined;
  let clsMax = 0;
  let clsSeen = false;
  let sessionValue = 0;
  let sessionFirstTs = 0;
  let sessionLastTs = 0;
  let hasFlushed = false;
  let idleTimer: number | null = null;

  const supported = Array.isArray(PerformanceObserver.supportedEntryTypes)
    ? PerformanceObserver.supportedEntryTypes
    : [];

  const observers: PerformanceObserver[] = [];

  if (supported.includes('largest-contentful-paint')) {
    try {
      const lcpObserver = new PerformanceObserver((list) => {
        const entries = list.getEntries();
        const last = entries[entries.length - 1];
        if (last && Number.isFinite(last.startTime)) {
          lcpMs = Math.round(last.startTime * 10) / 10;
        }
      });
      lcpObserver.observe({ type: 'largest-contentful-paint', buffered: true });
      observers.push(lcpObserver);
    } catch {
      // Browser rejected buffered LCP observation
    }
  }

  if (supported.includes('layout-shift')) {
    try {
      const clsObserver = new PerformanceObserver((list) => {
        for (const raw of list.getEntries()) {
          const entry = raw as LayoutShiftEntry;
          if (entry.hadRecentInput || !Number.isFinite(entry.value)) continue;
          clsSeen = true;
          if (
            sessionFirstTs > 0 &&
            entry.startTime - sessionLastTs < 1000 &&
            entry.startTime - sessionFirstTs < 5000
          ) {
            sessionValue += entry.value;
          } else {
            sessionFirstTs = entry.startTime;
            sessionValue = entry.value;
          }
          sessionLastTs = entry.startTime;
          if (sessionValue > clsMax) {
            clsMax = sessionValue;
          }
        }
      });
      clsObserver.observe({ type: 'layout-shift', buffered: true });
      observers.push(clsObserver);
    } catch {
      // Browser rejected buffered CLS observation
    }
  }

  if (supported.includes('first-input')) {
    try {
      const fidObserver = new PerformanceObserver((list) => {
        const first = list.getEntries()[0] as FirstInputEntry | undefined;
        if (first && Number.isFinite(first.processingStart) && Number.isFinite(first.startTime)) {
          const delay = Math.max(0, first.processingStart - first.startTime);
          fidMs = Math.round(delay * 10) / 10;
          fidObserver.disconnect();
        }
      });
      fidObserver.observe({ type: 'first-input', buffered: true });
      observers.push(fidObserver);
    } catch {
      // Browser rejected buffered FID observation
    }
  }

  const disconnectAll = () => {
    for (const obs of observers) {
      try {
        obs.disconnect();
      } catch {
        // ignore disconnect errors
      }
    }
  };

  const flushReport = (useBeacon: boolean) => {
    if (hasFlushed) return;
    const roundedCls = clsSeen ? Math.round(clsMax * 10000) / 10000 : 0;
    if (lcpMs === undefined && fidMs === undefined && !clsSeen) {
      return;
    }

    hasFlushed = true;
    if (idleTimer !== null) {
      window.clearTimeout(idleTimer);
      idleTimer = null;
    }
    disconnectAll();

    const payload: WebVitalsReportPayload = {
      surface: currentSurface,
      path: window.location.pathname.slice(0, 80) || '/',
      ...(lcpMs !== undefined ? { lcpMs } : {}),
      cls: roundedCls,
      ...(fidMs !== undefined ? { fidMs } : {}),
      ...(getNavigationTtfbMs() !== undefined ? { ttfbMs: getNavigationTtfbMs() } : {}),
    };

    const body = JSON.stringify(payload);
    if (useBeacon && typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
      try {
        const sent = navigator.sendBeacon(
          '/api/v1/public/web-vitals',
          new Blob([body], { type: 'application/json' }),
        );
        if (sent) return;
      } catch {
        // Fallback to keepalive fetch
      }
    }

    fetch('/api/v1/public/web-vitals', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
      keepalive: true,
    }).catch(() => {});
  };

  const onVisibilityChange = () => {
    if (document.visibilityState === 'hidden') {
      flushReport(true);
    }
  };

  const onPageHide = () => {
    flushReport(true);
  };

  document.addEventListener('visibilitychange', onVisibilityChange);
  window.addEventListener('pagehide', onPageHide);

  // Also capture settled initial-load metrics once the page is idle so admins see live vitals promptly
  const scheduleSettledFlush = () => {
    idleTimer = window.setTimeout(() => {
      flushReport(false);
    }, 5500);
  };

  if (document.readyState === 'complete') {
    scheduleSettledFlush();
  } else {
    window.addEventListener('load', scheduleSettledFlush, { once: true });
  }

  return () => {
    if (idleTimer !== null) {
      window.clearTimeout(idleTimer);
    }
    document.removeEventListener('visibilitychange', onVisibilityChange);
    window.removeEventListener('pagehide', onPageHide);
    disconnectAll();
  };
}
