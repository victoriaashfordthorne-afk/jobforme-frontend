# JobForMe API contracts for missing backend features

**Status:** proposal for review. No backend code has been changed.
**Audience:** whoever reviews and implements the Spring Boot backend (`MbemX2.example.JobForMe`).
**Based on:** the backend source as of 23 Nov 2026 (19 controllers, DTOs, `GlobalExceptionHandler`,
`SecurityConfig`) and the requirements document *Cahier des charges JobForMe Web v1.0* (sections 03–05).

Each feature is marked as follows:

- 🟢 **EXISTING**: the endpoint is in the backend today. It is listed only so the frontend
  knows what it can call.
- 🟡 **PROPOSED**: the endpoint doesn't exist. Everything about it here is a proposal.
- 🟠 **CHANGE**: a proposed change to an endpoint or DTO that already exists.

---

## Summary: required Spring Boot changes, by priority

Checked against the backend source on 23 Nov 2026. Items marked "(verified)" were reproduced
against a running backend, or confirmed by reading the code that runs.

### Priority 1: blocks production use

| # | Problem today | Effect for users | Change needed |
|---|---|---|---|
| P1.1 | `Payment.markAsSuccessful()` is never called by any service, controller or webhook (verified) | Every credit purchase stays **PENDING** forever. No credits are added, and no refund can be requested, because refunds require a SUCCESSFUL payment. | B1: Mobile Money checkout with a signed webhook that confirms the payment and credits the provider |
| P1.2 | The only `SmsService` implementation, `DevelopmentSmsService`, is `@Profile("dev")` (verified) | Outside the dev profile, no registration or phone-change code can be sent | A production `SmsService` (SMS gateway) |
| P1.3 | `RefundService.completeRefund()` only changes the refund status (verified) | Credits bought with the refunded payment stay on the account, and the payment isn't marked as refunded | Debit the credits (or record a `REFUND` transaction) and update the payment, in one transaction |
| P1.4 | `IllegalStateException` and `EntityNotFoundException` have no handler (verified) | "Insufficient credits", "already applied", "job not active" and "not found" all return **500** "unexpected error" | B9: correct statuses (404, 409 or 422, 403) and error codes |
| P1.5 | `CreditPackageRequestDto.description` is optional, but the column is NOT NULL (verified by e2e) | Creating a pack without a description returns **500** | C10: `@NotBlank` on the DTO, or make the column nullable |
| P1.6 | `NotificationService.createNotification()` is never called (verified) | The notification centre and unread badge stay empty for everyone | C1: create notifications for applications, missions, payments and suspensions |

### Priority 2: required by the specification, frontend waiting

| Contract | What it unlocks |
|---|---|
| A1, A3 | Phone + SMS code login (F-104); secure session lifetime |
| A2, B4 | File uploads: profile photo and job photos (today, a photo is an https link: C7) |
| B2, C3, C4 | A list of missions for customers, providers and administrators (today, mission IDs are kept in the browser after acceptance) |
| B5, B6 | Public browsing for visitors, server-side job search, filters and pagination |
| C2, C6 | Application by ID; public customer profiles |

### Priority 3: improvements

| Contract | What it unlocks |
|---|---|
| A4 | Google sign-in redirect for the single-page app |
| A5 | Rate limiting |
| B3 | Contact sharing after acceptance (WhatsApp) |
| B7 | Ratings on public profiles, portfolio, availability |
| B8 | Admin statistics, settings, CSV export on the server |
| B10 | Rejection reason, notification preferences, low-credit alert, "still active?" check |
| C5 | Support contact endpoint (or a support e-mail address from Mbemnova) |
| C8 | One date format (401 and 403 bodies use number arrays) |
| C9 | Public list of active credit packs |

The frontend handles every gap honestly in the meantime. Features that depend on a missing
endpoint are hidden behind a flag in `AppConfig.features` or explained on screen. Nothing is faked.

---

## 0. Conventions (apply to every proposed contract)

| Topic | Rule |
|---|---|
| Base path | `/api` (unchanged) |
| Format | JSON, UTF-8. Dates use ISO-8601 (`LocalDateTime` → `"2026-11-23T14:05:00"`, `LocalDate` → `"2026-11-30"`). |
| Money | Integer amounts in XAF (FCFA), the same as `BigDecimal` with scale 0 today. |
| Phone numbers | E.164 format, regex `^\+[1-9]\d{7,14}$`, the same as the existing DTOs. The UI pre-fills `+237`. |
| Authentication | Today: `Authorization: Bearer <JWT>`. After **A3**: an HttpOnly cookie `JFM_SESSION` (the Bearer header stays accepted for API clients). |
| Roles | `CUSTOMER`, `SERVICE_PROVIDER`, `ADMIN` (enum `RoleName`). "Authenticated" means any role. |
| Pagination | Query `page` (0-based), `size` (default 20, max 100). The response is the existing `PageResponseDto<T>`: `{ content, pageNumber, pageSize, totalElements, totalPages, hasNext, hasPrevious }`. |
| Idempotency | Endpoints that create money or credit movements accept an `Idempotency-Key` header (UUID). |

