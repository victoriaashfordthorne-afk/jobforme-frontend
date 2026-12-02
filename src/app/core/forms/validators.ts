import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';

/** Same rule as the backend DTOs: ^\+[1-9]\d{7,14}$ (E.164). */
export const PHONE_PATTERN = /^\+[1-9]\d{7,14}$/;
export const OTP_PATTERN = /^\d{6}$/;

/** Normalises what people type ("6 90 12 34 56", "0690123456") into +237… when no country code is given. */
export function normalisePhone(raw: string): string {
  const compact = (raw ?? '').replace(/[\s.\-()]/g, '');
  if (compact.startsWith('+')) return compact;
  if (compact.startsWith('00')) return '+' + compact.slice(2);
  if (/^237\d{9}$/.test(compact)) return '+' + compact;
  if (/^\d{9}$/.test(compact)) return '+237' + compact;
  return compact;
}

export const phoneValidator: ValidatorFn = (c: AbstractControl): ValidationErrors | null =>
  !c.value || PHONE_PATTERN.test(normalisePhone(String(c.value))) ? null : { phone: true };

export const otpValidator: ValidatorFn = (c: AbstractControl): ValidationErrors | null =>
  !c.value || OTP_PATTERN.test(String(c.value)) ? null : { otp: true };

/** A date (yyyy-mm-dd) that is today or later. */
export const notPastDate: ValidatorFn = (c: AbstractControl): ValidationErrors | null => {
  if (!c.value) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return new Date(String(c.value)) < today ? { future: true } : null;
};

/** A date-time that is strictly in the future. */
export const futureDateTime: ValidatorFn = (c: AbstractControl): ValidationErrors | null =>
  !c.value || new Date(String(c.value)).getTime() > Date.now() ? null : { future: true };

/**
 * MTN / Orange transaction ID, same rule as the backend (OperatorTransactionIdService):
 * spaces are removed and letters upper-cased, then 4 to 100 of A-Z 0-9 . _ / -
 */
export const OPERATOR_TX_PATTERN = /^[A-Z0-9._/-]{4,100}$/;
export function normaliseOperatorTransactionId(raw: string): string {
  return (raw ?? '').replace(/\s+/g, '').toUpperCase();
}
export const operatorTransactionIdValidator: ValidatorFn = (c: AbstractControl): ValidationErrors | null =>
  !c.value || OPERATOR_TX_PATTERN.test(normaliseOperatorTransactionId(String(c.value))) ? null : { txId: true };

/** Required, and not only spaces (reported as "required"). */
export const requiredText: ValidatorFn = (c: AbstractControl): ValidationErrors | null =>
  String(c.value ?? '').trim() ? null : { required: true };
