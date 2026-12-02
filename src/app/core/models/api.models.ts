/**
 * TypeScript mirror of the Spring Boot DTOs and enums (package MbemX2.example.JobForMe).
 * Java LocalDateTime/LocalDate travel as ISO-8601 strings and BigDecimal as a number.
 * Keep this file in sync with the backend. Fields marked "proposed" exist only in
 * docs/API_CONTRACTS.md, not in the current backend.
 */

export type RoleName = 'CUSTOMER' | 'SERVICE_PROVIDER' | 'ADMIN';
export type AccountStatus = 'ACTIVE' | 'SUSPENDED';
export type JobCategory =
  | 'CLEANING' | 'PLUMBING' | 'ELECTRICITY' | 'PAINTING' | 'MASONRY' | 'DELIVERY'
  | 'BABYSITTING' | 'GARDENING' | 'MECHANICS' | 'IT_SERVICES' | 'SEWING' | 'OTHER';
export type JobStatus = 'ACTIVE' | 'SUSPENDED' | 'EXPIRED' | 'DELETED' | 'FILLED';
export type ApplicationStatus = 'PENDING' | 'ACCEPTED' | 'REJECTED' | 'WITHDRAWN' | 'CLOSED';
export type MissionStatus = 'AGREED' | 'IN_PROGRESS' | 'COMPLETION_PENDING' | 'COMPLETED' | 'CANCELLATION_PENDING' | 'CANCELLED';
export type ProviderStatus = 'INCOMPLETE' | 'ACTIVE' | 'SUSPENDED';
export type PaymentMethod = 'MTN_MOBILE_MONEY' | 'ORANGE_MONEY';
export type PaymentStatus = 'PENDING' | 'SUCCESSFUL' | 'FAILED' | 'CANCELLED' | 'REFUNDED';
export type RefundStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'COMPLETED' | 'CANCELLED';
export type TransactionType = 'INITIAL_BONUS' | 'CREDIT_PURCHASE' | 'JOB_APPLICATION' | 'ADMIN_ADJUSTMENT' | 'REFUND' | 'PROMOTIONAL_CREDIT';
export type NotificationType =
  | 'NEW_APPLICATION' | 'APPLICATION_ACCEPTED' | 'APPLICATION_REJECTED' | 'NEW_MISSION' | 'MISSION_UPDATED'
  | 'MISSION_COMPLETED' | 'CANCELLATION_REQUEST' | 'PAYMENT_SUCCESSFUL' | 'CREDIT_RECEIVED' | 'JOB_EXPIRING'
  | 'JOB_EXPIRED' | 'ACCOUNT_SUSPENDED' | 'GENERAL';
export type OtpPurpose = 'REGISTRATION' | 'LOGIN' | 'PHONE_NUMBER_CHANGE' | 'PASSWORD_RESET';

/** Error body produced by GlobalExceptionHandler (ApiErrorResponse). */
export interface ApiErrorResponse {
  timestamp: string;
  status: number;
  error: string;
  message: string;
  path: string;
  validationErrors: Record<string, string>;
  /** proposed (B9): machine-readable code used to pick a translated message */
  code?: string;
}

export interface AuthenticationResponse {
  accessToken: string;
  tokenType: 'Bearer';
  expiresIn: number;
  userId: number;
  fullName: string;
  phoneNumber: string;
  email: string | null;
  roles: RoleName[];
}

export interface UserSummary { id: number; fullName: string; profilePhoto: string | null; }

export interface UserResponse {
  id: number;
  fullName: string;
  phoneNumber: string;
  email: string | null;
  profilePhoto: string | null;
  accountStatus: AccountStatus;
  roles: RoleName[];
  createdAt: string;
}

export interface JobResponse {
  id: number;
  customer: UserSummary;
  title: string;
  description: string;
  category: JobCategory;
  neighborhood: string;
  desiredDate: string | null;
  budget: number;
  status: JobStatus;
  photoUrls: string[];
  expiresAt: string | null;
  createdAt: string;
  /** proposed (B6) */
  applicationsCount?: number;
  /** proposed (B6) */
  viewsCount?: number;
}