### 0.1 Error body (🟠 CHANGE to the existing `ApiErrorResponse`)

Today `GlobalExceptionHandler` returns:

```json
{
  "timestamp": "2026-11-23T14:05:00",
  "status": 400,
  "error": "Bad Request",
  "message": "Invalid, expired or blocked OTP.",
  "path": "/api/auth/register",
  "validationErrors": { "phoneNumber": "Phone number must be in international format." }
}
```

**Proposed (B9):** add a stable, machine-readable `code`. The frontend picks the French or
English message from `code`, and keeps `message` as a fallback and for logs.

```json
{ "timestamp": "…", "status": 409, "error": "Conflict", "code": "APPLICATION_ALREADY_EXISTS",
  "message": "You have already applied for this job.", "path": "/api/job-applications/jobs/12", "validationErrors": {} }
```

### 0.2 Status codes used by every contract

| Status | When |
|---|---|
| 200 OK | Read or update succeeded |
| 201 Created | Resource created (`Location` header set) |
| 202 Accepted | Asynchronous operation started (payment initiation) |
| 204 No Content | Delete or command with no body |
| 400 Bad Request | Validation failure (`validationErrors` filled) or malformed JSON |
| 401 Unauthorized | Not signed in, or session/token expired. The frontend shows "Session expired". |
| 403 Forbidden | Signed in but the role or ownership doesn't allow it |
| 404 Not Found | Resource doesn't exist, or the caller isn't allowed to know it exists |
| 409 Conflict | A business rule blocks the action (already applied, job not active, …) |
| 422 Unprocessable Entity | Well-formed request rejected by the domain (insufficient credits, incomplete profile) |
| 429 Too Many Requests | Rate limit (OTP, login). Includes the `Retry-After` header. |
| 502 Bad Gateway | SMS or payment provider failure |

### 0.3 Error codes (B9)

`VALIDATION_FAILED`, `PHONE_ALREADY_REGISTERED`, `PHONE_NOT_REGISTERED`, `OTP_INVALID`, `OTP_EXPIRED`,
`OTP_BLOCKED`, `OTP_RESEND_TOO_SOON`, `ACCOUNT_SUSPENDED`, `SESSION_EXPIRED`, `ACCESS_DENIED`,
`RESOURCE_NOT_FOUND`, `JOB_NOT_ACTIVE`, `JOB_HAS_ACCEPTED_APPLICATION`, `APPLICATION_ALREADY_EXISTS`,
`CANNOT_APPLY_OWN_JOB`, `PROFILE_INCOMPLETE`, `INSUFFICIENT_CREDITS`, `PACKAGE_UNAVAILABLE`,
`PAYMENT_PROVIDER_ERROR`, `PAYMENT_NOT_PENDING`, `WEBHOOK_SIGNATURE_INVALID`, `CONTACT_LOCKED`,
`FILE_TOO_LARGE`, `FILE_TYPE_NOT_ALLOWED`, `RATE_LIMITED`, `SMS_PROVIDER_ERROR`, `INTERNAL_ERROR`.

---

## 1. Existing endpoints the frontend will use (🟢 reference)

| Area | Method and path | Role |
|---|---|---|
| Auth | `POST /api/auth/register/send-otp` · `POST /api/auth/register` · `POST /api/auth/login` (email + password) · `POST /api/auth/google/complete-registration` | public |
| Users | `GET/PUT /api/users/me` | authenticated |
| Phone change | `POST /api/phone-changes/me` · `POST /api/phone-changes/me/verify` · `GET /api/phone-changes/me` | authenticated |
| Provider profile | `POST/GET/PUT /api/provider-profiles/me` · `POST /api/provider-profiles/me/activate` · `GET /api/provider-profiles` · `GET /api/provider-profiles/{id}` | authenticated |
| Jobs | `POST /api/jobs` · `GET /api/jobs` · `GET /api/jobs/{id}` · `GET /api/jobs/me` · `PUT/DELETE /api/jobs/{id}` | authenticated |
| Applications | `POST /api/job-applications/jobs/{jobId}` · `GET /api/job-applications/me` · `PATCH /{id}/withdraw` | SERVICE_PROVIDER |
| | `GET /api/job-applications/jobs/{jobId}` · `PATCH /{id}/accept` · `PATCH /{id}/reject` | CUSTOMER |
| Missions | `POST /api/missions/applications/{applicationId}` (CUSTOMER) · `GET /api/missions/{id}` · `PATCH /{id}/start` · `/cancellation` · `/cancellation/review` · `/confirm-completion` | CUSTOMER, SERVICE_PROVIDER |
| Ratings | `POST/GET /api/ratings/missions/{missionId}` · `GET /api/ratings/me` | CUSTOMER, SERVICE_PROVIDER |
| Credits | `GET /api/credits/me/balance` · `GET /api/credits/me/transactions` | SERVICE_PROVIDER |
| Packs | `GET /api/credit-packages/active` | authenticated |
| Payments | `POST /api/payments` (creates PENDING only) · `GET /api/payments/{id}` | SERVICE_PROVIDER |
| Refunds | `POST /api/refunds` · `GET /api/refunds/me` | SERVICE_PROVIDER |
| Notifications | `GET /api/notifications/me` · `/me/unread` · `/me/unread/count` · `PATCH /{id}/read` · `PATCH /me/read-all` · `DELETE /{id}` | authenticated |
| Admin | `/api/admin/users…`, `/suspensions…`, `/provider-profiles…`, `/jobs/status/{s}`, `/jobs/{id}/suspend\|reactivate`, `/provider-profiles/{id}/credits`, `/credit-packages…`, `/payments…`, `/refunds…`, `/api/admin/audit-logs…`, `/api/phone-changes/admin…` | ADMIN |

