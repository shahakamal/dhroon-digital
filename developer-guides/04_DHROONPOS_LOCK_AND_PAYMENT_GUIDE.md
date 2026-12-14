# DhroonPOS — Account-Gated Access, Anti-Bypass 14-Day Trial & Offline Payment Lock Guide

এই গাইডটি আপনার **DhroonPOS (ক্যাফে ও রেস্টুরেন্ট)** অফলাইন ডেস্কটপ অ্যাপের জন্য সম্পূর্ণ ও সুরক্ষিত ইন্টিগ্রেশন ব্লুপ্রিন্ট।

### কোন কোড কোথায় বসাবেন (File Placement Map — DhroonPOS প্রজেক্টে)
নিচের কোডগুলো **Dhroon Digital ওয়েবসাইটে নয়**, বরং আপনার **DhroonPOS (Electron + React)** অ্যাপ প্রজেক্টে যোগ করবেন:
1. **`electron/licensingBridge.ts`** তৈরি করুন (নিচের **ধাপ ৪**) → এরপর আপনার **`electron/main.ts`**-এ `app.whenReady()`-এর ভেতরে `registerDhroonLicensingIpc()` কল করুন।
2. **`electron/preload.ts`**-এ `contextBridge.exposeInMainWorld('dhroonLicensing', { ... })` দিয়ে নিচের ৪টি IPC চ্যানেল (`dhroon:get-machine-id`, `dhroon:get-device-meta`, `dhroon:read-secure-state`, `dhroon:write-secure-state`) এক্সপোজ করুন।
3. **`src/licensing/dhroonposLicenseGuard.ts`** তৈরি করুন (নিচের **ধাপ ৫**) — অন্য নতুন অ্যাপ হলে এখানে `prod_dhroonpos`-এর জায়গায় নিজের Product ID/Slug বসাবেন।
4. **`src/components/DhroonPosShell.tsx`** তৈরি করুন (নিচের **ধাপ ৬**) → এরপর আপনার **`src/App.tsx`**-এ মূল POS অ্যাপটিকে `<DhroonPosShell><YourMainPosApp /></DhroonPosShell>` দিয়ে মুড়ে দিন।

---

### নিরাপত্তা ও লাইসেন্স নিয়মসমূহ
1. **অ্যাকাউন্ট ছাড়া কোনো এক্সেস নয় (Strict Account Gate):** ইউজার যদি `dhroon.digital`-এ অ্যাকাউন্ট খুলে লগইন না করে (বা বৈধ পেইড `VK-...` License ID না দেয়), তবে DhroonPOS শুরু থেকেই **Fail-Closed লক (`unlocked: false`, `accountRequired: true`, `lockApp: true`)** থাকবে।
2. **অ্যাকাউন্ট + পিসি প্রতি ১ বার ১৪ দিনের ট্রায়াল (Anti-Bypass):**
   - `dhroon.digital` অ্যাকাউন্টে সাইন-ইন করলে ব্যাকএন্ড ১ বারের জন্য **১৪ দিনের ফ্রি ট্রায়াল (`TRIAL_ACTIVE`)** দেবে।
   - একই পিসিতে (`machineId`) নতুন ফেইক অ্যাকাউন্ট/ইমেইল খুললেও ট্রায়াল পাওয়া যাবে না।
   - একই অ্যাকাউন্ট দিয়ে পিসির আইডি বদলালেও ১৪ দিন রিসেট হবে না।
3. **১৪ দিন পর অটো-লক ও রিমোট পপআপ:** ট্রায়াল শেষ হলে অথবা **Super Admin Panel** থেকে `Trigger Payment Popup (Lock)` চাপলে মেইন POS স্ক্রিন ক্লোজ (`closeMainWorkspace: true`) হবে, নন-ক্লোজেবল ব্যানার আটকে থাকবে, কিন্তু **কখনোই লোকাল SQLite / JSON ডাটা ডিলিট হবে না (`deleteLocalData: false`)**।
4. **ডেক্সটপ টোকেন সিকিউরিটি:** Login/Register-এ `"clientType": "DESKTOP_APP"` পাঠালে কাস্টমারের জন্য **৩০ দিনের রিভোকেবল (Revocable) টোকেন** ইস্যু হয়—যাতে ট্রায়াল বা সাবস্ক্রিপশন চলাকালে ৮ ঘণ্টা পরপর লগইন না চায় (Customer Portal থেকে যেকোনো সময় সেশন রিভোক করা যাবে)।

