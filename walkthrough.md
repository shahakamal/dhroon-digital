# Security Summary

**Reviewed Files**: 14
**Issues Resolved**: 8

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Cross-Tenant License Validation | `server.ts` | 1632 | `POST /api/v1/licenses/:id/validate-online` checked whether a license existed without verifying that the signed-in user or active organization owned it, allowing any signed-in customer to inspect or refresh another tenant's license. | High | Fixed | Enforced tenant ownership and active organization membership (`hasActiveOrgAccess`) before reading or updating the license, and bounded simulated offline days. |
| Cross-Order & Duplicate Refund Bypass | `server.ts` | 1426 | `POST /api/v1/refunds` allowed refund claims without verifying that the order was `CONFIRMED`, that the user owned both the order and subscription, or that the subscription actually belonged to that order's line items. | High | Fixed | Verified ownership of both the order and subscription, required `CONFIRMED` order status, validated that the subscription matches an item in that order, and blocked duplicate open requests. |
| Revoked Session Token Persistence | `server.ts` | 83 | Terminating a session in Customer Portal or signing out only removed the UI entry or cleared client memory; previously issued bearer tokens remained valid until expiry. | High | Fixed | Added a persisted `revokedSessionIds` revocation list checked inside `requireAuth`, wired `POST /api/v1/auth/logout`, and recorded terminated session IDs on `DELETE /api/v1/portal/sessions/:sessionId`. |
| Suspended Org Member Access | `server.ts` | 1107 | Suspended or removed organization members whose user records still carried `organizationId` could continue reading org records or mutating org structure, seats, licenses, and subscriptions. | High | Fixed | Added `hasActiveOrgAccess(org, user)` to reject `SUSPENDED` and `REMOVED` organization members across `/api/v1/portal/overview`, `/api/v1/orders`, `/api/v1/subscriptions/*`, `/api/v1/licenses/*`, and all `/api/v1/organizations/:id/*` endpoints. |
| Staff Admin Status Check on Session Refresh | `server.ts` | 1055 | `GET /api/v1/auth/me` returned hardcoded master admin permissions for any `SUPER_ADMIN` token without checking whether a delegated staff admin account had been suspended or deleted. | Medium | Fixed | Resolved the active admin actor via `resolveAdminActor(req)` and returned `403` when a staff admin account is suspended or no longer present. |
| Mass Assignment & Unvalidated Request Fields | `server.ts` | 2268 | Notification preferences and maintenance settings accepted raw request body spreads, while several auth, organization, ticket, and catalog endpoints lacked strict string/enum/bounds checks. | Medium | Fixed | Replaced object spreads with explicit boolean/field whitelisting, added strict string type guards, enum allowlists, and numeric bounds across routes. |
| Internal Storage Metadata Exposure | `server.ts` | 103 | Public bootstrap and customer portal responses included internal server filenames (`installerStoredName`) and uploader emails (`installerUploadedBy`). | Low | Fixed | Added `sanitizePublicProduct` and `sanitizePublicRelease` helpers to strip internal storage filenames and uploader metadata from non-admin payloads. |
| Missing Rate Limiting, Headers & Error Guard | `server.ts` | 137 | Auth/recovery endpoints had no per-IP request throttling, downloaded binaries lacked `Content-Security-Policy: sandbox`, and malformed JSON errors could fall back to default Express output. | Medium | Fixed | Added `authRateLimiter` and `publicActionRateLimiter`, disabled `x-powered-by`, added `X-Content-Type-Options: nosniff` / `Referrer-Policy` / `Permissions-Policy` / download sandbox headers, and added a global JSON/API error handler. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| Password Hashing & Token Signing | `server/store.ts` | Passwords use per-user salted `scrypt` hashes with timing-safe comparison; auth tokens use HMAC-SHA256 with `timingSafeEqual` verification. |
| Client Auth Token Storage | `src/App.tsx` | Auth tokens are held strictly in React memory (`useState`), never persisted in `localStorage` or `sessionStorage`, and cleared + server-revoked on sign-out. |
| Super Admin Credential Configuration | `.env.example` | Production `SUPER_ADMIN_PASSCODE`, `SUPER_ADMIN_MFA_CODE`, and `SESSION_SECRET` are declared in `.env.example` for server environment injection, with first-run credential claim fallback for preview use. |
| Binary Upload & Download Confinement | `server.ts` | Uploaded installer paths are confined via `path.basename` and `path.resolve` prefix checks inside `data/installers`, enforced against an extension allowlist and 250 MB size limit. |
| Cross-Site Scripting & CSV Injection | `src/components/SuperAdminPanel.tsx` | All UI views use safe React JSX bindings with zero raw HTML sinks, and exported CSV cells neutralize leading formula characters (`=`, `+`, `-`, `@`). |
| Tamper-Evident Audit Chain | `server/store.ts` | Every privileged state change appends a sequential SHA-256 hash-chained audit record verifiable by Super Admin. |
| Server-Authoritative Pricing & Currencies | `server.ts` | Order subtotals, coupon discounts, VAT/Tax, and optional converted display totals are computed strictly on the server from canonical USD package pricing. |
| Package Dependencies | `package.json` | Verified via `bun audit` across 300 installed packages with zero known dependency vulnerabilities. |

---

## PoC Verification

### Cross-Tenant License Validation Bypass

#### Summary
| Field | Value |
|---|---|
| Issue Type | Missing Tenant Ownership Check |
| Impact | High |
| Affected File | `server.ts:1632` |
| Test Scenario | `POST /api/v1/licenses/<org_license_id>/validate-online` signed in as an unrelated Individual customer |

