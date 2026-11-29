# DhroonPOS — অফলাইন অ্যাপ লক, ব্লকিং পেমেন্ট পপআপ ও পারসিস্টেন্ট ব্যানার ইন্টিগ্রেশন গাইড

এই গাইডটি বিশেষভাবে আপনার **DhroonPOS (ক্যাফে ও রেস্টুরেন্ট)** অফলাইন ডেস্কটপ অ্যাপের জন্য তৈরি করা হয়েছে। এই ব্যাকএন্ডের সাথে যুক্ত করলে:

1. **যে কেউ ডাউনলোড করে ব্যবহার করতে পারবে:** নতুন ইউজার `DhroonPOS` ডাউনলোড করে নিজের পিসিতে অফলাইনে ক্যাফে/রেস্টুরেন্টের কাজ শুরু করতে পারবে (`14 দিন` ট্রায়াল বা আপনার সেট করা পলিসি অনুযায়ী)।
2. **ব্যাকএন্ড থেকে রিমোট পপআপ ও লক:** ট্রায়াল শেষ হলে অথবা আপনি **Super Admin Panel** থেকে `Trigger Payment Popup (Lock)` চাপলে ব্যাকএন্ড `lockApp: true` এবং `closeMainWorkspace: true` পাঠাবে।
3. **মেইন অ্যাপ ক্লোজ হবে, কিন্তু কোনো ডাটা ডিলিট হবে না:** পপআপ আসা মাত্র মূল POS/KOT/Billing স্ক্রিন সম্পূর্ণ ক্লোজ (`closeMainWorkspace: true`) হয়ে যাবে, কিন্তু ইউজারের লোকাল SQLite / JSON ডাটাবেস **কখনোই ডিলিট হবে না (`deleteLocalData: false`)**।
4. **অ্যাপের উপরে স্থায়ী ব্যানার (Non-Closable Banner):** অ্যাপের একদম উপরে লাল রঙের একটি ব্যানার (`persistentBanner.closable: false`) স্থায়ীভাবে আটকে থাকবে। **পেমেন্ট সম্পন্ন করে ভেরিফাই না করা পর্যন্ত এই ব্যানার ও লক কোনোভাবেই সরবে না।**

---

## ১. ব্যাকএন্ডে DhroonPOS-এর তথ্য (ইতিমধ্যেই যুক্ত করা হয়েছে)

- **Product ID:** `prod_dhroonpos`
- **Slug:** `dhroonpos`
- **Packages:**
  - `pkg_dhroonpos_monthly` — Starter Cafe (`$15/mo`, 1 PC, 14d offline grace)
  - `pkg_dhroonpos_annual` — Pro Restaurant (`$149/yr`, 2 PCs, 30d offline grace)
  - `pkg_dhroonpos_life` — Lifetime Cafe Edition (`$299 once`, 2 PCs, 45d offline grace)
- **Super Admin Panel থেকে কন্ট্রোল:**
  `Super Admin` -> `Licenses & PCs` -> নিচের কার্ড **"Offline App Installations & Payment Popup Enforcement"** থেকে প্রতিটি ইন্সটল করা পিসি দেখা যাবে এবং এক ক্লিকেই **"Trigger Payment Popup (Lock)"** বা **"Unlock & Extend (+14d)"** করা যাবে।

---

## ২. মূল ব্যাকএন্ড API কনট্রাক্ট (`POST /api/v1/app-client/check`)

DhroonPOS অ্যাপ চালু হওয়ার সময় এবং ব্যাকগ্রাউন্ডে ইন্টারনেট পেলে নিচের API কল করবে:

```http
POST https://dhroon.digital/api/v1/app-client/check
Content-Type: application/json
```

**Request Body:**
```json
{
  "productId": "prod_dhroonpos",
  "machineId": "DHROONPOS-CAFE-PC-88412A",
  "deviceName": "DHAKA-ROASTERY-COUNTER-1",
  "appVersion": "1.0.0",
  "licenseKey": ""
}
```
> নোট: ইউজার পেমেন্ট করার পর যদি অ্যাপে `License Key` (যেমন `VK-DHR-2026-...`) বসিয়ে সাবমিট করে, অথবা কাস্টমার অ্যাকাউন্ট লগইন টোকেন (`Authorization: Bearer <token>`) সহ পাঠায়, তবে ব্যাকএন্ড সাথে সাথে পেমেন্ট যাচাই করে পপআপ এবং উপরের ব্যানার সরিয়ে দেবে।