---

## ১. ব্যাকএন্ড তথ্য (`dhroon.digital`)

- **Base URL:** `https://dhroon.digital`
- **Product ID:** `prod_dhroonpos`
- **Packages:**
  - `pkg_dhroonpos_monthly` — Starter Cafe (`$15/mo`, 1 PC, 14d offline grace)
  - `pkg_dhroonpos_annual` — Pro Restaurant (`$149/yr`, 2 PCs, 30d offline grace)
  - `pkg_dhroonpos_life` — Lifetime Cafe Edition (`$299 once`, 2 PCs, 45d offline grace)

---

## ২. মূল ব্যাকএন্ড API কনট্রাক্ট (`POST /api/v1/app-client/check`)

```http
POST https://dhroon.digital/api/v1/app-client/check
Content-Type: application/json
Authorization: Bearer <customer_jwt_token>   (ট্রায়াল ও অ্যাকাউন্ট লাইসেন্সের জন্য বাধ্যতামূলক)
```

**Request Body:**
```json
{
  "productId": "prod_dhroonpos",
  "machineId": "SHA256_HARDWARE_FINGERPRINT",
  "deviceName": "DHAKA-ROASTERY-COUNTER-1",
  "appVersion": "1.0.0",
  "osVersion": "Windows 11 Pro",
  "licenseKey": ""
}
```

### ব্যাকএন্ড রেসপন্স উদাহরণসমূহ

**১) অ্যাকাউন্ট ছাড়া খুললে (Hard Lock — `accountRequired: true`):**
```json
{
  "unlocked": false,
  "accountRequired": true,
  "sessionExpired": false,
  "licenseKey": null,
  "licenseId": null,
  "productId": "prod_dhroonpos",
  "productName": "DhroonPOS",
  "machineId": "SHA256_HARDWARE_FINGERPRINT",
  "serverTime": "2026-11-30T10:00:00.000Z",
  "entitlementToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkFQUF9FTlRJVExFTUVOVCJ9...",
  "status": "PAYMENT_REQUIRED",
  "lockApp": true,
  "closeMainWorkspace": true,
  "deleteLocalData": false,
  "allowedOfflineFeatures": [],
  "popup": {
    "show": true,
    "blocking": true,
    "dismissible": false,
    "title": "Dhroon Digital Account Required",
    "message": "A verified dhroon.digital account is required before opening DhroonPOS. Create a free account or sign in to start your 1-time 14-day trial.",
    "ctaLabel": "Create Account / Sign In",
    "checkoutUrl": "https://dhroon.digital/?product=prod_dhroonpos#catalog"
  },
  "persistentBanner": {
    "show": true,
    "sticky": true,
    "closable": false,
    "severity": "CRITICAL",
    "text": "DhroonPOS is locked until you sign in with a dhroon.digital account. Create an account to start your 14-day trial, or complete payment to unlock."
  }
}
```

**২) অ্যাকাউন্ট লগইনের পর ১৪ দিনের ট্রায়াল (`TRIAL_ACTIVE`):**
```json
{
  "unlocked": true,
  "accountRequired": false,
  "status": "TRIAL_ACTIVE",
  "trialDaysRemaining": 14,
  "expiresAt": "2026-12-14T10:00:00.000Z",
  "serverTime": "2026-11-30T10:00:00.000Z",
  "entitlementToken": "...",
  "lockApp": false,
  "closeMainWorkspace": false,
  "deleteLocalData": false,
  "popup": { "show": false, "blocking": false, "dismissible": true },
  "persistentBanner": { "show": false, "sticky": false, "closable": true }
}
```

