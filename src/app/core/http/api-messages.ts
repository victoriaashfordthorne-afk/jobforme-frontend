/**
 * The backend returns business errors as English sentences (ApiErrorResponse.message).
 * This table maps each one a user can meet to a translation key, so the message is shown
 * in the interface language. Unknown messages fall back to a generic text for the HTTP status.
 * When the backend adds error codes (API_CONTRACTS.md §B9), switch to the `code` field.
 */
const MESSAGE_KEYS: Record<string, string> = {
  'Invalid email or password.': 'apiErr.badCredentials',
  'Email and password are required.': 'apiErr.badCredentials',
  'Your account is suspended. Please contact support.': 'apiErr.accountSuspended',
  'An account already exists with this phone number.': 'apiErr.phoneTaken',
  'This phone number is already registered.': 'apiErr.phoneTaken',
  'This phone number is already registered by another user.': 'apiErr.phoneTaken',
  'An account already exists with this email address.': 'apiErr.emailTaken',
  'No account exists with this phone number.': 'apiErr.phoneUnknown',
  'Invalid, expired or blocked OTP.': 'apiErr.otpInvalid',
  'Invalid or expired OTP.': 'apiErr.otpInvalid',
  'OTP has expired.': 'apiErr.otpExpired',
  'OTP requests are temporarily blocked. Please try again later.': 'apiErr.otpBlocked',
  'OTP verification is temporarily blocked.': 'apiErr.otpBlocked',
  'Please wait 60 seconds before requesting another OTP.': 'apiErr.otpWait',
  'Please wait before requesting another OTP.': 'apiErr.otpWait',
  'A recent, unused OTP verification is required.': 'apiErr.otpInvalid',
  'SMS provider is not configured.': 'apiErr.smsUnavailable',
  'Your Google registration session has expired. Please sign in with Google again.': 'apiErr.googleSession',
  'Google registration information is incomplete. Please sign in with Google again.': 'apiErr.googleSession',
  'This account is already linked to another Google account.': 'apiErr.googleLinked',
  'A pending phone change request already exists for this number.': 'apiErr.phoneChangePending',
  'New phone number must be different from the current number.': 'apiErr.phoneSame',
  'No pending phone change request was found.': 'apiErr.phoneChangeNone',

  'Job not found.': 'apiErr.jobNotFound',
  'Active job not found.': 'apiErr.jobNotFound',
  'Only active jobs can be updated.': 'apiErr.jobNotEditable',
  'You are not allowed to update this job.': 'apiErr.notYours',
  'You are not allowed to delete this job.': 'apiErr.notYours',
  'Job is already deleted.': 'apiErr.jobDeleted',
  'This job is not active.': 'apiErr.jobNotActive',
  'You cannot apply for a job that is not active.': 'apiErr.jobNotActive',
  'This job already has an accepted provider.': 'apiErr.jobHasProvider',
  'You cannot apply for your own job.': 'apiErr.ownJob',
  'You have already applied for this job.': 'apiErr.alreadyApplied',
  'Insufficient credits to apply for this job.': 'apiErr.noCredits',
  'Complete your provider profile first.': 'apiErr.profileIncomplete',
  'Your provider profile must be active to apply.': 'apiErr.profileInactive',
  'Only pending applications can be accepted.': 'apiErr.appNotPending',
  'Only pending applications can be rejected.': 'apiErr.appNotPending',
  'Only pending applications can be withdrawn.': 'apiErr.appNotPending',
  'Application not found.': 'apiErr.appNotFound',
  'Job application not found.': 'apiErr.appNotFound',

  'A mission already exists for this application.': 'apiErr.missionExists',
  'A mission can only be created from an accepted application.': 'apiErr.missionNeedsAccepted',
  'Only an agreed mission can be started.': 'apiErr.missionNotAgreed',
  'Only an ongoing mission can be marked as completed.': 'apiErr.missionNotOngoing',
  'Cancellation can only be requested for an agreed or ongoing mission.': 'apiErr.missionNotCancellable',
  'There is no pending cancellation request to review.': 'apiErr.noCancellation',
  'The requester cannot review their own cancellation request.': 'apiErr.ownCancellation',
  'The customer has already confirmed completion.': 'apiErr.alreadyConfirmed',
  'The provider has already confirmed completion.': 'apiErr.alreadyConfirmed',
  'You are not authorized to access this mission.': 'apiErr.missionForbidden',
  'A mission can only be rated after completion.': 'apiErr.rateAfterCompletion',
  'You have already submitted a rating for this mission.': 'apiErr.alreadyRated',

  'This user already has a provider profile.': 'apiErr.profileExists',
  'Provider profile not found.': 'apiErr.noProviderProfile',
  'Provider profile not found for this user.': 'apiErr.noProviderProfile',
  'Upload a profile photo before activating your provider profile.': 'apiErr.needPhoto',
  'Provide your neighborhood before activating your provider profile.': 'apiErr.needArea',
  'Select at least one skill before activating your provider profile.': 'apiErr.needSkill',
  'A suspended provider profile cannot be activated directly.': 'apiErr.profileSuspended',
  'You must create a provider profile before purchasing credits.': 'apiErr.noProviderProfile',
  'This credit package is currently unavailable.': 'apiErr.packageUnavailable',
  'Credit package not found.': 'apiErr.packageUnavailable',
  'A refund request already exists for this payment.': 'apiErr.refundExists',
  'Only successful payments can be refunded.': 'apiErr.refundNotAllowed',
  'Payment not found.': 'apiErr.paymentNotFound',

  'Administrator accounts cannot be suspended through this operation.': 'apiErr.adminNotSuspendable',
  'This user account is already suspended.': 'apiErr.alreadySuspended',
  'No active suspension was found for this user.': 'apiErr.notSuspended',
  'Suspension end must be in the future.': 'apiErr.suspensionPast',
  'Only active jobs can be suspended.': 'apiErr.jobNotActive',
  'Only suspended jobs can be reactivated.': 'apiErr.jobNotSuspended',
  'This job has expired and cannot be reactivated.': 'apiErr.jobExpired',
  'Only active provider profiles can be suspended.': 'apiErr.providerNotActive',
  'Only pending refund requests can be approved.': 'apiErr.refundNotPending',
  'Only pending refund requests can be rejected.': 'apiErr.refundNotPending',
  'Only approved refunds can be marked as completed.': 'apiErr.refundNotApproved',
  'A reason for rejecting the refund is required.': 'apiErr.reasonRequired',
  'This request has already been reviewed.': 'apiErr.alreadyReviewed',
  'Credit adjustment cannot be zero.': 'apiErr.adjustmentZero',
  'Credit deduction must be greater than zero.': 'apiErr.adjustmentZero',
};

/** Messages that start with a fixed prefix followed by an id. */
const PREFIX_KEYS: [string, string][] = [
  ['Mission not found', 'apiErr.missionNotFound'],
  ['Payment not found', 'apiErr.paymentNotFound'],
  ['User not found', 'apiErr.userNotFound'],
  ['Provider profile not found', 'apiErr.noProviderProfile'],
];

export function keyForApiMessage(message: string | undefined | null): string | null {
  if (!message) return null;
  const exact = MESSAGE_KEYS[message.trim()];
  if (exact) return exact;
  return PREFIX_KEYS.find(([p]) => message.startsWith(p))?.[1] ?? null;
}
