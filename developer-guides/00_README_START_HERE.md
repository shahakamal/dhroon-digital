# Dhroon Digital — Developer Guides & Integration Index

এই ফোল্ডারে নতুন সফটওয়্যার তৈরি, **Dhroon Digital**-এর লাইসেন্সিং/ট্রায়াল/পেমেন্ট সিস্টেমের সাথে কানেক্ট করা, **কোন কোড কোথায় বসাবেন** এবং অ্যাপ প্যাকেজ করে **Super Admin**-এ আপলোড করার সব গাইড সুন্দরভাবে সাজিয়ে রাখা হয়েছে।

---

## ১. ফোল্ডারের ফাইলগুলোর তালিকা (ক্রম অনুযায়ী)

| ক্রম | ফাইল | কখন ব্যবহার করবেন |
|---|---|---|
| `00` | `00_README_START_HERE.md` *(এই ফাইল)* | কোন গাইড পড়বেন, কোন কোড কোথায় যোগ করবেন ও টেকনোলজি-ভিত্তিক রোডম্যাপ। |
| `01` | `01_DEVELOPER_LICENSE_PROMPT_AND_GUIDE.txt` | **শুরু করার সেরা ফাইল:** নতুন সফটওয়্যার বানানোর সময় ডেভেলপার বা AI টুলকে (Cursor / Claude / ChatGPT / Gemini) দেওয়ার জন্য কপি-পেস্ট প্রম্পট (`PART 1`) ও Full API Spec (`PART 2`)। |
| `02` | `02_APP_UPLOAD_AND_INTEGRATION_GUIDE.txt` | অ্যাপ বিল্ড করে ইনস্টলার (`.exe` / `.msi` / `.zip`, সর্বোচ্চ **10 GB**) বানানো, SHA-256 অটো-আপডেট যাচাই এবং Super Admin প্যানেলে আপলোড করার গাইড। |
| `03` | `03_INDIVIDUAL_APP_BACKEND_AND_PAYMENT_GUIDE.md` | পুরো ব্যাকএন্ড আর্কিটেকচার, পেমেন্ট নেওয়ার পদ্ধতি (`MANUAL_BANK` / `PAYLEDGER` MFS), Node/C# কোড উদাহরণ ও VPS সেটআপ। |
| `04` | `04_DHROONPOS_LOCK_AND_PAYMENT_GUIDE.md` | অ্যাকাউন্ট-গেটেড অ্যাক্সেস, অ্যান্টি-বাইপাস ১৪ দিনের ট্রায়াল ও অফলাইন লক ব্লুপ্রিন্ট (Electron + React-এর সম্পূর্ণ কপি-পেস্ট কোডসহ)। |
| `05` | `05_SIM_SMS_GATEWAY_INTEGRATION_GUIDE.txt` | **SIM SMS Gateway (`https://smsgateway.dhroon.xyz`)** সংযোগ, মোবাইল OTP ডেলিভারি, বাল্ক SMS এবং ওয়েবহুক ইন্টিগ্রেশন গাইড। |

---

## ২. কোন কোড কোথায় ও কীভাবে যোগ করবেন? (Exact Code Placement Map)

### ক) Dhroon Digital ওয়েব প্ল্যাটফর্মের সার্ভারে (এই প্রজেক্ট)
এই ওয়েবসাইট ও ব্যাকএন্ডে **নতুন কোনো লাইসেন্স কোড লিখতে হবে না**—সব API (`/api/v1/app-client/check`, `/api/v1/auth/*`, `/api/v1/orders`, `/api/v1/webhooks/payledger`, `/api/v1/public/products/:id/download`) **আগে থেকেই তৈরি আছে**। শুধু সার্ভারের **`.env`** ফাইলে নিচের মানগুলো বসালেই হবে (রেফারেন্স: `.env.example`):
- ডোমেইন সেটিং: `PRIMARY_DOMAIN`, `SUPER_ADMIN_DOMAIN`
- অটো MFS পেমেন্ট (PayLedger): `PAYLEDGER_BASE_URL`, `PAYLEDGER_API_KEY`, `PAYLEDGER_WEBHOOK_SECRET`
- রিয়েল SIM SMS OTP: `SMS_GATEWAY_URL`, `SMS_GATEWAY_API_KEY`, `SMS_SENDER_ID`

### খ) আপনার নতুন ডেস্কটপ অ্যাপ প্রজেক্টে (যে কোডগুলো যোগ করতে হবে)
আপনার আলাদা ডেস্কটপ সফটওয়্যারের সোর্স কোডে নিচের **৪টি অংশ** যোগ করবেন (সম্পূর্ণ কোড আছে `04_DHROONPOS_LOCK_AND_PAYMENT_GUIDE.md` এবং `03_INDIVIDUAL_APP_BACKEND_AND_PAYMENT_GUIDE.md`-এ):

1. **হার্ডওয়্যার `machineId` ও এনক্রিপ্টেড লোকাল ক্যাশ (Main Process / Native Layer):**
   - **Electron হলে:** `electron/licensingBridge.ts` তৈরি করে `main.ts`-এ `registerDhroonLicensingIpc()` কল করুন এবং `preload.ts`-এ `window.dhroonLicensing` এক্সপোজ করুন।
   - **কাজ:** পিসির `MachineGuid` + Motherboard Serial → SHA-256 দিয়ে স্থায়ী `machineId` তৈরি ও `safeStorage`/DPAPI দিয়ে লাইসেন্স ক্যাশ এনক্রিপ্ট করে রাখা।