**৩) পেমেন্ট ও লাইসেন্স যাচাইয়ের পর (`ONLINE_VALIDATED`):**
```json
{
  "unlocked": true,
  "accountRequired": false,
  "licenseKey": "VK-DHR-2026-XXXX-XXXX",
  "licenseId": "lic_...",
  "activeDevices": 1,
  "deviceLimit": 2,
  "graceLimitDays": 30,
  "serverTime": "2026-11-30T10:00:00.000Z",
  "entitlementToken": "...",
  "status": "ONLINE_VALIDATED",
  "lockApp": false,
  "closeMainWorkspace": false,
  "deleteLocalData": false,
  "popup": { "show": false, "blocking": false, "dismissible": true },
  "persistentBanner": { "show": false, "sticky": false, "closable": true }
}
```

---

## ৩. কাস্টমার সাইন-ইন ও অ্যাকাউন্ট রেজিস্ট্রেশন API (App-এর ভেতর থেকে)

DhroonPOS-এর লক স্ক্রিন থেকেই ইউজার সরাসরি অ্যাকাউন্ট খুলতে বা সাইন-ইন করতে পারবে:

- **নতুন অ্যাকাউন্ট খোলা (`POST /api/v1/auth/register`):**
```json
{
  "fullName": "Cafe Owner Name",
  "email": "owner@cafe.com",
  "mobile": "+88017XXXXXXXX",
  "password": "StrongPassword123",
  "accountType": "INDIVIDUAL",
  "clientType": "DESKTOP_APP"
}
```
- **বিদ্যমান অ্যাকাউন্টে লগইন (`POST /api/v1/auth/login`):**
  > **গুরুত্বপূর্ণ:** Login-এ `"email"` নয়, অবশ্যই **`"identifier"`** ফিল্ড ব্যবহার করবেন (ইমেইল বা মোবাইল নম্বরের জন্য)।
```json
{
  "identifier": "owner@cafe.com",
  "password": "StrongPassword123",
  "clientType": "DESKTOP_APP"
}
```
দুটি API থেকেই `{ "token": "<jwt>", "user": { ... } }` পাওয়া যাবে।

---

## ৪. Electron-এ হার্ডওয়্যার `machineId` ও এনক্রিপ্টেড স্টোরেজ (Anti-Crack)

**সতর্কতা:** সাধারণ ব্রাউজার `localStorage`-এ র‍্যান্ডম UUID বা প্লেন JSON রাখলে ইউজার DevTools বা ফাইল এডিট করে ট্রায়াল/লক বাইপাস করতে পারবে। তাই Electron Main Process-এ OS-লেভেল DPAPI/Keychain এনক্রিপশন ও প্রকৃত হার্ডওয়্যার ফিঙ্গারপ্রিন্ট ব্যবহার করুন (`electron/licensingBridge.ts`):