Note: suspensions and credit packs each have two sets of admin endpoints today
(`/api/admin/...` and `/api/admin/suspensions/...` or `/api/credit-packages/...`). The frontend
uses `/api/admin/...`. Consider removing the duplicates.

---

## A. Authentication

### A1 🟡 Phone number + OTP login (requirement F-104)

**Why:** the requirements set phone + SMS code as the login method. The backend has the
`OtpPurpose.LOGIN` value, and `OtpVerificationService.sendOtp` already refuses unknown numbers
for `LOGIN`, but no endpoint exposes it. The only login is `POST /api/auth/login` (email + password).

#### `POST /api/auth/login/send-otp`
- **Auth:** public. Rate limited (A5).
- **Request**
  ```json
  { "phoneNumber": "+237690123456" }
  ```
- **Validation:** `phoneNumber` required, E.164 regex. The server sets `otpPurpose` to `LOGIN`;
  clients can't choose it.
- **Response 200**: the existing `OtpSendResponseDto`
  ```json
  { "success": true, "message": "OTP sent successfully.", "resendAvailableAt": "2026-11-23T14:06:00", "expiresAt": "2026-11-23T14:15:00" }
  ```
- **Errors:**
  | Status | code | Case |
  |---|---|---|
  | 400 | `VALIDATION_FAILED` | bad phone format |
  | 404 | `PHONE_NOT_REGISTERED` | no account (the UI offers sign-up, F-106) |
  | 403 | `ACCOUNT_SUSPENDED` | account suspended |
  | 429 | `OTP_RESEND_TOO_SOON` / `OTP_BLOCKED` | under 60 s since the last code, or blocked for 15 min after 3 failures |
  | 502 | `SMS_PROVIDER_ERROR` | SMS gateway failure |

> Privacy option: return 200 even for unknown numbers so attackers can't enumerate accounts. The
> requirements (F-106) ask for an explicit "number not registered" message, so Mbemnova should choose.

#### `POST /api/auth/login/verify-otp`
- **Auth:** public. Rate limited (A5).
- **Request**
  ```json
  { "phoneNumber": "+237690123456", "otpCode": "482913" }
  ```
- **Validation:** `phoneNumber` E.164; `otpCode` `^\d{6}$`.
- **Response 200**: the existing `AuthenticationResponseDto` (after A3 the token is also set as a cookie)
  ```json
  { "accessToken": "eyJ…", "tokenType": "Bearer", "expiresIn": 604800000, "userId": 42,
    "fullName": "Aïcha Ngono", "phoneNumber": "+237690123456", "email": null, "roles": ["CUSTOMER"] }
  ```
- **Errors:** 400 `VALIDATION_FAILED` · 401 `OTP_INVALID` (body also gives `remainingAttempts`) ·
  401 `OTP_EXPIRED` · 429 `OTP_BLOCKED` (`Retry-After` until the block ends) · 403 `ACCOUNT_SUSPENDED`.
- **Rules:** reuse `verifyOtp` (3 attempts, 15-min block, 10-min validity). On success, mark the
  OTP `CONSUMED`.

#### `POST /api/auth/logout` 🟡
- **Auth:** authenticated. **Response:** 204. Clears the session cookie (A3) and, if refresh tokens
  are used, revokes the current one.

---

### A2 🟠 Registration matching F-101 to F-103

**Today:** `RegistrationRequestDto` requires `fullName`, `email`, `password`, `phoneNumber` and
`otpCode`. `User` has no neighbourhood field, and there's no role choice or photo.

**Proposed:** two calls. The OTP is checked before the profile form, so a user doesn't fill in
the profile only to find the code has expired.

#### `POST /api/auth/register/send-otp` 🟢 (unchanged)

#### `POST /api/auth/register/verify-otp` 🟡
- **Request:** `{ "phoneNumber": "+237690123456", "otpCode": "482913" }`
- **Response 200:** `{ "registrationToken": "rt_…", "expiresAt": "…" }`. This is a single-use
  token, valid for 10 minutes, tied to the verified phone number.
- **Errors:** 409 `PHONE_ALREADY_REGISTERED`, 401 `OTP_INVALID` / `OTP_EXPIRED`, 429 `OTP_BLOCKED`.

