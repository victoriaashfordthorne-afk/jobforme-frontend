import { inject } from '@angular/core';
import { CanMatchFn, Router } from '@angular/router';
import { catchError, map, of } from 'rxjs';
import { RoleName } from '../models/api.models';
import { AuthStore } from './auth.store';

/**
 * Lets a route match only for a signed-in user (and, if roles are given, one of those roles).
 * Signed-out users go to the login page with a return URL. The backend still enforces access
 * on every endpoint; this guard only keeps people out of screens they can't use.
 *
 * The roles saved at sign-in can be out of date (for example an account made administrator
 * after signing in), so a user without the role is checked against GET /api/users/me, which
 * reads the roles from the database, before being sent away.
 */
export function authGuard(...roles: RoleName[]): CanMatchFn {
  return (_route, segments) => {
    const auth = inject(AuthStore);
    const router = inject(Router);
    if (!auth.isAuthenticated()) {
      const returnUrl = '/' + segments.map((s) => s.path).join('/');
      return router.createUrlTree(['/login'], { queryParams: { returnUrl } });
    }
    if (!roles.length || roles.some((r) => auth.hasRole(r))) return true;
    return auth.refreshRoles().pipe(
      map((current) => (roles.some((r) => current.includes(r)) ? true : router.createUrlTree([auth.homeUrl()]))),
      catchError(() => of(router.createUrlTree([auth.homeUrl()]))),
    );
  };
}

/**
 * Provider-only pages: users who haven't activated a provider profile go to onboarding.
 * The stored roles can be out of date (activation in progress, another tab, a reload before the
 * refresh finished), so a user who isn't marked as a provider is checked with the backend first.
 */
export const providerOnly: CanMatchFn = () => {
  const auth = inject(AuthStore);
  if (auth.isProvider()) return true;
  const onboarding = inject(Router).createUrlTree(['/dashboard/provider/profile']);
  if (!auth.isAuthenticated()) return onboarding;
  return auth.refreshRoles().pipe(
    map((roles) => (roles.includes('SERVICE_PROVIDER') ? true : onboarding)),
    catchError(() => of(onboarding)),
  );
};

/** Sends signed-in users away from the login and registration pages. */
export const guestGuard: CanMatchFn = () => {
  const auth = inject(AuthStore);
  return auth.isAuthenticated() ? inject(Router).createUrlTree([auth.homeUrl()]) : true;
};