```ts
import crypto from 'crypto';
import { execSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { app, ipcMain, safeStorage } from 'electron';

const STATE_FILE = () => path.join(app.getPath('userData'), 'dhroonpos-license.dat');

function readHardwareMachineId(): string {
  try {
    let raw = '';
    if (process.platform === 'win32') {
      const guid = execSync(
        'reg query "HKEY_LOCAL_MACHINE\\SOFTWARE\\Microsoft\\Cryptography" /v MachineGuid',
        { encoding: 'utf8' }
      );
      const board = execSync('wmic baseboard get serialnumber', { encoding: 'utf8' });
      raw = `${guid}|${board}|${os.arch()}`;
    } else if (process.platform === 'darwin') {
      raw = execSync('ioreg -rd1 -c IOPlatformExpertDevice | grep IOPlatformUUID', { encoding: 'utf8' });
    } else {
      raw = fs.readFileSync('/etc/machine-id', 'utf8');
    }
    const digest = crypto.createHash('sha256').update(raw.trim()).digest('hex').slice(0, 24).toUpperCase();
    return `DHR-${digest}`;
  } catch {
    const fallback = `${os.hostname()}|${os.platform()}|${os.arch()}|${os.cpus()[0]?.model || 'cpu'}`;
    return `DHR-${crypto.createHash('sha256').update(fallback).digest('hex').slice(0, 24).toUpperCase()}`;
  }
}

export function registerDhroonLicensingIpc() {
  ipcMain.handle('dhroon:get-machine-id', () => readHardwareMachineId());
  ipcMain.handle('dhroon:get-device-meta', () => ({
    deviceName: os.hostname(),
    osVersion: `${os.type()} ${os.release()}`,
  }));

  ipcMain.handle('dhroon:read-secure-state', () => {
    try {
      const file = STATE_FILE();
      if (!fs.existsSync(file)) return null;
      const buf = fs.readFileSync(file);
      const json = safeStorage.isEncryptionAvailable()
        ? safeStorage.decryptString(buf)
        : buf.toString('utf8');
      return JSON.parse(json);
    } catch {
      return null; // কেউ ফাইল এডিট/করাপ্ট করলে null রিটার্ন করে অটো-লক হবে
    }
  });

  ipcMain.handle('dhroon:write-secure-state', (_e, payload: unknown) => {
    const json = JSON.stringify(payload);
    const out = safeStorage.isEncryptionAvailable()
      ? safeStorage.encryptString(json)
      : Buffer.from(json, 'utf8');
    fs.writeFileSync(STATE_FILE(), out);
    return true;
  });
}
```

---

## ৫. ক্লায়েন্ট লাইসেন্স গার্ড (`src/licensing/dhroonposLicenseGuard.ts`)

নিচের কোডটি **Fail-Closed**, ঘড়ি পেছনে নেওয়া শনাক্ত করে (`lastSeenClockMs` ও `serverTime`), ট্রায়াল + পেইড গ্রেস মেয়াদ চেক করে এবং কখনোই `deleteLocalData` পরিবর্তন করে না:

```ts
export interface DhroonPosEnforcementState {
  unlocked: boolean;
  accountRequired?: boolean;
  sessionExpired?: boolean;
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
  graceLimitDays?: number;
  lastCheckedAt: string;
  lastServerTimeMs: number;
  lastSeenClockMs: number;
  entitlementToken?: string;
  authToken?: string;
  accountEmail?: string;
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

const BACKEND_BASE_URL = 'https://dhroon.digital';

interface SecureBridge {
  getMachineId(): Promise<string>;
  getDeviceMeta(): Promise<{ deviceName: string; osVersion: string }>;
  readSecureState(): Promise<DhroonPosEnforcementState | null>;
  writeSecureState(state: DhroonPosEnforcementState): Promise<boolean>;
}

// Electron preload-এ window.dhroonLicensing এক্সপোজ করুন; ওয়েব টেস্টের fallback এখানে রয়েছে
function getBridge(): SecureBridge {
  const w = window as unknown as { dhroonLicensing?: SecureBridge };
  if (w.dhroonLicensing) return w.dhroonLicensing;
  return {
    async getMachineId() {
      const existing = localStorage.getItem('dhroonpos_machine_id');
      if (existing) return existing;
      const id = `WEB-${crypto.randomUUID().replace(/-/g, '').slice(0, 16).toUpperCase()}`;
      localStorage.setItem('dhroonpos_machine_id', id);
      return id;
    },
    async getDeviceMeta() {
      return { deviceName: 'POS-TERMINAL', osVersion: navigator.platform || 'Desktop' };
    },
    async readSecureState() {
      try {
        const raw = localStorage.getItem('dhroonpos_enforcement_v2');
        return raw ? JSON.parse(raw) : null;
      } catch {
        return null;
      }
    },
    async writeSecureState(state) {
      localStorage.setItem('dhroonpos_enforcement_v2', JSON.stringify(state));
      return true;
    },
  };
}

export function buildLockedState(
  reason: string,
  opts?: { accountRequired?: boolean; title?: string; prev?: DhroonPosEnforcementState | null }
): DhroonPosEnforcementState {
  const prev = opts?.prev;
  const now = Date.now();
  return {
    unlocked: false,
    accountRequired: Boolean(opts?.accountRequired),
    status: 'PAYMENT_REQUIRED',
    lockApp: true,
    closeMainWorkspace: true,
    deleteLocalData: false,
    lastCheckedAt: prev?.lastCheckedAt || new Date(now).toISOString(),
    lastServerTimeMs: prev?.lastServerTimeMs || now,
    lastSeenClockMs: Math.max(now, prev?.lastSeenClockMs || 0),
    authToken: prev?.authToken,
    accountEmail: prev?.accountEmail,
    savedLicenseKey: prev?.savedLicenseKey,
    popup: {
      show: true,
      blocking: true,
      dismissible: false,
      title: opts?.title || (opts?.accountRequired ? 'Dhroon Digital Account Required' : 'DhroonPOS — Payment Required'),
      message: reason,
      ctaLabel: opts?.accountRequired ? 'Create Account / Sign In' : 'Complete Payment to Unlock',
      checkoutUrl: `${BACKEND_BASE_URL}/?product=prod_dhroonpos#catalog`,
    },
    persistentBanner: {
      show: true,
      sticky: true,
      closable: false,
      severity: 'CRITICAL',
      text: opts?.accountRequired
        ? 'DhroonPOS is locked until you sign in with a dhroon.digital account or enter a valid License ID.'
        : 'DhroonPOS is locked pending payment verification. Main app is closed — local data is preserved.',
    },
  };
}

