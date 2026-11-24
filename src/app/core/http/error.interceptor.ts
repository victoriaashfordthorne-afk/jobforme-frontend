import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { AuthStore } from '../auth/auth.store';
import { ApiErrorResponse } from '../models/api.models';
import { keyForApiMessage } from './api-messages';

/** Normalised error handed to components: a translation key, the HTTP status and field errors. */
export class AppError extends Error {
  constructor(
    readonly messageKey: string,
    readonly status: number,
    readonly serverMessage?: string,
    readonly validationErrors: Record<string, string> = {},
  ) {
    super(serverMessage ?? messageKey);
  }
}

function statusKey(status: number): string {
  switch (status) {
    case 0: return 'errors.network';
    case 400: return 'errors.badRequest';
    case 401: return 'errors.unauthorized';
    case 403: return 'errors.forbidden';
    case 404: return 'errors.notFound';
    case 409: return 'errors.conflict';
    case 422: return 'errors.unprocessable';
    case 429: return 'errors.tooManyRequests';
    default: return status >= 500 ? 'errors.server' : 'errors.badRequest';
  }
}

/**
 * - 401 on an authenticated call: the session is over. Clear it and open the
 *   session-expired page with a return URL. (Login and registration 401s are left to the form.)
 * - Every error becomes an AppError whose message key is chosen from the backend message
 *   when it is known, otherwise from the HTTP status. The backend currently returns some
 *   business rules as 500, which the message table still translates correctly.
 */
export const errorInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthStore);
  const router = inject(Router);

  return next(req).pipe(
    catchError((err: unknown) => {
      if (!(err instanceof HttpErrorResponse)) return throwError(() => err);
      const body = (typeof err.error === 'object' && err.error ? err.error : {}) as Partial<ApiErrorResponse>;

      if (err.status === 401 && req.headers.has('Authorization')) {
        auth.signOut();
        const current = router.url;
        if (!current.startsWith('/session-expired')) {
          void router.navigate(['/session-expired'], { queryParams: { returnUrl: current } });
        }
      }

      const key = keyForApiMessage(body.message) ?? statusKey(err.status);
      return throwError(() => new AppError(key, err.status, body.message, body.validationErrors ?? {}));
    }),
  );
};
