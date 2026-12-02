/**
 * Typed HTTP services, one per backend controller group.
 * Every method maps 1:1 to an existing Spring Boot endpoint. The comment above each
 * method gives the controller mapping and the role the backend requires.
 */
import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { APP_CONFIG } from '../config/app-config';
import {
  AdminAuditLogResponse, AuthenticationResponse, CancelRefundRequest, CompleteRefundRequest, ConfirmPaymentRequest,
  CreditAdjustmentRequest, CreditPackageRequest, CreditPackageResponse, DeleteJobRequest, RejectPaymentRequest,
  CreditTransactionResponse, JobApplicationResponse, JobRequest, JobResponse, JobStatus, MissionFull, NotificationResponse,
  OtpRequest, OtpSendResponse, OtpVerificationRequest, PaymentInstructionsResponse, PaymentProofRequest,
  PaymentRequest, PaymentResponse, PaymentStatus, PhoneChangeResponse,
  ProviderProfileRequest, ProviderProfileResponse, ProviderStatus, ProviderSummary, RatingRequest, RatingResponse,
  RefundRequest, RefundResponse, RefundReviewRequest, RefundStatus, RegistrationRequest, UserProfileUpdateRequest,
  UserResponse, UserSuspensionRequest, UserSuspensionResponse,
} from '../models/api.models';

abstract class Api {
  protected readonly http = inject(HttpClient);
  protected readonly base = inject(APP_CONFIG).apiBaseUrl;
}

/** AuthController — /api/auth (public) */
@Injectable({ providedIn: 'root' })
export class AuthApi extends Api {
  /** POST /api/auth/register/send-otp — the server forces purpose REGISTRATION */
  sendRegistrationOtp(phoneNumber: string): Observable<OtpSendResponse> {
    const body: OtpRequest = { phoneNumber, otpPurpose: 'REGISTRATION' };
    return this.http.post<OtpSendResponse>(`${this.base}/auth/register/send-otp`, body);
  }
  /** POST /api/auth/register — verifies the OTP and creates the account (201) */
  register(body: RegistrationRequest): Observable<AuthenticationResponse> {
    return this.http.post<AuthenticationResponse>(`${this.base}/auth/register`, body);
  }
  /** POST /api/auth/login — email + password */
  login(email: string, password: string): Observable<AuthenticationResponse> {
    return this.http.post<AuthenticationResponse>(`${this.base}/auth/login`, { email, password });
  }
  /** POST /api/auth/google/exchange — one-time code from /auth/google/callback → JWT */
  exchangeGoogleCode(code: string): Observable<AuthenticationResponse> {
    return this.http.post<AuthenticationResponse>(`${this.base}/auth/google/exchange`, { code });
  }
  /** POST /api/auth/google/link — proves ownership of the existing account (its password); needs the Google session cookie */
  linkGoogleAccount(password: string): Observable<AuthenticationResponse> {
    return this.http.post<AuthenticationResponse>(`${this.base}/auth/google/link`, { password }, { withCredentials: true });
  }
  /** POST /api/auth/google/complete-registration — needs the OAuth2 session cookie */
  completeGoogleRegistration(phoneNumber: string, otpCode: string): Observable<AuthenticationResponse> {
    const body: OtpVerificationRequest = { phoneNumber, otpCode, otpPurpose: 'REGISTRATION' };
    return this.http.post<AuthenticationResponse>(`${this.base}/auth/google/complete-registration`, body, { withCredentials: true });
  }
}

/** UserController + PhoneChangeController (authenticated) */
@Injectable({ providedIn: 'root' })
export class AccountApi extends Api {
  /** GET /api/users/me */
  me(): Observable<UserResponse> { return this.http.get<UserResponse>(`${this.base}/users/me`); }
  /** PUT /api/users/me */
  update(body: UserProfileUpdateRequest): Observable<UserResponse> { return this.http.put<UserResponse>(`${this.base}/users/me`, body); }
  /** POST /api/phone-changes/me */
  requestPhoneChange(newPhoneNumber: string): Observable<PhoneChangeResponse> {
    return this.http.post<PhoneChangeResponse>(`${this.base}/phone-changes/me`, { newPhoneNumber });
  }
  /** POST /api/phone-changes/me/verify?otpCode= */
  verifyPhoneChange(otpCode: string): Observable<PhoneChangeResponse> {
    return this.http.post<PhoneChangeResponse>(`${this.base}/phone-changes/me/verify`, null, { params: { otpCode } });
  }
  /** GET /api/phone-changes/me */
  phoneChanges(): Observable<PhoneChangeResponse[]> { return this.http.get<PhoneChangeResponse[]>(`${this.base}/phone-changes/me`); }
}