**যখন লক / পেমেন্ট বাকি থাকবে (Backend Response):**
```json
{
  "productId": "prod_dhroonpos",
  "productName": "DhroonPOS",
  "machineId": "DHROONPOS-CAFE-PC-88412A",
  "status": "PAYMENT_REQUIRED",
  "lockApp": true,
  "closeMainWorkspace": true,
  "deleteLocalData": false,
  "allowedOfflineFeatures": [],
  "popup": {
    "show": true,
    "blocking": true,
    "dismissible": false,
    "title": "DhroonPOS — Payment Required",
    "message": "DhroonPOS has been locked by the backend administrator pending payment verification. Local cafe/restaurant data is preserved.",
    "ctaLabel": "Complete Payment to Unlock",
    "checkoutUrl": "https://dhroon.digital/?product=prod_dhroonpos#catalog"
  },
  "persistentBanner": {
    "show": true,
    "sticky": true,
    "closable": false,
    "severity": "CRITICAL",
    "text": "DhroonPOS is locked pending payment verification. Main app is closed — local data is preserved and not deleted. Complete payment to remove this banner."
  }
}
```

**যখন পেমেন্ট সম্পন্ন হবে (`status: "ONLINE_VALIDATED"`):**
```json
{
  "status": "ONLINE_VALIDATED",
  "lockApp": false,
  "closeMainWorkspace": false,
  "deleteLocalData": false,
  "popup": { "show": false, "blocking": false, "dismissible": true },
  "persistentBanner": { "show": false, "sticky": false, "closable": true }
}
```

---

## ৩. DhroonPOS-এ বসানোর জন্য সম্পূর্ণ কোড (React / Electron)

### ধাপ A: লোকাল সিকিউর স্টেট গার্ড (`src/licensing/dhroonposLicenseGuard.ts`)

অফলাইন অবস্থায় পিসি বন্ধ করে আবার অন করলেও যেন লক ও ব্যানার স্টেট থেকে যায় এবং কখনোই লোকাল POS ডাটাবেস ডিলিট না হয়, সেজন্য এটি ব্যবহার করুন:

```ts
export interface DhroonPosEnforcementState {
  status:
    | 'TRIAL_ACTIVE'
    | 'ONLINE_VALIDATED'
    | 'OFFLINE_GRACE_ACTIVE'
    | 'PAYMENT_REQUIRED'
    | 'GRACE_EXPIRED_REVALIDATION_REQUIRED'
    | 'FULL_LOCK';
  lockApp: boolean;
  closeMainWorkspace: boolean;
  deleteLocalData: false; // কখনোই ডাটা ডিলিট করা হবে না
  expiresAt?: string;
  trialDaysRemaining?: number;
  lastCheckedAt: string;
  lastSeenClockMs: number;
  savedLicenseKey?: string;
  popup: {
    show: boolean;
    blocking: boolean;
    dismissible: boolean;
    title: string;
    message: string;
    ctaLabel: string;
    checkoutUrl: string;
  };
  persistentBanner: {
    show: boolean;
    sticky: boolean;
    closable: boolean;
    severity: 'INFO' | 'WARNING' | 'CRITICAL';
    text: string;
  };
}

const BACKEND_BASE_URL = 'https://dhroon.digital'; // আপনার VPS ব্যাকএন্ড URL দিন
const STORAGE_KEY = 'dhroonpos_enforcement_v1';

export function getOrCreateMachineId(): string {
  // Electron হলে node-machine-id বা OS hostname + motherboard UUID ব্যবহার করুন
  const existing = localStorage.getItem('dhroonpos_machine_id');
  if (existing && /^[a-zA-Z0-9._:-]{6,128}$/.test(existing)) return existing;
  const generated = `DHROONPOS-${crypto.randomUUID().replace(/-/g, '').slice(0, 14).toUpperCase()}`;
  localStorage.setItem('dhroonpos_machine_id', generated);
  return generated;
}

export function loadCachedEnforcement(): DhroonPosEnforcementState | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as DhroonPosEnforcementState;

    // অফলাইন ক্লক-ট্যাম্পারিং প্রোটেকশন (ইউজার কম্পিউটারের ঘড়ি পিছিয়ে দিলে লক হবে)
    const now = Date.now();
    if (parsed.lastSeenClockMs && now + 5 * 60_000 < parsed.lastSeenClockMs) {
      return forceOfflineLockState(
        parsed,
        'System clock rollback detected. Connect to the internet and verify your DhroonPOS payment to unlock.'
      );
    }

    // অফলাইনে থাকা অবস্থায় ট্রায়াল বা গ্রেস তারিখ পার হলে অটো-লক
    if (
      parsed.status === 'TRIAL_ACTIVE' &&
      parsed.expiresAt &&
      now > Date.parse(parsed.expiresAt)
    ) {
      return forceOfflineLockState(
        parsed,
        'DhroonPOS trial window ended offline. Complete payment to reopen the main POS workspace. Your local cafe data is safe.'
      );
    }

    return parsed;
  } catch {
    return null;
  }
}

function forceOfflineLockState(
  prev: DhroonPosEnforcementState,
  reason: string
): DhroonPosEnforcementState {
  const locked: DhroonPosEnforcementState = {
    ...prev,
    status: 'PAYMENT_REQUIRED',
    lockApp: true,
    closeMainWorkspace: true,
    deleteLocalData: false,
    lastSeenClockMs: Math.max(Date.now(), prev.lastSeenClockMs || 0),
    popup: {
      show: true,
      blocking: true,
      dismissible: false,
      title: 'DhroonPOS — Payment Required',
      message: reason,
      ctaLabel: 'Complete Payment to Unlock',
      checkoutUrl: `${BACKEND_BASE_URL}/?product=prod_dhroonpos#catalog`,
    },
    persistentBanner: {
      show: true,
      sticky: true,
      closable: false,
      severity: 'CRITICAL',
      text: 'DhroonPOS is locked pending payment verification. Main app is closed — local data is preserved and not deleted. Complete payment to remove this banner.',
    },
  };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(locked));
  return locked;
}