export interface ProviderSummary {
  id: number;
  fullName: string;
  profilePhoto: string | null;
  neighborhood: string;
  skills: string[];
  /** proposed (B7) */
  averageRating?: number | null;
  /** proposed (B7) */
  ratingsCount?: number;
  /** proposed (B7) */
  completedMissions?: number;
  /** proposed (B7) */
  available?: boolean;
}

export interface ProviderProfileResponse {
  id: number;
  userId: number;
  neighborhood: string;
  skills: string[];
  providerStatus: ProviderStatus;
  creditsBalance: number;
  createdAt: string;
}

export interface JobApplicationResponse {
  id: number;
  job: Pick<JobResponse, 'id' | 'customer' | 'title' | 'category' | 'neighborhood' | 'budget' | 'status' | 'photoUrls' | 'createdAt'>;
  provider: ProviderSummary;
  message: string | null;
  status: ApplicationStatus;
  appliedAt: string;
  updatedAt: string | null;
}

export interface MissionResponse {
  id: number;
  applicationId: number;
  missionStatus: MissionStatus;
  customerConfirmedCompletion: boolean;
  providerConfirmedCompletion: boolean;
  startedAt: string | null;
  completedAt: string | null;
  createdAt: string;
  /** proposed (B2) */
  job?: { id: number; title: string; category: JobCategory };
  /** proposed (B2) */
  customer?: UserSummary;
  /** proposed (B2) */
  provider?: UserSummary;
}

export interface CreditPackageResponse {
  id: number;
  name: string;
  description: string | null;
  creditQuantity: number;
  price: number;
  active: boolean;
  createdAt: string;
}

export interface CreditTransactionResponse {
  id: number;
  transactionType: TransactionType;
  creditAmount: number;
  balanceAfter: number;
  description: string;
  createdAt: string;
}

/** PaymentResponseDto. Payments are manual Mobile Money transfers checked by an administrator. */
export interface PaymentResponse {
  id: number;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  amount: number;
  creditsToReceive: number;
  transactionReference: string;
  paidAt: string | null;
  createdAt: string;
  paymentPhoneNumber: string | null;
  /** MTN / Orange transaction ID submitted by the provider (normalised by the server) */
  operatorTransactionId: string | null;
  proofSubmittedAt: string | null;
  reviewedAt: string | null;
  /** administrator's note, or the rejection reason when the payment FAILED */
  reviewNote: string | null;
  refundedAt: string | null;
}

/** PaymentInstructionsResponseDto: one per method; details are null while the method is unavailable. */
export interface PaymentInstructionsResponse {
  paymentMethod: PaymentMethod;
  available: boolean;
  accountName: string | null;
  accountNumber: string | null;
  instructionsFr: string | null;
  instructionsEn: string | null;
}

export interface RefundResponse {
  id: number;
  paymentId: number;
  amount: number;
  reason: string;
  status: RefundStatus;
  adminResponse: string | null;
  createdAt: string;
  reviewedAt: string | null;
  paymentTransactionReference: string | null;
  creditsToReverse: number | null;
  completedAt: string | null;
  refundOperatorTransactionId: string | null;
  refundedAmount: number | null;
  refundedCurrency: string | null;
  completionNote: string | null;
  cancelledAt: string | null;
  cancellationReason: string | null;
}

export interface NotificationResponse {
  id: number;
  notificationType: NotificationType;
  notificationChannel: 'IN_APP' | 'SMS';
  message: string;
  read: boolean;
  createdAt: string;
  readAt: string | null;
  /** stable key of the text (null for older notifications) */
  messageKey: string | null;
  messageParams: Record<string, string>;
}

export interface AdminAuditLogResponse {
  id: number;
  admin: UserSummary;
  action: string;
  targetType: string;
  targetId: number;
  description: string;
  ipAddress: string | null;
  createdAt: string;
}

/* ---------- Request DTOs (exact field names from the backend records) ---------- */

