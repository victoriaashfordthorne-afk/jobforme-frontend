import { Injectable, signal } from '@angular/core';

export interface ConfirmRequest {
  titleKey: string;
  messageKey: string;
  params?: Record<string, unknown>;
  confirmKey?: string;
  cancelKey?: string;
  tone?: 'primary' | 'danger';
  /** optional free-text field (for example a rejection reason) */
  inputLabelKey?: string;
  inputMaxLength?: number;
}

export interface ConfirmResult {
  confirmed: boolean;
  text: string;
}

/** Promise-based confirmation dialog, shown by <app-confirm-dialog> in the root component. */
@Injectable({ providedIn: 'root' })
export class ConfirmService {
  readonly current = signal<ConfirmRequest | null>(null);
  private resolver: ((r: ConfirmResult) => void) | null = null;

  ask(req: ConfirmRequest): Promise<ConfirmResult> {
    this.resolver?.({ confirmed: false, text: '' });
    this.current.set(req);
    return new Promise((resolve) => (this.resolver = resolve));
  }

  close(result: ConfirmResult): void {
    this.current.set(null);
    this.resolver?.(result);
    this.resolver = null;
  }
}