/** JobController — /api/jobs (authenticated) */
@Injectable({ providedIn: 'root' })
export class JobsApi extends Api {
  /** GET /api/jobs — every ACTIVE job */
  active(): Observable<JobResponse[]> { return this.http.get<JobResponse[]>(`${this.base}/jobs`); }
  /** GET /api/jobs/{id} */
  get(id: number): Observable<JobResponse> { return this.http.get<JobResponse>(`${this.base}/jobs/${id}`); }
  /** GET /api/jobs/me — the signed-in customer's jobs, all statuses */
  mine(): Observable<JobResponse[]> { return this.http.get<JobResponse[]>(`${this.base}/jobs/me`); }
  /** POST /api/jobs */
  create(body: JobRequest): Observable<JobResponse> { return this.http.post<JobResponse>(`${this.base}/jobs`, body); }
  /** PUT /api/jobs/{id} — owner only, active jobs only */
  update(id: number, body: JobRequest): Observable<JobResponse> { return this.http.put<JobResponse>(`${this.base}/jobs/${id}`, body); }
  /** DELETE /api/jobs/{id} — owner only (soft delete) */
  remove(id: number): Observable<void> { return this.http.delete<void>(`${this.base}/jobs/${id}`); }
}

/** JobApplicationController — /api/job-applications */
@Injectable({ providedIn: 'root' })
export class ApplicationsApi extends Api {
  /** POST /api/job-applications/jobs/{jobId} — SERVICE_PROVIDER, costs 1 credit */
  apply(jobId: number, message: string | null): Observable<JobApplicationResponse> {
    return this.http.post<JobApplicationResponse>(`${this.base}/job-applications/jobs/${jobId}`, { message: message || null });
  }
  /** GET /api/job-applications/me — SERVICE_PROVIDER */
  mine(): Observable<JobApplicationResponse[]> { return this.http.get<JobApplicationResponse[]>(`${this.base}/job-applications/me`); }
  /** GET /api/job-applications/jobs/{jobId} — CUSTOMER who owns the job */
  forJob(jobId: number): Observable<JobApplicationResponse[]> {
    return this.http.get<JobApplicationResponse[]>(`${this.base}/job-applications/jobs/${jobId}`);
  }
  /** PATCH /api/job-applications/{id}/accept — CUSTOMER */
  accept(id: number): Observable<JobApplicationResponse> { return this.http.patch<JobApplicationResponse>(`${this.base}/job-applications/${id}/accept`, null); }
  /** PATCH /api/job-applications/{id}/reject — CUSTOMER */
  reject(id: number): Observable<JobApplicationResponse> { return this.http.patch<JobApplicationResponse>(`${this.base}/job-applications/${id}/reject`, null); }
  /** PATCH /api/job-applications/{id}/withdraw — SERVICE_PROVIDER */
  withdraw(id: number): Observable<JobApplicationResponse> { return this.http.patch<JobApplicationResponse>(`${this.base}/job-applications/${id}/withdraw`, null); }
}

