import { InjectionToken } from '@angular/core';
import { environment } from '../../../environments/environment';

/**
 * Runtime configuration for the JobForMe web client.
 *
 * `features` switches on screens whose backend endpoints are specified in
 * docs/API_CONTRACTS.md but not implemented yet. While a flag is false the
 * matching entry point is hidden, so users never see a control that can't work.
 */
export interface AppConfig {
  apiBaseUrl: string;
  /** Address shown on the Contact page; empty until Mbemnova provides one. */
  supportEmail: string;
  features: {
    phoneOtpLogin: boolean;   // A1: POST /api/auth/login/send-otp + verify-otp
    googleSignIn: boolean;    // A4: OAuth2 success handler redirects back to the SPA
    missionsList: boolean;    // B2: GET /api/missions/me
    paymentHistory: boolean;  // B1: GET /api/payments/me
  };
}

export const APP_CONFIG = new InjectionToken<AppConfig>('APP_CONFIG');

export const appConfigValue: AppConfig = {
  // '/api' in development (dev proxy); https://jobforme-bh3z.onrender.com/api in the production build.
  apiBaseUrl: `${environment.backendOrigin}/api`,
  supportEmail: '',
  features: {
    phoneOtpLogin: false,
    googleSignIn: true,       // backend redirects to /auth/google/callback (one-time code)
    missionsList: false,
    paymentHistory: true,     // GET /api/payments/me exists since backend step 3
  },
};
