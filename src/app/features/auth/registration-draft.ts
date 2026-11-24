import { Injectable, signal } from '@angular/core';

export interface Draft {
  fullName: string;
  email: string;
  password: string;
  phoneNumber: string;
  resendAvailableAt: string | null;
  expiresAt: string | null;
}

/**
 * Holds the registration details between the "Create account" page and the OTP page.
 * Memory only: the password is never written to browser storage. Reloading the OTP page
 * sends the user back to the first step.
 */
@Injectable({ providedIn: 'root' })
export class RegistrationDraft {
  readonly draft = signal<Draft | null>(null);
  clear() {
    this.draft.set(null);
  }
}