#### `POST /api/auth/register` 🟠 (new body)
- **Auth:** public. Sent as `multipart/form-data`, because the photo upload (B4) is part of the profile.
- **Request**

  | Field | Type | Rules |
  |---|---|---|
  | `registrationToken` | string | required, from `verify-otp` |
  | `firstName` | string | required, 1–50 characters |
  | `lastName` | string | required, 1–50 characters |
  | `neighborhood` | string | required, ≤ 100 characters (ideally from a reference list) |
  | `role` | enum | `CUSTOMER` or `SERVICE_PROVIDER` |
  | `skills` | string[] | required if `role = SERVICE_PROVIDER`; 1–12 values of `JobCategory` |
  | `photo` | file | optional for customers, required to *activate* a provider profile; JPEG/PNG/WebP ≤ 5 MB |
  | `email` | string | **optional**, `@Email`, ≤ 150 characters |
  | `password` | string | **optional**, 8–72 characters, kept only if Mbemnova wants a backup login |

- **Response 201:** `AuthenticationResponseDto`. Side effects as in F-105: the provider profile is
  created, the bonus credits are added (amount read from settings, B8) and notifications are switched on.
- **Errors:** 400 `VALIDATION_FAILED` · 401 `OTP_EXPIRED` (token expired) · 409 `PHONE_ALREADY_REGISTERED` ·
  413 `FILE_TOO_LARGE` · 415 `FILE_TYPE_NOT_ALLOWED`.
- **Data model:** add `User.neighborhood` (varchar 100), and `firstName`/`lastName` if Mbemnova wants
  them separate (otherwise keep `fullName`).

---

### A3 🟡 Session lifetime and secure token storage (F-104)

**Today:** the JWT lasts 30 minutes (`JWT_EXPIRATION_MS` default 1 800 000), with no refresh, and is
returned only in the response body.

**Proposed:**
1. The access token lasts **7 days** (`JWT_EXPIRATION_MS=604800000`), as F-104 requires.
2. The backend sets it in a cookie:
   `Set-Cookie: JFM_SESSION=<jwt>; HttpOnly; Secure; SameSite=Lax; Path=/api; Max-Age=604800`.
   **Why:** an HttpOnly cookie can't be read by JavaScript, so a script injection can't steal the
   token. This is the "secure storage with a stated reason" F-104 asks for.
3. `JwtAuthenticationFilter` reads the token from the cookie when there is no `Authorization` header.
4. **CSRF:** once cookies authenticate, re-enable Spring CSRF for state-changing requests using
   `CookieCsrfTokenRepository.withHttpOnlyFalse()`. Angular's `HttpClient` sends the `XSRF-TOKEN`
   cookie back as the `X-XSRF-TOKEN` header automatically.
5. **Token subject:** `JwtAuthenticationFilter` should load the user by `userId` (the token's
   subject), not by the `phoneNumber` claim. Otherwise a token issued before a phone change could
   resolve to another account if that number is later reused.

**Frontend effect:** `AuthStore` stops storing the token and keeps only the profile from `GET /api/users/me`.

---

### A4 🟡 Google sign-in redirect for the single-page app

**Today:** `OAuth2AuthenticationSuccessHandler` and `OAuth2AuthenticationFailureHandler` write JSON
on the backend's own domain. The browser ends up on a JSON page and the Angular app never gets the result.

**Proposed flow:**
1. Angular sends the browser to `GET /oauth2/authorization/google` 🟢 (existing Spring endpoint).
2. On success, the backend **redirects** to
   `{FRONTEND_URL}/auth/google/callback?code=<one-time-code>`. On failure it redirects to
   `{FRONTEND_URL}/auth/google/callback?error=<GOOGLE_VERIFICATION_FAILED|ACCOUNT_SUSPENDED>`.
   - `code` is random, single-use, expires after 60 s and is stored server side. **The JWT is never
     put in the URL.**
   - `FRONTEND_URL` is a per-environment setting (`app.frontend-url`).
3. Angular exchanges the code:

#### `POST /api/auth/google/exchange` 🟡
- **Request:** `{ "code": "gx_…" }`
- **Response 200, existing account:** `{ "status": "AUTHENTICATED", "auth": AuthenticationResponseDto }`
- **Response 200, new Google user:** `{ "status": "PHONE_VERIFICATION_REQUIRED", "registrationToken": "rt_…", "email": "…", "fullName": "…", "profilePhoto": "…" }`
- **Errors:** 400 `VALIDATION_FAILED` · 401 `SESSION_EXPIRED` (code unknown, used or expired) · 403 `ACCOUNT_SUSPENDED`.

4. For new users, Angular then runs `register/send-otp` → `register/verify-otp` → `POST /api/auth/register`
   with the `registrationToken`. This replaces the session-based `POST /api/auth/google/complete-registration`,
   which relies on a `JSESSIONID` cookie that doesn't work reliably across domains.

---

### A5 🟡 Rate limiting (requirements §05 Sécurité)

| Endpoint | Limit (proposal) | Key |
|---|---|---|
| `POST /api/auth/*/send-otp` | 3 per 10 min per phone number, 10 per hour per IP | phone + IP |
| `POST /api/auth/*/verify-otp` | already 3 attempts per OTP; also 20 per hour per IP | IP |
| `POST /api/auth/login` (if kept) | 5 per 15 min per account, 20 per hour per IP | email + IP |
| `POST /api/auth/google/exchange` | 20 per hour per IP | IP |