export async function checkBackendEnforcement(opts?: {
  licenseKey?: string;
  authToken?: string;
  deviceName?: string;
  appVersion?: string;
}): Promise<DhroonPosEnforcementState> {
  const cached = loadCachedEnforcement();
  const machineId = getOrCreateMachineId();
  const licenseKey = opts?.licenseKey ?? cached?.savedLicenseKey ?? '';

  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (opts?.authToken) {
      headers.Authorization = `Bearer ${opts.authToken}`;
    }

    const res = await fetch(`${BACKEND_BASE_URL}/api/v1/app-client/check`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        productId: 'prod_dhroonpos',
        machineId,
        deviceName: opts?.deviceName || 'DHROONPOS-TERMINAL',
        appVersion: opts?.appVersion || '1.0.0',
        licenseKey: licenseKey || undefined,
      }),
    });

    if (!res.ok) {
      throw new Error(`Server responded ${res.status}`);
    }

    const data = await res.json();
    const nextState: DhroonPosEnforcementState = {
      status: data.status,
      lockApp: Boolean(data.lockApp),
      closeMainWorkspace: Boolean(data.closeMainWorkspace),
      deleteLocalData: false,
      expiresAt: data.expiresAt,
      trialDaysRemaining: data.trialDaysRemaining,
      lastCheckedAt: new Date().toISOString(),
      lastSeenClockMs: Date.now(),
      savedLicenseKey: !data.lockApp && licenseKey ? licenseKey : cached?.savedLicenseKey,
      popup: data.popup,
      persistentBanner: data.persistentBanner,
    };

    localStorage.setItem(STORAGE_KEY, JSON.stringify(nextState));
    return nextState;
  } catch {
    // ইন্টারনেট না থাকলে (অফলাইন): আগের ক্যাশ স্টেট অনুযায়ী চলবে বা আগে থেকে লক থাকলে লকই থাকবে
    if (cached) {
      cached.lastSeenClockMs = Math.max(Date.now(), cached.lastSeenClockMs || 0);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(cached));
      return cached;
    }

    // একেবারে প্রথমবার ইন্টারনেট ছাড়াই খুললে লোকাল ১৪ দিনের অফলাইন ট্রায়াল শুরু (ডাটা নিরাপদ)
    const fallbackTrial: DhroonPosEnforcementState = {
      status: 'TRIAL_ACTIVE',
      lockApp: false,
      closeMainWorkspace: false,
      deleteLocalData: false,
      expiresAt: new Date(Date.now() + 14 * 86400_000).toISOString(),
      trialDaysRemaining: 14,
      lastCheckedAt: new Date().toISOString(),
      lastSeenClockMs: Date.now(),
      popup: {
        show: false,
        blocking: false,
        dismissible: true,
        title: 'DhroonPOS Trial',
        message: '',
        ctaLabel: 'Upgrade',
        checkoutUrl: `${BACKEND_BASE_URL}/?product=prod_dhroonpos#catalog`,
      },
      persistentBanner: {
        show: false,
        sticky: false,
        closable: true,
        severity: 'INFO',
        text: '',
      },
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(fallbackTrial));
    return fallbackTrial;
  }
}
```

---

### ধাপ B: রুট অ্যাপ কম্পোনেন্টে পপআপ, ক্লোজ ও স্থায়ী ব্যানার (`src/components/DhroonPosShell.tsx`)

নিচের কম্পোনেন্টটি আপনার DhroonPOS অ্যাপের একদম রুট (`App.tsx`) লেভেলে বসিয়ে দিন:

- `persistentBanner.show === true` হলে **অ্যাপের উপরে স্থায়ী ব্যানার দেখাবে** — এতে কোনো Close (`X`) বাটন থাকবে না। পেমেন্ট ভেরিফাই না হওয়া পর্যন্ত এটি সরবে না।
- `closeMainWorkspace === true` হলে **আপনার মূল `<DhroonMainPosApp />` সম্পূর্ণভাবে ক্লোজ/আনমাউন্ট হয়ে যাবে** (একটিও POS বাটন বা বিলিং স্ক্রিন খোলা থাকবে না), কিন্তু **কোনো ডাটা ডিলিট ফাংশন কল করা হবে না**।
- `popup.show === true` হলে **একটি ব্লকিং পেমেন্ট পপআপ** দেখাবে যা Escape চেপে বা বাইরে ক্লিক করে বন্ধ করা যাবে না।

```tsx
import React, { useEffect, useState } from 'react';
import {
  checkBackendEnforcement,
  loadCachedEnforcement,
  type DhroonPosEnforcementState,
} from '../licensing/dhroonposLicenseGuard';