2. **লাইসেন্স গার্ড ও API সার্ভিস:**
   - **কোথায়:** `src/licensing/dhroonposLicenseGuard.ts` (বা `03`-এর `licenseClient.ts`)।
   - **কাজ:** `POST /api/v1/auth/login` (সাথে `"clientType": "DESKTOP_APP"`) এবং `POST /api/v1/app-client/check` কল করে `unlocked`, `TRIAL_ACTIVE`, `ONLINE_VALIDATED` যাচাই করা ও Clock Rollback চেক রাখা।
3. **রুট অ্যাপ লক শেল (Startup Gate & Popup):**
   - **কোথায়:** `src/components/DhroonPosShell.tsx` তৈরি করে আপনার অ্যাপের `src/App.tsx`-এ মূল অ্যাপকে `<DhroonPosShell><YourApp /></DhroonPosShell>` দিয়ে মুড়ে দিন।
   - **কাজ:** `unlocked !== true` বা `lockApp === true` হলে মেইন ওয়ার্কস্পেস বন্ধ রাখা (`closeMainWorkspace: true`), কখনোই লোকাল ডাটা ডিলিট না করা (`deleteLocalData: false`), এবং পপআপে Sign In / Register / License Key / Pay Now দেখানো।
4. **অটো-আপডেট ও SHA-256 যাচাই:**
   - **কোথায়:** অ্যাপ স্টার্টআপ বা "Check for Updates" হ্যান্ডলারে।
   - **কাজ:** `GET /api/v1/public/bootstrap` থেকে `latestVersion` ও `installerSha256` মিলিয়ে `GET /api/v1/public/products/{id}/download` থেকে ডাউনলোড ও SHA-256 যাচাই করে আপডেট করা।

---

## ৩. কোন টেকনোলজির জন্য লাইসেন্স চেক ও ক্যাশ কোথায় রাখবেন?

| সফটওয়্যারের ধরন | লাইসেন্স চেক কোথায় রাখবেন | অফলাইন ক্যাশ ও `machineId` কীভাবে রাখবেন |
|---|---|---|
| **Electron (JS/TS/React/Vue)** | **Electron Main Process (Node.js)**-এ (রেন্ডারার UI-তে নয়)। | OS `MachineGuid`/হার্ডওয়্যার হ্যাশ + **Electron `safeStorage`** বা AES-256 এনক্রিপ্টেড ফাইল। |
| **Tauri (Rust + Web)** | **Rust ব্যাকএন্ডে** (`reqwest` দিয়ে API কল)। | OS Keyring / AES এনক্রিপ্টেড লোকাল ফাইল, ফ্রন্টএন্ড শুধু লক/আনলক স্টেট নেবে। |
| **C# / .NET (WPF / WinForms)** | অ্যাপ স্টার্টআপ (`Program.cs` / `MainWindow`)। | Windows Registry `MachineGuid` + **Windows DPAPI (`ProtectedData`)** দিয়ে `AppData`-তে সংরক্ষণ। |
| **Python (PyQt / Tkinter)** | মেইন এনট্রিপয়েন্ট (`httpx` / `requests`)। | `cryptography` (Fernet/AES) + `keyring`, এবং PyInstaller/Nuitka দিয়ে `.exe`/`.zip` বিল্ড। |
| **Web App / SaaS (Node/PHP/Python)** | অ্যাপের **নিজস্ব ব্যাকএন্ড সার্ভার** থেকে API কল করে যাচাই করবেন (ব্রাউজার থেকে নয়)। | সার্ভার সেশন বা ডেটাবেস-নির্ভর এনটাইটেলমেন্ট ক্যাশ। |

---

## ৪. নতুন সফটওয়্যার যোগ করার ৫ মিনিটের ধাপ

1. **Super Admin প্যানেলে যান:** ওয়েবসাইটের ফুটারে `superadmin.dhroon.digital` লিংক বা `/superadmin` রুটে লগইন করুন।
2. **প্রোডাক্ট ও প্যাকেজ বানান:** **Software & Releases** ট্যাব → **New Software Product** চাপুন, নাম/ক্যাটাগরি/ভার্সন/ট্রায়াল দিন ও প্যাকেজের দাম দিয়ে সেভ করুন।
3. **ID / Slug কপি করুন:** ওই প্রোডাক্ট কার্ডের নামের নিচে থাকা **`ID:`** বা **`Slug:`** বাটনে ক্লিক করে কপি করুন।
4. **কোড বা প্রম্পটে বসান:** `01_DEVELOPER_LICENSE_PROMPT_AND_GUIDE.txt`-এর `PART 1`-এ `<PUT_PRODUCT_ID_OR_SLUG_HERE>` জায়গায় ID/Slug বসিয়ে ডেভেলপার/AI-কে দিন (অথবা `04`-এর কোডে বসান)।
5. **ইনস্টলার আপলোড করুন:** বিল্ড করা `.exe` / `.msi` / `.zip` ফাইল (সর্বোচ্চ **10 GB**) ওই কার্ডের **Upload App File** দিয়ে আপলোড করলেই লাইভ ডাউনলোড ও লাইসেন্সিং চালু হয়ে যাবে।
