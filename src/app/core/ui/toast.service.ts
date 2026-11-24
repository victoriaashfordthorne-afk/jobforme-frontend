import { Injectable, signal } from '@angular/core';

export type ToastKind = 'success' | 'error' | 'info';
export interface Toast {
  id: number;
  kind: ToastKind;
  /** translation key */
  key: string;
  params?: Record<string, unknown>;
}

/** Short notifications, read out by screen readers through an aria-live region. */
@Injectable({ providedIn: 'root' })
export class ToastService {
  readonly toasts = signal<Toast[]>([]);
  private seq = 0;

  show(kind: ToastKind, key: string, params?: Record<string, unknown>, durationMs = 4500): void {
    const toast: Toast = { id: ++this.seq, kind, key, params };
    this.toasts.update((list) => [...list.slice(-3), toast]);
    setTimeout(() => this.dismiss(toast.id), durationMs);
  }

  success(key: string, params?: Record<string, unknown>) { this.show('success', key, params); }
  error(key: string, params?: Record<string, unknown>) { this.show('error', key, params, 7000); }
  info(key: string, params?: Record<string, unknown>) { this.show('info', key, params); }

  dismiss(id: number): void {
    this.toasts.update((list) => list.filter((t) => t.id !== id));
  }
}