/** MissionController + RatingController */
@Injectable({ providedIn: 'root' })
export class MissionsApi extends Api {
  /** POST /api/missions/applications/{applicationId} — CUSTOMER, accepted application only */
  create(applicationId: number): Observable<MissionFull> { return this.http.post<MissionFull>(`${this.base}/missions/applications/${applicationId}`, null); }
  /** GET /api/missions/{id} — participants only */
  get(id: number): Observable<MissionFull> { return this.http.get<MissionFull>(`${this.base}/missions/${id}`); }
  /** PATCH /api/missions/{id}/start */
  start(id: number): Observable<MissionFull> { return this.http.patch<MissionFull>(`${this.base}/missions/${id}/start`, null); }
  /** PATCH /api/missions/{id}/cancellation?reason= */
  requestCancellation(id: number, reason: string): Observable<MissionFull> {
    return this.http.patch<MissionFull>(`${this.base}/missions/${id}/cancellation`, null, { params: { reason } });
  }
  /** PATCH /api/missions/{id}/cancellation/review?approved=&response= */
  reviewCancellation(id: number, approved: boolean, response: string | null): Observable<MissionFull> {
    let params = new HttpParams().set('approved', String(approved));
    if (response) params = params.set('response', response);
    return this.http.patch<MissionFull>(`${this.base}/missions/${id}/cancellation/review`, null, { params });
  }
  /** PATCH /api/missions/{id}/confirm-completion */
  confirmCompletion(id: number): Observable<MissionFull> { return this.http.patch<MissionFull>(`${this.base}/missions/${id}/confirm-completion`, null); }
  /** GET /api/ratings/missions/{id} */
  ratings(id: number): Observable<RatingResponse[]> { return this.http.get<RatingResponse[]>(`${this.base}/ratings/missions/${id}`); }
  /** POST /api/ratings/missions/{id} — completed missions only, once per participant */
  rate(id: number, body: RatingRequest): Observable<RatingResponse> { return this.http.post<RatingResponse>(`${this.base}/ratings/missions/${id}`, body); }
  /** GET /api/ratings/me — ratings the signed-in user has written */
  myRatings(): Observable<RatingResponse[]> { return this.http.get<RatingResponse[]>(`${this.base}/ratings/me`); }
}

/** ProviderProfileController — /api/provider-profiles (authenticated) */
@Injectable({ providedIn: 'root' })
export class ProvidersApi extends Api {
  /** GET /api/provider-profiles — public summaries */
  list(): Observable<ProviderSummary[]> { return this.http.get<ProviderSummary[]>(`${this.base}/provider-profiles`); }
  /** GET /api/provider-profiles/{id} */
  get(id: number): Observable<ProviderSummary> { return this.http.get<ProviderSummary>(`${this.base}/provider-profiles/${id}`); }
  /** GET /api/provider-profiles/me (404 when none) */
  mine(): Observable<ProviderProfileResponse> { return this.http.get<ProviderProfileResponse>(`${this.base}/provider-profiles/me`); }
  /** POST /api/provider-profiles/me */
  create(body: ProviderProfileRequest): Observable<ProviderProfileResponse> { return this.http.post<ProviderProfileResponse>(`${this.base}/provider-profiles/me`, body); }
  /** PUT /api/provider-profiles/me */
  update(body: ProviderProfileRequest): Observable<ProviderProfileResponse> { return this.http.put<ProviderProfileResponse>(`${this.base}/provider-profiles/me`, body); }
  /** POST /api/provider-profiles/me/activate — grants SERVICE_PROVIDER and the welcome credits */
  activate(): Observable<ProviderProfileResponse> { return this.http.post<ProviderProfileResponse>(`${this.base}/provider-profiles/me/activate`, null); }
}