export async function loadSecureEnforcement(): Promise<DhroonPosEnforcementState> {
  const bridge = getBridge();
  const parsed = await bridge.readSecureState();
  if (!parsed) {
    return buildLockedState(
      'Sign in with your dhroon.digital account to start your 1-time 14-day free trial, or enter a License ID.',
      { accountRequired: true }
    );
  }

  const now = Date.now();
  // ১. ক্লক-রোলব্যাক শনাক্তকরণ (পিসির ঘড়ি ৫ মিনিটের বেশি পেছনে নিলেই অটো-লক)
  const highWatermark = Math.max(parsed.lastSeenClockMs || 0, parsed.lastServerTimeMs || 0);
  if (highWatermark && now + 5 * 60_000 < highWatermark) {
    const locked = buildLockedState(
      'System clock rollback detected. Connect to the internet to verify your account/license.',
      { prev: parsed }
    );
    await bridge.writeSecureState(locked);
    return locked;
  }

  // ২. ট্রায়াল বা সাবস্ক্রিপশনের মেয়াদ শেষ হলে অফলাইনেও অটো-লক
  if (parsed.expiresAt && now > Date.parse(parsed.expiresAt)) {
    const locked = buildLockedState(
      parsed.status === 'TRIAL_ACTIVE'
        ? 'Your 14-day free trial has ended. Complete payment to reopen DhroonPOS. Your local data is intact.'
        : 'Your license period has expired. Renew online to unlock DhroonPOS.',
      { prev: parsed }
    );
    await bridge.writeSecureState(locked);
    return locked;
  }

  // ৩. পেইড লাইসেন্সের অফলাইন গ্রেস-ডেইজ শেষ হলে পুনরায় অনলাইন ভ্যালিডেশন বাধ্যতামূলক
  if (parsed.status === 'ONLINE_VALIDATED' && parsed.graceLimitDays) {
    const lastSync = Date.parse(parsed.lastCheckedAt || '') || parsed.lastServerTimeMs || now;
    if (now - lastSync > parsed.graceLimitDays * 86400_000) {
      const locked = buildLockedState(
        `Offline grace limit (${parsed.graceLimitDays} days) exceeded. Connect to the internet to revalidate.`,
        { prev: parsed }
      );
      await bridge.writeSecureState(locked);
      return locked;
    }
  }

  if (parsed.unlocked && !parsed.entitlementToken) {
    return buildLockedState('Missing signed server entitlement. Please re-verify online.', {
      accountRequired: !parsed.authToken,
      prev: parsed,
    });
  }

  return parsed;
}