/** RegistrationRequestDto */
export interface RegistrationRequest {
  fullName: string;
  email: string;
  password: string;
  phoneNumber: string;
  otpCode: string;
}
/** OtpRequestDto */
export interface OtpRequest { phoneNumber: string; otpPurpose: OtpPurpose; }
/** OtpVerificationRequestDto */
export interface OtpVerificationRequest { phoneNumber: string; otpCode: string; otpPurpose: OtpPurpose; }
/** OtpSendResponseDto */
export interface OtpSendResponse { success: boolean; message: string; resendAvailableAt: string | null; expiresAt: string | null; }
/** JobCreateRequestDto / JobUpdateRequestDto */
export interface JobRequest {
  title: string;
  description: string;
  category: JobCategory;
  neighborhood: string;
  desiredDate: string | null;
  budget: number;
}
/** UserProfileUpdateRequestDto */
export interface UserProfileUpdateRequest { fullName: string; email: string | null; profilePhoto: string | null; }
/** ProviderProfileRequestDto */
export interface ProviderProfileRequest { neighborhood: string; skills: string[]; }
/** PaymentRequestDto */
export interface PaymentRequest { paymentMethod: PaymentMethod; paymentPhoneNumber: string; creditPackageId: number; }
/** RefundRequestDto */
export interface RefundRequest { paymentId: number; reason: string; }
/** RatingRequestDto */
export interface RatingRequest { score: number; comment: string | null; }
/** CreditPackageRequestDto */
export interface CreditPackageRequest { name: string; description: string | null; creditQuantity: number; price: number; active: boolean; }
/** CreditAdjustmentRequestDto */
export interface CreditAdjustmentRequest { amount: number; addCredits: boolean; reason: string; }
/** RefundReviewRequestDto — a reason is required for both decisions */
export interface RefundReviewRequest { decision: 'APPROVED' | 'REJECTED'; adminResponse: string; }
/** PaymentProofRequestDto */
export interface PaymentProofRequest { operatorTransactionId: string; }
/** ConfirmPaymentRequestDto — amountReceived must equal the payment amount */
export interface ConfirmPaymentRequest { operatorTransactionId: string | null; amountReceived: number; note: string | null; }
/** RejectPaymentRequestDto — 5 to 500 characters */
export interface RejectPaymentRequest { reason: string; }
/** CompleteRefundRequestDto — full refunds in XAF only */
export interface CompleteRefundRequest { refundOperatorTransactionId: string; amountRefunded: number; currency: 'XAF'; note: string | null; }
/** CancelRefundRequestDto */
export interface CancelRefundRequest { reason: string; }
/** DeleteJobRequestDto (admin) */
export interface DeleteJobRequest { reason: string; }
/** UserSuspensionRequestDto (Admin) */
export interface UserSuspensionRequest { reason: string; suspensionEndsAt: string | null; }

/* ---------- Other response DTOs ---------- */

export interface RatingResponse { id: number; reviewer: UserSummary; score: number; comment: string | null; createdAt: string; }
export interface PhoneChangeResponse {
  id: number; oldPhoneNumber: string; newPhoneNumber: string; newPhoneVerified: boolean;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | string; adminResponse: string | null; createdAt: string; reviewedAt: string | null;
}
export interface UserSuspensionResponse {
  id: number; user: UserSummary; reason: string; admin: UserSummary; suspendedAt: string;
  suspensionEndsAt: string | null; reactivatedAt: string | null; active: boolean;
}
export interface MissionFull extends MissionResponse {
  cancellationRequestedById: number | null;
  cancellationReason: string | null;
  cancellationResponse: string | null;
  cancellationReviewedById: number | null;
  cancellationReviewedAt: string | null;
  updatedAt: string | null;
}

/** proposed (B8) */
export interface AdminDashboardStats {
  period: { from: string; to: string };
  users: { total: number; customers: number; providers: number; newInPeriod: number };
  jobs: { active: number; filled: number; suspended: number; postedInPeriod: number };
  applications: { inPeriod: number; acceptanceRate: number };
  missions: { inProgress: number; completedInPeriod: number };
  credits: { soldInPeriod: number; consumedInPeriod: number };
  revenue: { totalInPeriod: number; currency: 'XAF'; byDay: { date: string; amount: number }[] };
  paymentsByStatus: Record<PaymentStatus, number>;
}