interface DhroonPosShellProps {
  children: React.ReactNode; // আপনার মূল DhroonPOS ক্যাফে/রেস্টুরেন্ট অ্যাপ
}

export const DhroonPosShell: React.FC<DhroonPosShellProps> = ({ children }) => {
  const [enforcement, setEnforcement] = useState<DhroonPosEnforcementState | null>(() =>
    loadCachedEnforcement()
  );
  const [licenseInput, setLicenseInput] = useState('');
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);

  const runCheck = async (explicitKey?: string) => {
    setChecking(true);
    setVerifyError(null);
    try {
      const result = await checkBackendEnforcement(
        explicitKey ? { licenseKey: explicitKey.trim() } : undefined
      );
      setEnforcement(result);
      if (explicitKey && result.lockApp) {
        setVerifyError(result.popup.message || 'License key invalid or payment not verified yet.');
      }
    } finally {
      setChecking(false);
    }
  };

  useEffect(() => {
    // অ্যাপ খোলার সাথে সাথে ব্যাকএন্ড চেক এবং প্রতি ২ মিনিট পরপর অনলাইন সিঙ্ক
    runCheck();
    const timer = setInterval(() => {
      if (navigator.onLine) {
        runCheck();
      }
    }, 120_000);
    const onOnline = () => runCheck();
    window.addEventListener('online', onOnline);
    return () => {
      clearInterval(timer);
      window.removeEventListener('online', onOnline);
    };
  }, []);

  const isWorkspaceClosed = Boolean(enforcement?.closeMainWorkspace || enforcement?.lockApp);
  const showBanner = Boolean(enforcement?.persistentBanner?.show);
  const showPopup = Boolean(enforcement?.popup?.show);

  return (
    <div className="min-h-screen flex flex-col bg-slate-950 text-slate-100 select-none">
      {/* ১. স্থায়ী নন-ক্লোজেবল ব্যানার: পেমেন্ট না দেওয়া পর্যন্ত কোনোভাবেই সরবে না */}
      {showBanner && enforcement && (
        <div
          role="alert"
          className="sticky top-0 z-[1000] w-full bg-red-700 text-white px-4 py-2.5 border-b border-red-900 flex items-center justify-between gap-4 shadow-md"
        >
          <div className="text-xs sm:text-sm font-semibold">
            {enforcement.persistentBanner.text}
          </div>
          <a
            href={enforcement.popup.checkoutUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="shrink-0 px-3 py-1 bg-white text-red-800 text-xs font-bold rounded hover:bg-red-50"
          >
            Pay Now
          </a>
        </div>
      )}

      {/* ২. মেইন অ্যাপ: closeMainWorkspace true হলে পুরো POS অ্যাপ ক্লোজ থাকবে, কিন্তু ডাটা ডিলিট হবে না */}
      {!isWorkspaceClosed ? (
        <main className="flex-1">{children}</main>
      ) : (
        <div className="flex-1 flex flex-col items-center justify-center p-6 text-center bg-slate-900">
          <div className="max-w-md space-y-2">
            <h1 className="text-lg font-bold text-white">DhroonPOS Workspace Closed</h1>
            <p className="text-sm text-slate-300">
              Main billing &amp; kitchen screens are closed until payment is completed. All local cafe
              orders, menu items, and receipts remain safely stored on this computer.
            </p>
          </div>
        </div>
      )}

      {/* ৩. ব্লকিং পেমেন্ট পপআপ (dismissible: false — বাইরে ক্লিক বা ESC-এ বন্ধ হবে না) */}
      {showPopup && enforcement && (
        <div
          className="fixed inset-0 z-[999] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onKeyDown={(e) => {
            if (e.key === 'Escape') e.preventDefault();
          }}
        >
          <div className="w-full max-w-md bg-white text-slate-900 rounded-xl shadow-2xl border border-slate-200 p-6 space-y-4">
            <div className="space-y-1">
              <div className="text-xs font-bold uppercase tracking-wider text-red-700">
                Action Required · Local Data Safe
              </div>
              <h2 className="text-xl font-bold text-slate-900">{enforcement.popup.title}</h2>
              <p className="text-sm text-slate-600 leading-relaxed">{enforcement.popup.message}</p>
            </div>

            <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
              আপনার রেস্টুরেন্টের কোনো ডাটা ডিলিট করা হয়নি (Local Database Intact)। পেমেন্ট করে
              লাইসেন্স ভেরিফাই করলেই সাথে সাথে আগের মতো চালু হয়ে যাবে এবং উপরের ব্যানার সরে যাবে।
            </div>

            <a
              href={enforcement.popup.checkoutUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="block w-full text-center py-2.5 px-4 bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold rounded-lg"
            >
              {enforcement.popup.ctaLabel}
            </a>

            <div className="border-t border-slate-200 pt-4 space-y-2">
              <label className="block text-xs font-medium text-slate-700">
                ইতিমধ্যে পেমেন্ট করে থাকলে License ID দিন (যেমন: VK-DHR-2026-...):
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={licenseInput}
                  onChange={(e) => setLicenseInput(e.target.value)}
                  placeholder="VK-DHR-2026-XXXX-XXXX"
                  className="flex-1 px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                />
                <button
                  type="button"
                  disabled={checking || !licenseInput.trim()}
                  onClick={() => runCheck(licenseInput)}
                  className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-semibold rounded-lg"
                >
                  {checking ? 'Checking...' : 'Verify & Unlock'}
                </button>
              </div>
              {verifyError && <p className="text-xs text-red-600">{verifyError}</p>}

              <button
                type="button"
                disabled={checking}
                onClick={() => runCheck()}
                className="w-full py-2 text-xs text-slate-600 hover:text-slate-900 underline"
              >
                {checking ? 'Checking server...' : 'Re-check Payment Status'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
```

---

## ৪. কাস্টমার লগইন ও পেমেন্টের পর স্বয়ংক্রিয় আনলক (Auth API নোট)

যদি DhroonPOS-এর ভেতর থেকেই ইউজারকে আপনার পোর্টাল অ্যাকাউন্টে লগইন করাতে চান:
- **Login Endpoint:** `POST /api/v1/auth/login`
- **Body ফিল্ডের নাম অবশ্যই `"identifier"` দিন** (ইমেইল বা মোবাইল নম্বরের জন্য, `"email"` নয়):
  ```json
  {
    "identifier": "owner@cafe.com",
    "password": "user-password"
  }
  ```
- প্রাপ্ত `token` ব্যবহার করে `POST /api/v1/app-client/check` কল করলে (`Authorization: Bearer <token>`) ইউজারের পেইড লাইসেন্স অটোমেটিক শনাক্ত হয়ে `lockApp: false`, `closeMainWorkspace: false`, `popup.show: false` এবং `persistentBanner.show: false` রিটার্ন করবে।