/** CreditController, CreditPackageController, PaymentController, RefundController (SERVICE_PROVIDER) */
@Injectable({ providedIn: 'root' })
export class CreditsApi extends Api {
  /** GET /api/credits/me/balance */
  balance(): Observable<number> { return this.http.get<number>(`${this.base}/credits/me/balance`); }
  /** GET /api/credits/me/transactions */
  transactions(): Observable<CreditTransactionResponse[]> { return this.http.get<CreditTransactionResponse[]>(`${this.base}/credits/me/transactions`); }
  /** GET /api/credit-packages/active */
  activePackages(): Observable<CreditPackageResponse[]> { return this.http.get<CreditPackageResponse[]>(`${this.base}/credit-packages/active`); }
  /** GET /api/payments/instructions — official MTN / Orange account per method (null until configured) */
  paymentInstructions(): Observable<PaymentInstructionsResponse[]> {
    return this.http.get<PaymentInstructionsResponse[]>(`${this.base}/payments/instructions`);
  }
  /** POST /api/payments — creates a PENDING manual payment (503 while the method is not configured) */
  initPayment(body: PaymentRequest): Observable<PaymentResponse> { return this.http.post<PaymentResponse>(`${this.base}/payments`, body); }
  /** GET /api/payments/me — newest first */
  myPayments(): Observable<PaymentResponse[]> { return this.http.get<PaymentResponse[]>(`${this.base}/payments/me`); }
  /** GET /api/payments/{id} */
  payment(id: number): Observable<PaymentResponse> { return this.http.get<PaymentResponse>(`${this.base}/payments/${id}`); }
  /** PATCH /api/payments/{id}/proof — the MTN / Orange transaction ID (can be corrected while pending) */
  submitProof(id: number, body: PaymentProofRequest): Observable<PaymentResponse> {
    return this.http.patch<PaymentResponse>(`${this.base}/payments/${id}/proof`, body);
  }
  /** POST /api/refunds */
  requestRefund(body: RefundRequest): Observable<RefundResponse> { return this.http.post<RefundResponse>(`${this.base}/refunds`, body); }
  /** GET /api/refunds/me */
  myRefunds(): Observable<RefundResponse[]> { return this.http.get<RefundResponse[]>(`${this.base}/refunds/me`); }
}

/** NotificationController — /api/notifications (authenticated) */
@Injectable({ providedIn: 'root' })
export class NotificationsApi extends Api {
  list(): Observable<NotificationResponse[]> { return this.http.get<NotificationResponse[]>(`${this.base}/notifications/me`); }
  unreadCount(): Observable<number> { return this.http.get<number>(`${this.base}/notifications/me/unread/count`); }
  markRead(id: number): Observable<NotificationResponse> { return this.http.patch<NotificationResponse>(`${this.base}/notifications/${id}/read`, null); }
  markAllRead(): Observable<void> { return this.http.patch<void>(`${this.base}/notifications/me/read-all`, null); }
  remove(id: number): Observable<void> { return this.http.delete<void>(`${this.base}/notifications/${id}`); }
}

/** AdminController, AdminAuditLogController, CreditPackageController, PhoneChangeController (ADMIN) */
@Injectable({ providedIn: 'root' })
export class AdminApi extends Api {
  private get a() { return `${this.base}/admin`; }
  users(): Observable<UserResponse[]> { return this.http.get<UserResponse[]>(`${this.a}/users`); }
  user(id: number): Observable<UserResponse> { return this.http.get<UserResponse>(`${this.a}/users/${id}`); }
  suspendUser(id: number, body: UserSuspensionRequest): Observable<UserSuspensionResponse> {
    return this.http.post<UserSuspensionResponse>(`${this.a}/users/${id}/suspend`, body);
  }
  reactivateUser(id: number): Observable<UserSuspensionResponse> { return this.http.patch<UserSuspensionResponse>(`${this.a}/users/${id}/reactivate`, null); }
  suspensions(userId: number): Observable<UserSuspensionResponse[]> { return this.http.get<UserSuspensionResponse[]>(`${this.a}/users/${userId}/suspensions`); }
  activeSuspensions(): Observable<UserSuspensionResponse[]> { return this.http.get<UserSuspensionResponse[]>(`${this.a}/suspensions/active`); }

  providers(): Observable<ProviderProfileResponse[]> { return this.http.get<ProviderProfileResponse[]>(`${this.a}/provider-profiles`); }
  providersByStatus(s: ProviderStatus): Observable<ProviderProfileResponse[]> { return this.http.get<ProviderProfileResponse[]>(`${this.a}/provider-profiles/status/${s}`); }
  suspendProvider(id: number): Observable<ProviderProfileResponse> { return this.http.patch<ProviderProfileResponse>(`${this.a}/provider-profiles/${id}/suspend`, null); }
  adjustCredits(providerProfileId: number, body: CreditAdjustmentRequest): Observable<CreditTransactionResponse> {
    return this.http.patch<CreditTransactionResponse>(`${this.a}/provider-profiles/${providerProfileId}/credits`, body);
  }