export async function loginOrRegisterDesktopAccount(params: {
  mode: 'LOGIN' | 'REGISTER';
  fullName?: string;
  emailOrMobile: string;
  mobile?: string;
  password: string;
}): Promise<{ token: string; email: string }> {
  const endpoint = params.mode === 'REGISTER' ? '/api/v1/auth/register' : '/api/v1/auth/login';
  const payload =
    params.mode === 'REGISTER'
      ? {
          fullName: params.fullName,
          email: params.emailOrMobile,
          mobile: params.mobile,
          password: params.password,
          accountType: 'INDIVIDUAL',
          clientType: 'DESKTOP_APP',
        }
      : {
          identifier: params.emailOrMobile,
          password: params.password,
          clientType: 'DESKTOP_APP',
        };

  const res = await fetch(`${BACKEND_BASE_URL}${endpoint}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok || !data.token) {
    throw new Error(data.error || 'Authentication failed.');
  }
  return { token: data.token, email: data.user?.email || params.emailOrMobile };
}

export async function checkBackendEnforcement(opts?: {
  licenseKey?: string;
  authToken?: string;
  accountEmail?: string;
}): Promise<DhroonPosEnforcementState> {
  const bridge = getBridge();
  const cached = await loadSecureEnforcement();
  const machineId = await bridge.getMachineId();
  const meta = await bridge.getDeviceMeta();

  const authToken = opts?.authToken ?? cached.authToken;
  const licenseKey = opts?.licenseKey ?? cached.savedLicenseKey ?? '';

  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (authToken) headers.Authorization = `Bearer ${authToken}`;

    const res = await fetch(`${BACKEND_BASE_URL}/api/v1/app-client/check`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        productId: 'prod_dhroonpos',
        machineId,
        deviceName: meta.deviceName,
        osVersion: meta.osVersion,
        appVersion: '1.0.0',
        licenseKey: licenseKey || undefined,
      }),
    });

    if (!res.ok) throw new Error(`Server responded ${res.status}`);
    const data = await res.json();
    const serverMs = data.serverTime ? Date.parse(data.serverTime) : Date.now();
    const validAuthToken = data.sessionExpired ? undefined : authToken;

    const nextState: DhroonPosEnforcementState = {
      unlocked: Boolean(data.unlocked) && !Boolean(data.lockApp),
      accountRequired: Boolean(data.accountRequired),
      sessionExpired: Boolean(data.sessionExpired),
      status: data.status,
      lockApp: Boolean(data.lockApp),
      closeMainWorkspace: Boolean(data.closeMainWorkspace),
      deleteLocalData: false,
      expiresAt: data.expiresAt,
      trialDaysRemaining: data.trialDaysRemaining,
      graceLimitDays: data.graceLimitDays,
      lastCheckedAt: new Date().toISOString(),
      lastServerTimeMs: Number.isFinite(serverMs) ? serverMs : Date.now(),
      lastSeenClockMs: Math.max(Date.now(), Number.isFinite(serverMs) ? serverMs : 0),
      entitlementToken: data.entitlementToken,
      authToken: validAuthToken,
      accountEmail: validAuthToken ? (opts?.accountEmail ?? cached.accountEmail) : undefined,
      savedLicenseKey: !data.lockApp && (data.licenseKey || licenseKey) ? (data.licenseKey || licenseKey) : cached.savedLicenseKey,
      popup: data.popup,
      persistentBanner: data.persistentBanner,
    };

    await bridge.writeSecureState(nextState);
    return nextState;
  } catch {
    // ইন্টারনেট না থাকলে কেবল আগে থেকে ভেরিফাইড এনক্রিপ্টেড স্টেট থাকলেই চলবে; নতুবা Fail-Closed লক!
    if (cached.unlocked && cached.entitlementToken) {
      cached.lastSeenClockMs = Math.max(Date.now(), cached.lastSeenClockMs || 0);
      await bridge.writeSecureState(cached);
      return cached;
    }
    return cached;
  }
}
```

---

## ৬. রুট অ্যাপ কম্পোনেন্ট (`src/components/DhroonPosShell.tsx`)

এখানে **Fail-Closed Startup** (`!enforcement || ...`) এবং ব্লকিং পপআপের ভেতরেই **Sign In / Create Account / License Key** অপশন দেওয়া আছে:

```tsx
import React, { useEffect, useState } from 'react';
import {
  checkBackendEnforcement,
  loadSecureEnforcement,
  loginOrRegisterDesktopAccount,
  type DhroonPosEnforcementState,
} from '../licensing/dhroonposLicenseGuard';

export const DhroonPosShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [enforcement, setEnforcement] = useState<DhroonPosEnforcementState | null>(null);
  const [tab, setTab] = useState<'SIGN_IN' | 'SIGN_UP' | 'LICENSE'>('SIGN_IN');
  const [fullName, setFullName] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [mobile, setMobile] = useState('');
  const [password, setPassword] = useState('');
  const [licenseInput, setLicenseInput] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const syncWithBackend = async (opts?: { licenseKey?: string; authToken?: string; accountEmail?: string }) => {
    setBusy(true);
    setErrorMsg(null);
    try {
      const next = await checkBackendEnforcement(opts);
      setEnforcement(next);
      if (next.lockApp && (opts?.licenseKey || opts?.authToken)) {
        setErrorMsg(next.popup.message);
      }
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    (async () => {
      const initial = await loadSecureEnforcement();
      setEnforcement(initial);
      if (initial.accountRequired) setTab('SIGN_IN');
      await syncWithBackend();
    })();

    const timer = setInterval(() => {
      if (navigator.onLine) syncWithBackend();
    }, 120_000);
    const onOnline = () => syncWithBackend();
    window.addEventListener('online', onOnline);
    return () => {
      clearInterval(timer);
      window.removeEventListener('online', onOnline);
    };
  }, []);

  const handleAccountSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg(null);
    try {
      const auth = await loginOrRegisterDesktopAccount({
        mode: tab === 'SIGN_UP' ? 'REGISTER' : 'LOGIN',
        fullName,
        emailOrMobile: identifier,
        mobile,
        password,
      });
      await syncWithBackend({ authToken: auth.token, accountEmail: auth.email });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to sign in.');
      setBusy(false);
    }
  };

  // STRICT FAIL-CLOSED: enforcement লোড না হওয়া পর্যন্ত বা lockApp থাকলে মেইন POS কখনোই ওপেন হবে না!
  const isWorkspaceClosed = !enforcement || !enforcement.unlocked || enforcement.closeMainWorkspace || enforcement.lockApp;
  const showBanner = Boolean(enforcement?.persistentBanner?.show);
  const showPopup = Boolean(enforcement?.popup?.show);

  return (
    <div className="min-h-screen flex flex-col bg-slate-950 text-slate-100 select-none">
      {showBanner && enforcement && (
        <div role="alert" className="sticky top-0 z-[1000] w-full bg-red-700 text-white px-4 py-2.5 border-b border-red-900 flex items-center justify-between gap-4">
          <div className="text-xs sm:text-sm font-semibold">{enforcement.persistentBanner.text}</div>
          <a href={enforcement.popup.checkoutUrl} target="_blank" rel="noopener noreferrer" className="shrink-0 px-3 py-1 bg-white text-red-800 text-xs font-bold rounded">
            Pay Now
          </a>
        </div>
      )}

      {!isWorkspaceClosed ? (
        <main className="flex-1">{children}</main>
      ) : (
        <div className="flex-1 flex items-center justify-center p-6 text-center bg-slate-900">
          <div className="max-w-md space-y-2">
            <h1 className="text-lg font-bold text-white">DhroonPOS Locked</h1>
            <p className="text-sm text-slate-300">
              {enforcement
                ? 'Main POS workspace is closed pending account verification or payment. All local cafe data remains safe.'
                : 'Verifying Dhroon Digital license & account status...'}
            </p>
          </div>
        </div>
      )}

      {showPopup && enforcement && (
        <div
          className="fixed inset-0 z-[999] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onKeyDown={(e) => { if (e.key === 'Escape') e.preventDefault(); }}
        >
          <div className="w-full max-w-md bg-white text-slate-900 rounded-xl shadow-2xl border border-slate-200 p-6 space-y-4">
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-red-700">Account & License Enforcement</div>
              <h2 className="text-xl font-bold text-slate-900">{enforcement.popup.title}</h2>
              <p className="text-sm text-slate-600 mt-1">{enforcement.popup.message}</p>
            </div>

            <div className="flex gap-1 bg-slate-100 p-1 rounded-lg text-xs font-semibold">
              <button type="button" onClick={() => setTab('SIGN_IN')} className={`flex-1 py-1.5 rounded ${tab === 'SIGN_IN' ? 'bg-white shadow text-slate-900' : 'text-slate-600'}`}>Sign In</button>
              <button type="button" onClick={() => setTab('SIGN_UP')} className={`flex-1 py-1.5 rounded ${tab === 'SIGN_UP' ? 'bg-white shadow text-slate-900' : 'text-slate-600'}`}>Create Account</button>
              <button type="button" onClick={() => setTab('LICENSE')} className={`flex-1 py-1.5 rounded ${tab === 'LICENSE' ? 'bg-white shadow text-slate-900' : 'text-slate-600'}`}>License Key</button>
            </div>

            {tab !== 'LICENSE' ? (
              <form onSubmit={handleAccountSubmit} className="space-y-2.5">
                {tab === 'SIGN_UP' && (
                  <>
                    <input type="text" required placeholder="Full Name / Cafe Name" value={fullName} onChange={(e) => setFullName(e.target.value)} className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg" />
                    <input type="text" required placeholder="Mobile (+8801...)" value={mobile} onChange={(e) => setMobile(e.target.value)} className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg" />
                  </>
                )}
                <input type="text" required placeholder={tab === 'SIGN_UP' ? 'Email Address' : 'Email or Mobile'} value={identifier} onChange={(e) => setIdentifier(e.target.value)} className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg" />
                <input type="password" required minLength={8} placeholder="Password (min 8 chars)" value={password} onChange={(e) => setPassword(e.target.value)} className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg" />
                <button type="submit" disabled={busy} className="w-full py-2.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg disabled:opacity-50">
                  {busy ? 'Verifying...' : tab === 'SIGN_UP' ? 'Create Account & Start 14-Day Trial' : 'Sign In & Check Access'}
                </button>
              </form>
            ) : (
              <div className="space-y-2">
                <input type="text" value={licenseInput} onChange={(e) => setLicenseInput(e.target.value)} placeholder="VK-DHR-2026-XXXX-XXXX" className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg" />
                <button type="button" disabled={busy || !licenseInput.trim()} onClick={() => syncWithBackend({ licenseKey: licenseInput.trim() })} className="w-full py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold rounded-lg disabled:opacity-50">
                  {busy ? 'Verifying...' : 'Verify License & Unlock'}
                </button>
              </div>
            )}

            {errorMsg && <p className="text-xs text-red-600">{errorMsg}</p>}

            <div className="border-t border-slate-200 pt-3 flex items-center justify-between text-xs">
              <a href={enforcement.popup.checkoutUrl} target="_blank" rel="noopener noreferrer" className="text-slate-900 font-semibold underline">
                Buy Paid License on dhroon.digital
              </a>
              <button type="button" disabled={busy} onClick={() => syncWithBackend()} className="text-slate-600 hover:text-slate-900 underline">
                Re-check Status
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
```
