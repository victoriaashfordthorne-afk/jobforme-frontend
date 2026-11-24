import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { CreditsApi, NotificationsApi } from '../api/api';
import { AuthStore } from './auth.store';

/**
 * Small pieces of live account data shown in the app shell on every page:
 * the provider's credit balance (F-501) and the unread notification count (F-802).
 * Pages call refresh*() after actions that change them.
 */
@Injectable({ providedIn: 'root' })
export class SessionData {
  private readonly auth = inject(AuthStore);
  private readonly credits = inject(CreditsApi);
  private readonly notifications = inject(NotificationsApi);

  readonly creditBalance = signal<number | null>(null);
  readonly unread = signal(0);
  readonly hasCredits = computed(() => (this.creditBalance() ?? 0) > 0);
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor() {
    effect(() => {
      if (this.auth.isAuthenticated()) {
        this.refreshUnread();
        if (this.auth.isProvider()) this.refreshCredits();
        this.timer ??= setInterval(() => this.refreshUnread(), 60_000);
      } else {
        this.creditBalance.set(null);
        this.unread.set(0);
        if (this.timer) clearInterval(this.timer);
        this.timer = null;
      }
    });
  }

  refreshCredits(): void {
    if (!this.auth.isProvider()) return;
    this.credits.balance().subscribe({ next: (b) => this.creditBalance.set(b), error: () => this.creditBalance.set(null) });
  }

  refreshUnread(): void {
    if (!this.auth.isAuthenticated()) return;
    this.notifications.unreadCount().subscribe({ next: (n) => this.unread.set(Number(n) || 0), error: () => undefined });
  }
}