#### How It Was Fixed
Added a tenant ownership and active organization membership check comparing `lic.accountId` / `lic.organizationId` against the authenticated user and `hasActiveOrgAccess(licOrg, user)`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Unrelated customer sends `POST /api/v1/licenses/:id/validate-online` with a target organization's license ID. | `requireAuth` validates bearer token and attaches `req.auth`. |
| 2 | Handler resolves `lic` and evaluates `isPersonalOwner` and `isActiveOrgMember` at `server.ts:1640-1645`. | Both evaluate to `false` for the unrelated user. |
| 3 | Handler immediately responds `res.status(403).json({ error: 'Tenant isolation violation blocked.' })`. | **Handled Safely** (Verified live: HTTP 403) |

#### Conclusion
**Fix Verified** - Customers can no longer inspect or refresh license validation timestamps outside their own account or active organization.

---

### Cross-Order / Mismatched Subscription Refund Claim

#### Summary
| Field | Value |
|---|---|
| Issue Type | Insufficient Ownership & Relationship Validation |
| Impact | High |
| Affected File | `server.ts:1426` |
| Test Scenario | `POST /api/v1/refunds` submitting another tenant's `orderId` and `subscriptionId` |

#### How It Was Fixed
Validated string types, checked tenant ownership on both the order and subscription, enforced `order.status === 'CONFIRMED'`, verified the subscription matches an item in `order.items`, and rejected duplicate open refund requests.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Request arrives at `POST /api/v1/refunds` with a target `orderId` and `subscriptionId`. | Payload types and minimum reason length pass initial validation. |
| 2 | Ownership check at `server.ts:1445-1457` checks `ownsOrder` and `ownsSub`. | Cross-tenant request fails ownership check; mismatched items fail `subBelongsToOrder` at `server.ts:1462-1469`. |
| 3 | Handler responds `403` (cross-tenant) or `400` (status/mismatch) without creating a refund record. | **Handled Safely** (Verified live: HTTP 403) |

#### Conclusion
**Fix Verified** - Refund requests can only be filed once for confirmed orders owned by the requester and matching the purchased subscription.

---

### Revoked Bearer Session Reuse After Sign-Out

#### Summary
| Field | Value |
|---|---|
| Issue Type | Missing Server-Side Token Revocation |
| Impact | High |
| Affected File | `server.ts:83` |
| Test Scenario | Calling `GET /api/v1/auth/me` with a bearer token after `POST /api/v1/auth/logout` |

#### How It Was Fixed
Added `revokedSessionIds` to the persistent store, wired `POST /api/v1/auth/logout` and `DELETE /api/v1/portal/sessions/:sessionId` to record revoked session IDs, and rejected revoked IDs in `requireAuth`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Client signs out via `POST /api/v1/auth/logout` with a valid bearer token. | `sessionId` is appended to `state.revokedSessionIds` at `server.ts:1038`. |
| 2 | Subsequent request arrives at `GET /api/v1/auth/me` presenting the previously issued token. | `requireAuth` checks `state.revokedSessionIds.includes(payload.sessionId)` at `server.ts:83`. |
| 3 | Middleware rejects the request with HTTP `401 Session has been signed out or revoked.` | **Handled Safely** (Verified live: HTTP 401) |

#### Conclusion
**Fix Verified** - Signing out or terminating a device session immediately invalidates that session's token on the server.

---

### Suspended Organization Member Continued Access

#### Summary
| Field | Value |
|---|---|
| Issue Type | Missing Member Lifecycle Check on Org Routes |
| Impact | High |
| Affected File | `server.ts:91` |
| Test Scenario | Suspended or removed org member attempting to call `/api/v1/portal/overview` or `/api/v1/organizations/:id/*` |

#### How It Was Fixed
Introduced `hasActiveOrgAccess(org, user)` and enforced it across portal overview, order checkout, subscriptions, licenses, and every organization management endpoint.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Authenticated user with `member.status === 'SUSPENDED'` or `'REMOVED'` calls an organization endpoint. | `requireAuth` resolves the user; handler invokes `hasActiveOrgAccess(org, user)`. |
| 2 | `hasActiveOrgAccess` finds the member record at `server.ts:94-99` and returns `false`. | Access to organization data and actions is denied. |
| 3 | Protected mutation routes return HTTP `403`, and portal overview excludes organization records. | **Handled Safely** |

#### Conclusion
**Fix Verified** - Suspending or removing an organization member immediately revokes access to organization resources and operations.

---

### Malformed Input & Error Stack Exposure

#### Summary
| Field | Value |
|---|---|
| Issue Type | Verbose Error Response & Unvalidated Request Body |
| Impact | Medium |
| Affected File | `server.ts:4221` |
| Test Scenario | Sending malformed JSON `{bad-json` to `POST /api/v1/auth/login` |

#### How It Was Fixed
Added strict field/type whitelisting on preference/settings endpoints and registered a global Express error middleware that returns clean JSON errors without stack traces or internal file paths.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Malformed payload `{bad-json` reaches `express.json()`. | Body parser throws `SyntaxError` (`status: 400`). |
| 2 | Global error handler at `server.ts:4221-4235` intercepts the error. | Matches `SyntaxError` with status `400`. |
| 3 | Returns `400 {"error":"Malformed JSON request body."}` with zero stack trace output. | **Handled Safely** (Verified live: HTTP 400) |

#### Conclusion
**Fix Verified** - Invalid payloads and unexpected errors never expose internal paths or stack traces.
