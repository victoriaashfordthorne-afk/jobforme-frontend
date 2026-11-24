import { DestroyRef, inject, signal } from '@angular/core';
import { Observable, Subscription } from 'rxjs';
import { AppError } from '../http/error.interceptor';

export type LoadStatus = 'loading' | 'ready' | 'error';

/**
 * Small helper that runs an Observable-returning request and exposes
 * `status`, `data` and `error` signals plus `reload()`.
 * Every list and panel uses it, so loading, empty and error states look the same everywhere.
 */
export function loadState<T>(request: () => Observable<T>, options: { immediate?: boolean } = {}) {
  const destroyRef = inject(DestroyRef);
  const status = signal<LoadStatus>('loading');
  const data = signal<T | null>(null);
  const error = signal<AppError | null>(null);
  let sub: Subscription | undefined;

  const reload = () => {
    sub?.unsubscribe();
    status.set('loading');
    error.set(null);
    sub = request().subscribe({
      next: (value) => {
        data.set(value);
        status.set('ready');
      },
      error: (err: unknown) => {
        error.set(err instanceof AppError ? err : new AppError('errors.server', 500));
        status.set('error');
      },
    });
  };

  destroyRef.onDestroy(() => sub?.unsubscribe());
  if (options.immediate !== false) reload();
  return { status, data, error, reload };
}
