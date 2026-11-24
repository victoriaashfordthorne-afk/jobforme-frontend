import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { AuthStore } from '../auth/auth.store';
import { APP_CONFIG } from '../config/app-config';

/** Adds the Bearer token to calls to our own API only. Third-party URLs never receive it. */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const token = inject(AuthStore).token();
  const apiBase = inject(APP_CONFIG).apiBaseUrl;
  if (!token || !req.url.startsWith(apiBase)) return next(req);
  return next(req.clone({ setHeaders: { Authorization: `Bearer ${token}` } }));
};