- **Response when exceeded:** 429 with code `RATE_LIMITED` and a `Retry-After: <seconds>` header.
  The frontend shows a countdown.

---

## B. Platform features

### B1 🟡 Mobile Money checkout, signed webhook, payment history (F-505 to F-509, RG-C06)

**Today:** `POST /api/payments` only creates a `PENDING` payment. Nothing marks it `SUCCESSFUL`, no
credits are added, and providers have no "my payments" list.

#### `POST /api/payments` 🟠 (initiate payment)
- **Auth:** SERVICE_PROVIDER. Header `Idempotency-Key: <uuid>` is required.
- **Request** (existing `PaymentRequestDto`, unchanged):
  `{ "creditPackageId": 2, "paymentMethod": "MTN_MOBILE_MONEY", "paymentPhoneNumber": "+237670000000" }`
- **Behaviour:** creates `PENDING`, then calls the gateway (behind a `PaymentGateway` interface) to
  send the payment request to the customer's phone.
- **Response 202:** the existing `PaymentResponseDto`, plus `"pollAfterSeconds": 5` and an optional
  `"instructions": "Confirm on your phone with your PIN"`.
- **Errors:** 404 `RESOURCE_NOT_FOUND` (pack) · 409 `PACKAGE_UNAVAILABLE` · 422 `PROFILE_INCOMPLETE` ·
  502 `PAYMENT_PROVIDER_ERROR`. A repeated `Idempotency-Key` returns the original 202 body.

#### `GET /api/payments/{id}` 🟢 (polled by the waiting screen every 5 s, for up to 3 min)

#### `GET /api/payments/me` 🟡
- **Auth:** SERVICE_PROVIDER. **Query:** `status?`, `page`, `size`.
- **Response 200:** `PageResponseDto<PaymentResponseDto>`, newest first.

#### `POST /api/payments/webhooks/{provider}` 🟡 (gateway → server only)
- **Auth:** public path, but **the signature must be verified** (for example an HMAC-SHA256 of the
  raw body with the gateway secret, sent in `X-Signature`). Reject anything unsigned or invalid
  with 401 `WEBHOOK_SIGNATURE_INVALID`.
- **Request:** the gateway's own schema, mapped internally to
  `{ transactionReference, providerTransactionId, status: SUCCESSFUL|FAILED|CANCELLED, amount, currency }`.
- **Behaviour (atomic, idempotent):** in one transaction, lock the payment row; if it's already
  final, return 200 and do nothing. Check that the amount and currency match. If successful: mark the
  payment `SUCCESSFUL`, add credits to the provider (`CreditTransaction` `CREDIT_PURCHASE`), and create
  a `PAYMENT_SUCCESSFUL` notification. Otherwise mark it `FAILED`/`CANCELLED` with no credits.
- **Response:** 200 `{ "received": true }` (also returned for duplicates).
- **Security:** allow-list the gateway IPs if the gateway publishes them, and add the path to
  `SecurityConfig` `permitAll` (signature check only).

#### `GET /api/payments/{id}/receipt` 🟡 (optional, F-509)
- **Auth:** owner. **Response 200:** `{ payment, package, provider, issuedAt }`. The receipt is
  rendered on screen; a PDF is not required.

---

### B2 🟡 Mission listing and richer mission data

**Today:** a mission can only be read by its ID (`GET /api/missions/{id}`), and `MissionResponseDto`
has no job, customer or provider details.