  jobsByStatus(s: JobStatus): Observable<JobResponse[]> { return this.http.get<JobResponse[]>(`${this.a}/jobs/status/${s}`); }
  suspendJob(id: number, reason: string): Observable<JobResponse> { return this.http.patch<JobResponse>(`${this.a}/jobs/${id}/suspend`, null, { params: { reason } }); }
  reactivateJob(id: number): Observable<JobResponse> { return this.http.patch<JobResponse>(`${this.a}/jobs/${id}/reactivate`, null); }
  /** DELETE /api/admin/jobs/{id} — soft delete; pending applicants get their credit back */
  deleteJob(id: number, body: DeleteJobRequest): Observable<JobResponse> {
    return this.http.delete<JobResponse>(`${this.a}/jobs/${id}`, { body });
  }

  packages(): Observable<CreditPackageResponse[]> { return this.http.get<CreditPackageResponse[]>(`${this.base}/credit-packages`); }
  createPackage(body: CreditPackageRequest): Observable<CreditPackageResponse> { return this.http.post<CreditPackageResponse>(`${this.a}/credit-packages`, body); }
  updatePackage(id: number, body: CreditPackageRequest): Observable<CreditPackageResponse> { return this.http.put<CreditPackageResponse>(`${this.a}/credit-packages/${id}`, body); }
  setPackageActive(id: number, active: boolean): Observable<CreditPackageResponse> {
    return this.http.patch<CreditPackageResponse>(`${this.a}/credit-packages/${id}/${active ? 'activate' : 'deactivate'}`, null);
  }

  payments(): Observable<PaymentResponse[]> { return this.http.get<PaymentResponse[]>(`${this.a}/payments`); }
  paymentsByStatus(s: PaymentStatus): Observable<PaymentResponse[]> { return this.http.get<PaymentResponse[]>(`${this.a}/payments/status/${s}`); }
  /** PATCH /api/admin/payments/{id}/confirm — adds the credits once */
  confirmPayment(id: number, body: ConfirmPaymentRequest): Observable<PaymentResponse> {
    return this.http.patch<PaymentResponse>(`${this.a}/payments/${id}/confirm`, body);
  }
  /** PATCH /api/admin/payments/{id}/reject */
  rejectPayment(id: number, body: RejectPaymentRequest): Observable<PaymentResponse> {
    return this.http.patch<PaymentResponse>(`${this.a}/payments/${id}/reject`, body);
  }

  refunds(): Observable<RefundResponse[]> { return this.http.get<RefundResponse[]>(`${this.a}/refunds`); }
  refundsByStatus(s: RefundStatus): Observable<RefundResponse[]> { return this.http.get<RefundResponse[]>(`${this.a}/refunds/status/${s}`); }
  /** PATCH /api/admin/refunds/{id}/review — a reason is required for both decisions */
  reviewRefund(id: number, body: RefundReviewRequest): Observable<RefundResponse> { return this.http.patch<RefundResponse>(`${this.a}/refunds/${id}/review`, body); }
  /** PATCH /api/refunds/{id}/complete — after the money has actually been sent back */
  completeRefund(id: number, body: CompleteRefundRequest): Observable<RefundResponse> {
    return this.http.patch<RefundResponse>(`${this.base}/refunds/${id}/complete`, body);
  }
  /** PATCH /api/refunds/{id}/cancel — an approved refund, before any money was sent */
  cancelRefund(id: number, body: CancelRefundRequest): Observable<RefundResponse> {
    return this.http.patch<RefundResponse>(`${this.base}/refunds/${id}/cancel`, body);
  }

  auditLogs(): Observable<AdminAuditLogResponse[]> { return this.http.get<AdminAuditLogResponse[]>(`${this.a}/audit-logs`); }

  phoneChanges(status: 'PENDING' | 'APPROVED' | 'REJECTED'): Observable<PhoneChangeResponse[]> {
    return this.http.get<PhoneChangeResponse[]>(`${this.base}/phone-changes/admin`, { params: { status } });
  }
  reviewPhoneChange(id: number, approved: boolean, adminResponse: string | null): Observable<PhoneChangeResponse> {
    let params = new HttpParams().set('approved', String(approved));
    if (adminResponse) params = params.set('adminResponse', adminResponse);
    return this.http.patch<PhoneChangeResponse>(`${this.base}/phone-changes/admin/${id}/review`, null, { params });
  }
}
