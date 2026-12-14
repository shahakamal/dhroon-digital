# Dhroon Digital — ইন্ডিভিজুয়াল অ্যাপ কানেকশন ও পেমেন্ট (টাকা নেওয়ার) সম্পূর্ণ গাইড

এই ডকুমেন্টে আপনার **ইন্ডিভিজুয়াল অ্যাপ** (যেমন: `DhroonPOS`, `Vektor Ledger`, বা যেকোনো Desktop/Electron/C#/Python/Web অ্যাপ) কীভাবে এই ব্যাকএন্ডের সাথে কানেক্ট করবেন, কাস্টমারের কাছ থেকে কীভাবে টাকা নেবেন, টাকা পাওয়ার পর অটো/ম্যানুয়াল লাইসেন্স কীভাবে চালু হবে, এবং অ্যাপের ভেতরে অফলাইন গ্রেস ও আপডেট কীভাবে কাজ করবে — তার **ধাপে ধাপে পূর্ণাঙ্গ নির্দেশনা** দেওয়া হয়েছে।

> **কোড কোথায় বসাবেন?** নিচের `licenseClient.ts` কোডটি আপনার **ডেস্কটপ অ্যাপ প্রজেক্টে** (`src/services/licenseClient.ts` বা Electron Main/Service ফাইলে) বসাবেন। এই ওয়েব প্ল্যাটফর্মের সার্ভারে আলাদা কোনো লাইসেন্স কোড যোগ করতে হবে না—শুধু `.env`-এ পেমেন্ট/SMS কী সেট করবেন।

---

## ১. পুরো সিস্টেম কীভাবে কাজ করে (Architecture Overview)

আপনার ব্যাকএন্ড দুটি প্রধান অংশে কাজ করে:
1. **পাবলিক স্টোর ও কাস্টমার API (`https://dhroon.digital`)**:
   - কাস্টমার রেজিস্ট্রেশন, লগইন, প্রোমো কোড যাচাই, অর্ডার ও পেমেন্ট সাবমিট, ডিভাইস অ্যাক্টিভেশন, অনলাইন লাইসেন্স চেক, এবং ইনস্টলার ডাউনলোড।
2. **সুপার অ্যাডমিন প্যানেল (`https://superadmin.dhroon.digital` অথবা `/superadmin`)**:
   - আপনি এখান থেকে প্রোডাক্ট ও প্যাকেজ বানাবেন, ইনস্টলার আপলোড করবেন, ব্যাংক/বিকাশ পেমেন্ট অ্যাপ্রুভ করবেন, রিফান্ড/সাপোর্ট/লাইসেন্স কন্ট্রোল করবেন এবং অডিট লগ দেখবেন।

### আপনার ইন্ডিভিজুয়াল অ্যাপের ফ্লো:
```text
[1. কাস্টমার অ্যাপ/ওয়েবসাইটে অ্যাকাউন্ট খোলে বা লগইন করে]
        │
        ▼
[2. প্যাকেজ সিলেক্ট করে টাকা দেয় (Bank/bKash Manual অথবা Gateway)]
        │
        ▼
[3. পেমেন্ট কনফার্ম হলে সার্ভার অটোমেটিক License ID তৈরি করে]
        │
        ▼
[4. অ্যাপ চালু হলে ইউজার Login করে -> এই PC-টি Activate করে]
        │
        ▼
[5. প্রতিবার অ্যাপ চালু হলে Validate-Online কল করে + Offline Grace ক্যাশ সেভ রাখে]
```

---

## ২. এই ব্যাকএন্ডের মাধ্যমে টাকা নেবেন কীভাবে? (Payment Collection Guide)

এই ব্যাকএন্ডে টাকা নেওয়ার জন্য **Dhroon PayLedger অটো MFS ভেরিফিকেশন** এবং **ম্যানুয়াল ব্যাংক/মোবাইল ট্রান্সফার** — উভয়ই আগে থেকেই তৈরি ও চালু আছে (`POST /api/v1/orders`):

### পদ্ধতি ক: ম্যানুয়াল ব্যাংক / বিকাশ / নগদ ট্রান্সফার (`MANUAL_BANK`)
1. কাস্টমার আপনার কনফিগার করা ব্যাংক অ্যাকাউন্ট বা বিকাশ/নগদ নম্বরে টাকা পাঠাবে।
2. চেকআউট (বা অ্যাপের পেমেন্ট স্ক্রিন) থেকে `paymentMethod: "MANUAL_BANK"` এবং `bankReference: "<TrxID বা ব্যাংক রেফারেন্স>"` দিয়ে অর্ডার সাবমিট করবে।
3. সার্ভার অর্ডারটিকে `PENDING_VERIFICATION` হিসেবে সেভ করবে (এখনো লাইসেন্স অ্যাক্টিভ হয়নি)।
4. আপনি **Super Admin → Orders & Billing** ট্যাবে টাকা এসেছে কিনা দেখে **"Approve"** করলে সাথে সাথেই `VK-...` লাইসেন্স `ACTIVE` হয়ে যাবে।

### পদ্ধতি খ: Dhroon PayLedger অটো MFS পেমেন্ট (`PAYLEDGER` / `DIRECT_MERCHANT`) — *লাইভ সার্ভার-ভেরিফাইড*
1. কাস্টমার চেকআউটে `PAYLEDGER` বা `DIRECT_MERCHANT` ও MFS প্রোভাইডার (`BKASH`, `NAGAD`, `ROCKET`, `UPAY`) সিলেক্ট করে অর্ডার তৈরি করলে সার্ভার অর্ডারটিকে `PENDING_VERIFICATION` অবস্থায় রেখে **Dhroon PayLedger** থেকে ইনভয়েস ও রিসিভিং নম্বর নিয়ে আসে (এখনো লাইসেন্স ইস্যু হয় না)।
2. কাস্টমার টাকা পাঠিয়ে `POST /api/v1/orders/:orderId/payledger-submit`-এ প্রেরকের মোবাইল নম্বর ও `TrxID` সাবমিট করলে বা Android SMS রিডার সিঙ্ক হয়ে `POST /api/v1/webhooks/payledger` ওয়েবহুকে (HMAC সিগনেচার যাচাইসহ) `invoice.paid` পৌঁছালে অর্ডার অটোমেটিক `CONFIRMED` হয় এবং `VK-...` লাইসেন্স ইস্যু হয়।
3. অ্যাপ বা ফ্রন্টএন্ড `GET /api/v1/orders/:orderId/payledger-status` দিয়ে পেমেন্ট ও লাইসেন্স স্টেটাস পোল করতে পারে, এবং প্রয়োজন হলে **Super Admin → Orders & Billing** থেকে ম্যানুয়াল Approve/Reject করা যায়।
4. **অ্যাপে টাকা নেওয়ার সবচেয়ে সহজ উপায় (Recommended UX):**
   - ডেস্কটপ অ্যাপের ভেতরে **"Buy / Renew License"** বাটনে ক্লিক করলে ইউজারের ব্রাউজারে আপনার স্টোরফ্রন্ট (`https://dhroon.digital`) খুলে দিন। পেমেন্ট কনফার্ম হলে ইউজার অ্যাপে **"I Have Paid — Re-check Now"** বাটনে ক্লিক করলেই অ্যাক্টিভ লাইসেন্স আনলক হয়ে যাবে।

### পদ্ধতি গ: কারেন্সি, প্রোমো কোড ও VAT/Tax
- ব্যাকএন্ড **BDT (`৳`)** (প্রাথমিক ডিফল্ট কারেন্সি) এবং **USDT** — এই ২টি কারেন্সি সাপোর্ট করে (`src/utils/currency.ts`)।
- অর্ডার করার সময় `displayCurrency: "BDT"` বা `"USDT"` পাঠালে সার্ভার সবসময় আসল মূল্যের ওপর ভিত্তি করে ট্যাক্স/ডিসকাউন্ট হিসাব করে `displayTotal` ও `displayRateUsed` অর্ডারে সংরক্ষণ করে। প্রতারণা এড়াতে দাম সবসময় সার্ভারে হিসাব হয় — ক্লায়েন্ট থেকে পাঠানো কোনো দাম সার্ভার গ্রহণ করে না।

---

## ৩. অ্যাপ তৈরি ও সুপার অ্যাডমিনে প্রথম সেটআপ

অ্যাপে কোড বসানোর আগে সুপার অ্যাডমিন প্যানেলে নিজের প্রোডাক্ট তৈরি করে নিন:
1. ব্রাউজারে `https://<YOUR_DOMAIN>/superadmin` (বা লোকাল প্রিভিউতে `/superadmin`) ওপেন করে সাইন-ইন করুন।
2. **Software & Releases** ট্যাবে যান।
3. **"+ New Software Product"**-এ ক্লিক করে আপনার অ্যাপের নাম (যেমন `DhroonPOS`), ক্যাটাগরি, ট্রায়াল দিন, ও প্যাকেজ প্রাইস (USD-তে, যা BDT-তে অটো কনভার্ট হবে) দিন এবং `.exe` / `.msi` / `.zip` ফাইলটি অ্যাটাচ করুন।
4. সেভ করার পর আপনার প্রোডাক্টের **`product.id`** (যেমন `prod_...`) এবং প্রতিটি প্যাকেজের **`pkg.id`** তৈরি হবে। আপনার ইন্ডিভিজুয়াল অ্যাপের কনফিগ ফাইলে এই `APP_PRODUCT_ID` লিখে রাখুন।

---

## ৪. ব্যাকএন্ড API রেফারেন্স (অ্যাপে ইমপ্লিমেন্ট করার জন্য)

সকল প্রটেক্টেড API-তে হেডার হিসেবে পাঠাতে হবে:
```http
Authorization: Bearer <BEARER_TOKEN>
Content-Type: application/json
```

### ধাপ ১: ক্যাটালগ, ভার্সন ও প্রাইসিং আনা (Public)
- **Endpoint:** `GET /api/v1/public/bootstrap`
- **কাজ:** অ্যাপের প্রোডাক্ট প্যাকেজ, সর্বশেষ ভার্সন (`latestVersion`), নূন্যতম সমর্থিত ভার্সন (`minimumSupportedVersion`), এবং ইনস্টলার `installerSha256` চেকসাম পাওয়া যায়।

### ধাপ ২: কাস্টমার রেজিস্ট্রেশন ও লগইন
- **রেজিস্ট্রেশন:** `POST /api/v1/auth/register`
  ```json
  {
    "fullName": "Rahim Uddin",
    "email": "rahim@shop.com",
    "mobile": "+8801711000000",
    "password": "StrongPassword123",
    "accountType": "INDIVIDUAL",
    "clientType": "DESKTOP_APP"
  }
  ```
  *(কোম্পানি অ্যাকাউন্ট হলে `"accountType": "ORGANIZATION"` এবং `"organizationName": "Rahim Traders Ltd"` পাঠাবেন।)*
- **লগইন:** `POST /api/v1/auth/login`
  > ⚠️ **গুরুত্বপূর্ণ:** এই এন্ডপয়েন্টে ফিল্ডের নাম `"email"` নয়, **`"identifier"`** (ইমেইল অথবা মোবাইল নম্বর), আর ডেস্কটপ অ্যাপের জন্য **`"clientType": "DESKTOP_APP"`** পাঠালে ৩০ দিনের রিভোকেবল টোকেন পাবেন।
  ```json
  {
    "identifier": "rahim@shop.com",
    "password": "StrongPassword123",
    "clientType": "DESKTOP_APP"
  }
  ```
  **Response (`200`):**
  ```json
  {
    "token": "<BEARER_TOKEN>",
    "user": {
      "id": "usr_...",
      "fullName": "Rahim Uddin",
      "email": "rahim@shop.com",
      "role": "CUSTOMER",
      "accountType": "INDIVIDUAL"
    }
  }
  ```
- **লগআউট:** `POST /api/v1/auth/logout` (অ্যাকাউন্ট সাইন-আউট করলে টোকেন সার্ভারে রিভোক হয়ে যাবে)।

### ধাপ ৩: প্রোমো কোড চেক ও অর্ডার তৈরি (টাকা জমা ও সাবস্ক্রিপশন কেনা)
- **প্রোমো কোড যাচাই:** `POST /api/v1/coupons/validate`
  ```json
  { "code": "VEKTOR10" }
  ```
- **অর্ডার সাবমিট:** `POST /api/v1/orders`
  ```json
  {
    "items": [
      { "productId": "prod_ledger", "packageId": "pkg_ledger_std" }
    ],
    "paymentMethod": "MANUAL_BANK",
    "bankReference": "BKASH-TRX-9A8B7C6D",
    "couponCode": "VEKTOR10",
    "displayCurrency": "BDT",
    "idempotencyKey": "ord-req-20261129-001"
  }
  ```
  - `idempotencyKey` পাঠালে ইন্টারনেট স্লো হয়ে ডাবল ক্লিক পড়লেও একই অর্ডার দুইবার তৈরি হবে না!
  - `MANUAL_BANK` হলে অর্ডার স্ট্যাটাস হবে `PENDING_VERIFICATION`। অ্যাডমিন অ্যাপ্রুভ করার পর কাস্টমারের লাইসেন্স চালু হবে।

### ধাপ ৪: ইউজারের লাইসেন্স তালিকা আনা
- **Endpoint:** `GET /api/v1/portal/overview`
- **Response থেকে যা নেবেন:**
  - `licenses`: এখানে আপনার `APP_PRODUCT_ID` অনুযায়ী লাইসেন্স ফিল্টার করুন (`l.productId === APP_PRODUCT_ID && l.status === 'ACTIVE'`)।
  - প্রতিটি লাইসেন্সে থাকবে: `id` (যেমন `lic_...`), `readableLicenseId` (যেমন `VK-LDG-2026-8812`), `deviceLimit`, `devices[]`, `offlineGraceDays`, `status`।

### ধাপ ৫: এই পিসি / ডিভাইসটি অ্যাক্টিভেট করা
- **Endpoint:** `POST /api/v1/licenses/:licenseId/activate-device`
  ```json
  {
    "deviceName": "COUNTER-PC-01",
    "osVersion": "Windows 11 Pro 24H2"
  }
  ```
- **Error `409` হলে:** ডিভাইস লিমিট পূর্ণ (`Active devices >= deviceLimit`)। ইউজারকে অ্যাপ থেকে পুরোনো পিসি সিলেক্ট করে রিপ্লেস করার অপশন দিন:
  - `POST /api/v1/licenses/:licenseId/replace-device`
    ```json
    {
      "oldDeviceId": "dev_old_id",
      "newDeviceName": "NEW-COUNTER-PC",
      "osVersion": "Windows 11 Pro 24H2"
    }
    ```

### ধাপ ৬: অ্যাপ চালু হলে অনলাইন লাইসেন্স ভ্যালিডেশন ও অফলাইন গ্রেস
- **Endpoint:** `POST /api/v1/licenses/:licenseId/validate-online`
- **Body:** `{}`
- **সার্ভার রেসপন্স (`validationResult`) অনুযায়ী অ্যাপের আচরণ:**
  1. `"ONLINE_VALIDATED"`:
     - লাইসেন্স বৈধ! লোকাল এনক্রিপ্টেড ফাইলে `validatedAt`, `graceLimitDays`, `allowedOfflineFeatures`, এবং `lastSeenTimestamp` সেভ করে পূর্ণ অ্যাপ আনলক করুন।
  2. `"OFFLINE_GRACE_ACTIVE"`:
     - অফলাইন মোড চালু। নির্ধারিত ফিচার চালু রাখুন।
  3. `"GRACE_EXPIRED_REVALIDATION_REQUIRED"`:
     - অফলাইন গ্রেস পিরিয়ড শেষ। নতুন বিলিং/এন্ট্রি লক করে ইউজারকে অনলাইনে ভ্যালিডেট করতে বলুন।
  4. `"FULL_LOCK"`:
     - লাইসেন্স সাসপেন্ড/রিভোকড/এক্সপায়ার্ড। অ্যাপ লক মোডে যাবে।
     - **⚠️ অত্যন্ত জরুরি:** অ্যাপ লক হলেও **কখনোই ইউজারের লোকাল SQLite বা বিজনেস ডেটা মুছবেন না** — অন্তত Read-only বা Backup Export করার সুযোগ রাখবেন।

### ধাপ ৭: অটো-আপডেট ও SHA-256 চেকসাম যাচাই
1. `GET /api/v1/public/bootstrap` থেকে নিজের প্রোডাক্টের `latestVersion` ও `installerSha256` নিন।
2. অ্যাপের বর্তমান ভার্সনের চেয়ে `latestVersion` বড় হলে ইউজারকে আপডেটের নোটিশ দেখান।
3. `GET /api/v1/public/products/:productId/download` থেকে ফাইল ডাউনলোড করুন।
4. ডাউনলোড করা ফাইলের SHA-256 হ্যাশ মিলিয়ে দেখুন (`computedSha256 === product.installerSha256`)। না মিললে ফাইল রান করবেন না!

---

## ৫. রেডি-টু-ইউজ কোড উদাহরণ (কপি করে অ্যাপে বসান)

### উদাহরণ ১: Electron / Node.js / Tauri / TypeScript অ্যাপের জন্য (`licenseClient.ts`)

```ts
import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';

const API_BASE = 'https://dhroon.digital'; // লোকাল টেস্টের জন্য 'http://localhost:3000'
const PRODUCT_ID = 'prod_ledger'; // আপনার প্রোডাক্টের আসল ID দিন

interface OfflineCache {
  licenseId: string;
  readableLicenseId: string;
  validatedAt: string;
  graceLimitDays: number;
  lastSeenTimestamp: number;
  allowedOfflineFeatures: string[];
  signature: string;
}

const CACHE_SECRET = 'CHANGE_THIS_TO_APP_SPECIFIC_SECRET_OR_DPAPI';

function signCache(data: Omit<OfflineCache, 'signature'>): string {
  return crypto.createHmac('sha256', CACHE_SECRET).update(JSON.stringify(data)).digest('hex');
}

export class VektorAppClient {
  private token: string | null = null;
  private cachePath: string;

  constructor(appDataDir: string) {
    this.cachePath = path.join(appDataDir, 'license-cache.json');
  }

  private async request<T>(endpoint: string, options: { method?: string; body?: unknown } = {}): Promise<T> {
    const res = await fetch(`${API_BASE}${endpoint}`, {
      method: options.method ?? 'GET',
      headers: {
        'Content-Type': 'application/json',
        ...(this.token ? { Authorization: `Bearer ${this.token}` } : {}),
      },
      body: options.body ? JSON.stringify(options.body) : undefined,
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    return data as T;
  }

  // ১. লগইন করুন (identifier হলো email বা mobile; clientType: DESKTOP_APP দিলে 30 দিনের টোকেন দেবে)
  async login(identifier: string, password: string) {
    const res = await this.request<{ token: string; user: { id: string; fullName: string } }>(
      '/api/v1/auth/login',
      { method: 'POST', body: { identifier, password, clientType: 'DESKTOP_APP' } },
    );
    this.token = res.token;
    return res;
  }

  // ১.খ) সহজ এক-কল ট্রায়াল ও লাইসেন্স এনফোর্সমেন্ট চেক (/api/v1/app-client/check)
  async checkAppAccess(machineId: string, appVersion = '1.0.0', licenseKey?: string) {
    return this.request<{
      unlocked: boolean;
      status: string;
      lockApp: boolean;
      trialDaysRemaining?: number;
      popup: { show: boolean; title: string; message: string; checkoutUrl: string };
    }>('/api/v1/app-client/check', {
      method: 'POST',
      body: {
        productId: PRODUCT_ID,
        machineId,
        deviceName: os.hostname().toUpperCase(),
        appVersion,
        osVersion: `${os.type()} ${os.release()}`,
        ...(licenseKey ? { licenseKey } : {}),
      },
    });
  }

  // ২. টাকা পাঠানোর অর্ডার সাবমিট করুন (যেমন bKash/Bank রেফারেন্স দিয়ে)
  async submitManualPaymentOrder(packageId: string, bankReference: string, couponCode?: string) {
    return this.request('/api/v1/orders', {
      method: 'POST',
      body: {
        items: [{ productId: PRODUCT_ID, packageId }],
        paymentMethod: 'MANUAL_BANK',
        bankReference,
        couponCode,
        displayCurrency: 'BDT',
        idempotencyKey: crypto.randomUUID(),
      },
    });
  }

  // ৩. এই প্রোডাক্টের অ্যাক্টিভ লাইসেন্স খুঁজুন এবং এই পিসি অ্যাক্টিভেট + ভ্যালিডেট করুন
  async activateAndValidateThisPc() {
    const overview = await this.request<{
      licenses: Array<{
        id: string;
        readableLicenseId: string;
        productId: string;
        status: string;
        devices: Array<{ id: string; deviceName: string; status: string }>;
      }>;
    }>('/api/v1/portal/overview');

    const license = overview.licenses.find((l) => l.productId === PRODUCT_ID && l.status === 'ACTIVE');
    if (!license) {
      throw new Error('কোনো অ্যাক্টিভ লাইসেন্স পাওয়া যায়নি। পেমেন্ট কনফার্ম হওয়ার পর আবার চেষ্টা করুন।');
    }

    const hostname = os.hostname().toUpperCase();
    const alreadyBound = license.devices.some((d) => d.status === 'ACTIVE' && d.deviceName === hostname);

    if (!alreadyBound) {
      await this.request(`/api/v1/licenses/${license.id}/activate-device`, {
        method: 'POST',
        body: { deviceName: hostname, osVersion: `${os.type()} ${os.release()}` },
      });
    }

    const val = await this.request<{
      validationResult: string;
      validatedAt: string;
      graceLimitDays: number;
      allowedOfflineFeatures: string[];
      reason: string;
    }>(`/api/v1/licenses/${license.id}/validate-online`, {
      method: 'POST',
      body: {},
    });

    if (val.validationResult === 'ONLINE_VALIDATED') {
      const base = {
        licenseId: license.id,
        readableLicenseId: license.readableLicenseId,
        validatedAt: val.validatedAt,
        graceLimitDays: val.graceLimitDays,
        lastSeenTimestamp: Date.now(),
        allowedOfflineFeatures: val.allowedOfflineFeatures,
      };
      const signed: OfflineCache = { ...base, signature: signCache(base) };
      fs.writeFileSync(this.cachePath, JSON.stringify(signed), 'utf8');
    }

    return val;
  }

  // ৪. ইন্টারনেট না থাকলে অফলাইন গ্রেস যাচাই করুন (Clock Tampering চেকসহ)
  checkOfflineGrace(): { allowed: boolean; reason: string; features: string[] } {
    if (!fs.existsSync(this.cachePath)) {
      return { allowed: false, reason: 'অনলাইন অ্যাক্টিভেশন প্রয়োজন।', features: [] };
    }
    const raw = JSON.parse(fs.readFileSync(this.cachePath, 'utf8')) as OfflineCache;
    const { signature, ...rest } = raw;
    if (signCache(rest) !== signature) {
      return { allowed: false, reason: 'লাইসেন্স ক্যাশ টেম্পার্ড হয়েছে। অনলাইন চেক করুন।', features: [] };
    }

    const now = Date.now();
    // ঘড়ি পেছানো হলে অফলাইন বন্ধ করে অনলাইন চেক চাইবে
    if (now + 60_000 < raw.lastSeenTimestamp) {
      return { allowed: false, reason: 'সিস্টেম ঘড়ি পরিবর্তিত হয়েছে। অনলাইন ভ্যালিডেশন করুন।', features: [] };
    }

    const elapsedDays = (now - new Date(raw.validatedAt).getTime()) / 86_400_000;
    if (elapsedDays > raw.graceLimitDays) {
      return { allowed: false, reason: `${raw.graceLimitDays} দিনের অফলাইন গ্রেস শেষ। ইন্টারনেটে কানেক্ট করুন।`, features: [] };
    }

    // lastSeenTimestamp আপডেট করে রাখুন
    const updated = { ...rest, lastSeenTimestamp: now };
    fs.writeFileSync(this.cachePath, JSON.stringify({ ...updated, signature: signCache(updated) }), 'utf8');

    return { allowed: true, reason: 'OFFLINE_GRACE_ACTIVE', features: raw.allowedOfflineFeatures };
  }
}
```

### উদাহরণ ২: C# (.NET / WinForms / WPF) অ্যাপের জন্য সংক্ষিপ্ত কোড

```csharp
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;

public class VektorLicenseService
{
    private readonly HttpClient _http = new() { BaseAddress = new Uri("https://dhroon.digital") };

    public async Task<string> LoginAsync(string identifier, string password)
    {
        var res = await _http.PostAsJsonAsync("/api/v1/auth/login", new { identifier, password });
        res.EnsureSuccessStatusCode();
        using var doc = JsonDocument.Parse(await res.Content.ReadAsStringAsync());
        var token = doc.RootElement.GetProperty("token").GetString()!;
        _http.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);
        return token;
    }

    public async Task<bool> ValidateOnlineAsync(string licenseId)
    {
        var res = await _http.PostAsJsonAsync($"/api/v1/licenses/{licenseId}/validate-online", new { });
        res.EnsureSuccessStatusCode();
        using var doc = JsonDocument.Parse(await res.Content.ReadAsStringAsync());
        return doc.RootElement.GetProperty("validationResult").GetString() == "ONLINE_VALIDATED";
    }
}
```

---

## ৬. VPS প্রোডাকশন ডিপ্লয়মেন্ট ও সিকিউরিটি চেকলিস্ট

1. **সার্ভার এনভায়রনমেন্ট (`.env`):**
   - `NODE_ENV=production`
   - `SESSION_SECRET=<অন্তত ৬৪ ক্যারেক্টারের র‍্যান্ডম কী>`
   - `SUPER_ADMIN_PASSCODE=<শক্তিশালী পাসওয়ার্ড>`
   - `PRIMARY_DOMAIN=dhroon.digital`
   - `SUPER_ADMIN_DOMAIN=superadmin.dhroon.digital`
   - `PAYLEDGER_BASE_URL=https://payment.dhroon.xyz`
   - `PAYLEDGER_API_KEY=pl_live_...` এবং `PAYLEDGER_WEBHOOK_SECRET=whsec_...`
   - `SMS_GATEWAY_URL=https://smsgateway.dhroon.xyz` এবং `SMS_GATEWAY_API_KEY=sms_live_...` (রিয়েল SIM SMS OTP পাঠাতে; বিস্তারিত দেখুন `05_SIM_SMS_GATEWAY_INTEGRATION_GUIDE.txt`)
2. **বিল্ড ও সার্ভার চালু:**
   - `npm run build` চালান (এতে অপ্টিমাইজড React বান্ডেল ও WebP ইমেজ `dist/` ফোল্ডারে তৈরি হবে)।
   - `npm start` (বা `pm2 start "npx tsx server.ts" --name vektor-platform`) দিয়ে পোর্ট `3000`-এ ব্যাকএন্ড চালান।
3. **HTTPS ও Nginx রিভার্স প্রক্সি:**
   - সবসময় HTTPS (`Let's Encrypt Certbot`) ব্যবহার করুন — কারণ আপনার ডেস্কটপ অ্যাপ থেকে পাঠানো পাসওয়ার্ড ও Bearer Token কেবল HTTPS-এই এনক্রিপ্টেড থাকবে।
   - Nginx-এ আপনার মূল ডোমেইন ও `superadmin.` সাবডোমেইন দুটোই `http://127.0.0.1:3000`-এ প্রক্সি করুন এবং `client_max_body_size 25m;` রাখুন (যাতে চাঙ্কড ইনস্টলার আপলোড নির্বিঘ্নে কাজ করে)।
4. **ডাটা ব্যাকআপ:**
   - সার্ভারের `data/platform-state.json` এবং `data/installers/` ফোল্ডার দুটি নিয়মিত ব্যাকআপ রাখুন অথবা **Super Admin → Security & Audit → Backups** থেকে অটো ব্যাকআপ এক্সপোর্ট করুন।