#### `GET /api/missions/me` 🟡
- **Auth:** CUSTOMER or SERVICE_PROVIDER (returns the caller's missions in either role).
- **Query:** `role? = CUSTOMER|SERVICE_PROVIDER`, `status? = MissionStatus`, `page`, `size`.
- **Response 200:** `PageResponseDto<MissionResponseDto>`, newest first.

#### `GET /api/missions/by-application/{applicationId}` 🟡
- **Auth:** the customer or provider involved. **Response 200:** `MissionResponseDto`.
  404 if no mission exists yet.

#### `MissionResponseDto` 🟠 (add fields)
```json
{
  "id": 801, "applicationId": 505, "missionStatus": "IN_PROGRESS",
  "customerConfirmedCompletion": false, "providerConfirmedCompletion": false,
  "job": { "id": 17, "title": "Panne de courant dans une cuisine", "category": "ELECTRICITY" },
  "customer": { "id": 101, "fullName": "Aïcha Ngono", "profilePhoto": null },
  "provider": { "id": 203, "fullName": "Yannick Essomba", "profilePhoto": null },
  "myRatingSubmitted": false,
  "startedAt": "…", "completedAt": null, "createdAt": "…", "updatedAt": "…"
}
```

---

### B3 🟡 Contact sharing after acceptance (RG-C10, F-407)

#### `GET /api/job-applications/{applicationId}/contact` 🟡
- **Auth:** the job's customer, or the provider who applied.
- **Rule:** allowed only when the application is `ACCEPTED`. Otherwise 403 `CONTACT_LOCKED`.
- **Response 200**
  ```json
  { "counterpart": { "id": 203, "fullName": "Yannick Essomba", "phoneNumber": "+237690000007" },
    "whatsappUrl": "https://wa.me/237690000007?text=Bonjour%2C%20je%20vous%20contacte%20via%20JobForMe%20au%20sujet%20de%20%C2%AB%20Panne%20de%20courant%20%C2%BB." }
  ```
  The pre-filled message is built server side, in the user's language.
- Phone numbers stay hidden in every other response (F-202). For example, `JobResponseDto.customer`
  is a `UserSummaryDto` with no phone number.

---

### B4 🟡 File uploads (profile photo, job photos)

#### `POST /api/files` 🟡
- **Auth:** authenticated. `multipart/form-data` with `file` and `purpose = PROFILE_PHOTO|JOB_PHOTO`.
- **Validation:** JPEG, PNG or WebP; ≤ 5 MB; the server checks the file's actual content, not just
  its extension; EXIF data is removed; the server makes resized versions (320/800/1600 px).
- **Response 201:** `{ "id": "f_…", "url": "https://cdn…/f_….webp", "width": 1600, "height": 1200 }`
- **Errors:** 413 `FILE_TOO_LARGE` · 415 `FILE_TYPE_NOT_ALLOWED`.

#### Uses
- `PUT /api/users/me` 🟠: accept `profilePhotoFileId` instead of a free-text URL. Requiring an
  uploaded file closes the current gap where any URL can be stored.
- `POST /api/jobs` and `PUT /api/jobs/{id}` 🟠: accept `photoFileIds: string[]` (up to 5).
  `JobResponseDto.photoUrls` already exists 🟢.

---

### B5 🟡 Public (visitor) access for the homepage and browsing

**Today:** `SecurityConfig` permits only `/api/auth/**`, Swagger and health. Every job and provider
endpoint requires login, so the homepage search and categories can't show real data to visitors.
The requirements say visitors can "discover the platform".

**Proposed** (read-only, no personal data):

| Method and path | Auth | Response |
|---|---|---|
| `GET /api/public/categories` 🟡 | public | `[{ "code": "PLUMBING", "activeJobs": 12, "providers": 34 }]` |
| `GET /api/public/jobs` 🟡 | public | `PageResponseDto<JobPublicSummaryDto>` with the same filters as B6. Contains `id, title, category, neighborhood, budget, createdAt, photoUrls, applicationsCount`, with **no customer name**. |
| `GET /api/public/stats` 🟡 (optional) | public | Platform totals for the homepage band, once Mbemnova approves showing them |

Visitors who open a job or want to apply are asked to sign in.

---

### B6 🟡 Job search, pagination and job counters (F-304, F-305, F-306, F-307)

#### `GET /api/jobs` 🟠 (add query parameters; today it returns an unpaginated list)
- **Auth:** authenticated (public variant in B5).
- **Query** (wires up the existing unused `JobSearchRequestDto`):

  | Param | Type | Rules |
  |---|---|---|
  | `q` | string | ≤ 100; searches title and description |
  | `category` | `JobCategory` | optional |
  | `neighborhood` | string | optional, ≤ 100 |
  | `minBudget`, `maxBudget` | integer | ≥ 0; `minBudget ≤ maxBudget`, otherwise 400 |
  | `status` | `JobStatus` | default `ACTIVE` (admins may ask for others) |
  | `sort` | `RELEVANCE\|RECENT\|BUDGET_DESC\|BUDGET_ASC` | default: **provider's neighbourhood first, then newest** (F-304) |
  | `page`, `size` | int | see conventions |

- **Response 200:** `PageResponseDto<JobResponseDto>`.

#### `JobResponseDto` 🟠 (add fields)
`applicationsCount: number` (F-306), `viewsCount: number` (owner and admin only, F-307),
`hasApplied: boolean` (for the signed-in provider, so the Apply button can be disabled),
`customerRating: { average: number|null, count: number }` (F-306).

#### `POST /api/jobs/{id}/views` 🟡
- **Auth:** authenticated. **Response 204.** Counts at most one view per user per job per day.

---

### B7 🟡 Reputation: ratings, portfolio, availability (F-202, F-204, F-604, F-605, F-606)

#### `ProviderSummaryDto` / `ProviderProfileResponseDto` 🟠 (add fields)
`averageRating: number|null`, `ratingsCount: number`, `completedMissions: number`, `available: boolean`.

#### `GET /api/provider-profiles` 🟠 (add query parameters)
`skill?`, `neighborhood?`, `available?`, `sort = RATING|MISSIONS|NAME`, `page`, `size` → `PageResponseDto<ProviderSummaryDto>`.

#### `PATCH /api/provider-profiles/me/availability` 🟡
- **Auth:** SERVICE_PROVIDER. **Request:** `{ "available": true }`. **Response 200:** `ProviderProfileResponseDto`.

#### `GET /api/users/{id}/ratings` 🟡
- **Auth:** authenticated. **Query:** `page`, `size`. **Response 200:**
  `{ "average": 4.7, "count": 23, "items": PageResponseDto<RatingResponseDto> }`.

#### `GET /api/provider-profiles/{id}/portfolio` 🟡
- **Auth:** authenticated. **Response 200:** `PageResponseDto<PortfolioEntryDto>`, where
  `PortfolioEntryDto = { missionId, jobTitle, category, customerName, completedAt, score, comment }`.
- Entries are created automatically when a mission becomes `COMPLETED` (F-605), never by hand.

---

### B8 🟡 Admin statistics, settings, job deletion, CSV export (F-901, F-903 to F-907)

#### `GET /api/admin/stats` 🟡
- **Auth:** ADMIN. **Query:** `from`, `to` (ISO dates; maximum range 366 days).
- **Response 200**
  ```json
  {
    "period": { "from": "2026-10-24", "to": "2026-11-23" },
    "users": { "total": 1284, "customers": 902, "providers": 382, "newInPeriod": 146 },
    "jobs": { "active": 213, "filled": 171, "suspended": 9, "postedInPeriod": 268 },
    "applications": { "inPeriod": 1093, "acceptanceRate": 0.31 },
    "missions": { "inProgress": 47, "completedInPeriod": 152 },
    "credits": { "soldInPeriod": 2140, "consumedInPeriod": 1093 },
    "revenue": { "totalInPeriod": 612500, "currency": "XAF", "byDay": [{ "date": "2026-11-23", "amount": 21500 }] },
    "paymentsByStatus": { "SUCCESSFUL": 182, "PENDING": 6, "FAILED": 14, "CANCELLED": 9, "REFUNDED": 2 }
  }
  ```
  These are the exact shapes the admin dashboard prototype uses (`AdminDashboardStats`).

#### `GET /api/admin/settings` · `PUT /api/admin/settings` 🟡 (F-904, F-907, and "no hard-coded business values")
- **Auth:** ADMIN. Each change is written to the audit log.
- **Body**
  ```json
  {
    "signupBonusCredits": 5,
    "applicationCreditCost": 1,
    "lowCreditThreshold": 2,
    "otp": { "validityMinutes": 10, "maxAttempts": 3, "blockMinutes": 15, "resendSeconds": 60 },
    "antiGhostDelaysDays": { "PAINTING": 7, "PLUMBING": 5 }
  }
  ```
- **Validation:** whole numbers; `signupBonusCredits` 0–100; `applicationCreditCost` 1–10;
  `lowCreditThreshold` 0–50; OTP values > 0; one delay per `JobCategory`, each 1–60 days.
- **Effect:** replaces the constants `APPLICATION_CREDIT_COST = 1` (`JobApplicationService`) and
  `bonusAmount = 5` (`CreditService`).

#### `DELETE /api/admin/jobs/{id}` 🟡 (F-903)
- **Auth:** ADMIN. **Request:** `{ "reason": "…" }` (required, ≤ 500 characters). **Response 204.**
- **Rule RG-C11:** return 1 credit to every provider whose application was still pending
  (`CreditTransaction` `REFUND`), and notify them.

#### `GET /api/admin/jobs` 🟠
Add `q`, `status`, `category`, `page`, `size`. Today there is only `/jobs/status/{status}`.

#### `GET /api/admin/payments/export` 🟡 (F-905)
- **Auth:** ADMIN. **Query:** `status?`, `method?`, `from?`, `to?`.
- **Response 200:** `text/csv; charset=utf-8` with a BOM for Excel, and header
  `Content-Disposition: attachment; filename="paiements-2026-11-23.csv"`.

#### `GET /api/admin/users` 🟠
Add `q` (name or masked phone), `role?`, `status?`, `page`, `size`.

---

### B9 🟠 Error codes and correct HTTP statuses

**Today:** `IllegalStateException` (used for "insufficient credits", "already applied", "job not
active", "OTP blocked"…) and `EntityNotFoundException` have no handler. They fall into the generic
handler and come back as **500** "An unexpected server error occurred". Ownership failures throw
`IllegalArgumentException` and come back as **400** instead of 403.

**Proposed:**
1. Add a `code` field to `ApiErrorResponse` (§0.1).
2. Introduce `BusinessRuleException(code, message, status)` and use the existing
   `ResourceNotFoundException` and `ForbiddenException` consistently in the services.
3. Status mapping: business rule → 409 or 422; not found → 404; ownership → 403; rate limit → 429.
4. Log 4xx responses at `WARN` without stack traces, and 5xx at `ERROR`.

---

### B10 🟡 Small additions

| Feature | Contract |
|---|---|
| Reason when declining an application (F-406) | `PATCH /api/job-applications/{id}/reject` 🟠 accepts an optional body `{ "reason": "…" }` (≤ 500). The reason is shown to the provider in the notification. |
| Notification preferences (F-105) | `GET /api/users/me/notification-preferences` · `PUT …` 🟡 Body: `{ "sms": { "NEW_APPLICATION": true, … }, "inApp": { … } }`. SMS for critical events can't be switched off. |
| Low-credit alert (F-803) | Server side: after each debit, if `balance < lowCreditThreshold`, create a `GENERAL` notification once per threshold crossing. No new endpoint. |
| Job "still active?" confirmation (F-701, F-702) | `POST /api/jobs/{id}/confirm-active` 🟡 Auth: the job's customer. **Response 200:** `JobResponseDto` with a new `nextVerificationAt`. Used from the SMS link and from "My jobs". |
| Reactivate a suspended job (F-703) | `PATCH /api/jobs/{id}/reactivate` 🟡 Auth: the job's customer (today only admins can do this). |

---

## Frontend dependency map

| Contract | Screens waiting for it | Feature flag in `AppConfig.features` |
|---|---|---|
| A1, A3 | Login | `phoneOtpLogin` |
| A2, B4 | Sign-up step 3, profile photo, provider activation | `fileUpload` |
| A4 | "Continue with Google" | `googleSignIn` |
| B1 | Top-up flow, payment history, receipt | `mobileMoneyCheckout` |
| B2 | Missions list and timeline | `missionsList` |
| B3 | WhatsApp buttons | `whatsappContact` |
| B5 | Real homepage data for visitors | `publicBrowsing` |
| B6 | Server-side feed, filters, pagination, counters | `jobSearch` |
| B7 | Ratings, portfolio, availability toggle | `reputation` |
| B8 | Admin dashboard figures, settings, CSV export | `adminStats` |

Until a contract is implemented, the matching entry point is hidden (feature flag) or the screen
shows only the real data that exists today. The frontend never fakes a successful payment, credit,
contact exchange or statistic.

---

## C. Gaps found while integrating the 48 pages (23 Nov 2026)

These were found while connecting every page to the running backend. Each item names the page
that depends on it and what the frontend does in the meantime.

### C1 🟡 Notifications are never created
`NotificationService.createNotification(...)` exists but **no service calls it**. No business event
(new application, application accepted or rejected, mission update, payment) produces a notification,
so the notification centre (page 46), the unread badge and the "Notifications" panels stay empty.
**Required:** call `createNotification` from `JobApplicationService` (apply, accept, reject,
withdraw), `MissionService` (create, start, cancellation, completion), `PaymentService` (B1 webhook)
and `AdminService` (suspensions), with the types already defined in `NotificationType`.

### C2 🟡 `GET /api/job-applications/{id}`
- **Auth:** the provider who applied or the customer who owns the job. **Response 200:** `JobApplicationResponseDto`.
- **Why:** pages 17 (applicant details) and 26 (application details) load the full list and pick one
  item, which is slower and doesn't work for a deep link if the list endpoint paginates later.

### C3 🟡 Missions for administrators — `GET /api/admin/missions`
- **Auth:** ADMIN. **Query:** `status?`, `page`, `size`. **Response:** `PageResponseDto<MissionResponseDto>` (with B2 fields).
- **Why:** page 35 currently shows filled jobs (the closest real data) because administrators
  can't read missions: `GET /api/missions/{id}` only allows the two participants.

### C4 🟡 Mission ↔ application lookup for providers
Covered by B2 (`GET /api/missions/me`). Today a provider can open a mission only by its number,
because only the customer receives the mission id (on creation).

### C5 🟡 Support contact — `POST /api/support/messages`
- **Auth:** public (rate limited). **Request:** `{ name, email?, phoneNumber?, subject, message }` (message 10–1000 characters).
- **Response:** 202. **Why:** page 8 (Contact) offers an email form only when `AppConfig.supportEmail`
  is set; Mbemnova must provide the support address, or this endpoint.

### C6 🟡 Public customer profile — `GET /api/users/{id}/public`
- **Auth:** authenticated. **Response:** `{ id, fullName, profilePhoto, memberSince, averageRating, ratingsCount, jobsPosted }` (no phone, no email).
- **Why:** page 47 currently covers providers only (`GET /api/provider-profiles/{id}`); F-202 asks
  for a public profile of every user, including the customer's rating shown on job details (F-306).

### C7 🟠 Profile photo field
`UserProfileUpdateRequestDto.profilePhoto` is a URL of at most 1000 characters, and provider
activation requires a photo. Until B4 (uploads) exists, pages 23 and 48 ask for an https link to an image.

### C8 🟠 Date format inconsistency
Controller responses serialise `LocalDateTime` as ISO strings, but `RestAuthenticationEntryPoint`
(401) and possibly `RestAccessDeniedHandler` (403) use the custom `ObjectMapper` from `JacksonConfig`,
which writes dates as number arrays (`[2026,11,23,17,19,37,194873600]`). The frontend accepts both;
the backend should register `JavaTimeModule` with `WRITE_DATES_AS_TIMESTAMPS` disabled, or use
Spring's own JSON mapper in those handlers.

### C9 🟠 Visitor access to credit packs
`GET /api/credit-packages/active` requires authentication. It's harmless today, but the public
"How it works" page could show the real packs and prices if it were public (`permitAll`).

### C10 🔴 Credit pack description: optional in the DTO, required in the database
`CreditPackageRequestDto.description` has only `@Size(max = 500)`, so the API accepts a request without
it. But `CreditPackage.description` is `@Column(nullable = false)`, so `POST /api/admin/credit-packages`
with no description fails at insert time (`NULL not allowed for column "description"`, SQL state 23502)
and returns **500** instead of 400. Found by the end-to-end tests. The frontend now makes the
description required. The backend should either add `@NotBlank(message = "Package description is required.")`
to the DTO (a clean 400) or make the column nullable.
