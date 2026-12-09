import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { TranslocoDirective } from '@jsverse/transloco';
import { of } from 'rxjs';
import { AccountApi, NotificationsApi, ProvidersApi } from '../../core/api/api';
import { AuthStore } from '../../core/auth/auth.store';
import { SessionData } from '../../core/auth/session-data';
import { loadState } from '../../core/data/load-state';
import { normalisePhone, otpValidator, phoneValidator } from '../../core/forms/validators';
import { AppError } from '../../core/http/error.interceptor';
import { LanguageService } from '../../core/i18n/language.service';
import { NotificationResponse, NotificationType, ProviderSummary } from '../../core/models/api.models';
import { categoryMeta } from '../../core/models/categories';
import { ConfirmService } from '../../core/ui/confirm.service';
import { AgoPipe, DayPipe, toDate } from '../../core/ui/format.pipes';
import { ToastService } from '../../core/ui/toast.service';
import { Avatar, StatusBadge } from '../../shared/cards/cards';
import { Icon } from '../../shared/icon/icon';
import { EmptyState } from '../../shared/states/states';
import { DataView, FieldError, PageHeader, Pager, pageCount, pageSlice } from '../../shared/ui/ui';

const ICONS: Partial<Record<NotificationType, string>> = {
  NEW_APPLICATION: 'users', APPLICATION_ACCEPTED: 'check-circle', APPLICATION_REJECTED: 'x', NEW_MISSION: 'handshake',
  MISSION_UPDATED: 'handshake', MISSION_COMPLETED: 'star', CANCELLATION_REQUEST: 'alert', PAYMENT_SUCCESSFUL: 'wallet',
  CREDIT_RECEIVED: 'coins', JOB_EXPIRING: 'clock', JOB_EXPIRED: 'clock', ACCOUNT_SUSPENDED: 'ban', GENERAL: 'bell',
};

/* ============================== Page 46 — Notification centre ============================== */
@Component({
  selector: 'app-notification-centre',
  imports: [TranslocoDirective, Icon, AgoPipe, DataView, PageHeader, Pager],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ng-container *transloco="let t">
      <app-page-header eyebrowKey="shell.account" titleKey="notif.centreTitle" subtitleKey="notif.centreSub">
        @if (unread()) { <button type="button" class="btn btn-outline" [disabled]="working()" (click)="readAll()"><app-icon name="check" [size]="18" /> {{ t('notif.markAll') }}</button> }
      </app-page-header>
      <div class="toolbar-row" role="group" [attr.aria-label]="t('myjobs.filter')">
        <button type="button" class="chip" [attr.aria-pressed]="filter() === 'all'" (click)="filter.set('all'); page.set(1)">{{ t('notif.all') }} ({{ (data.data() ?? []).length }})</button>
        <button type="button" class="chip" [attr.aria-pressed]="filter() === 'unread'" (click)="filter.set('unread'); page.set(1)">{{ t('notif.unread') }} ({{ unread() }})</button>
      </div>
      <section class="card card-pad">
        <app-data-view [status]="data.status()" [errorKey]="data.error()?.messageKey" (retry)="data.reload()" skeleton="row" [count]="5"
                       [empty]="!filtered().length" [emptyTitleKey]="filter() === 'unread' ? 'notif.noUnread' : 'notif.empty'" emptyTextKey="notif.emptyText" emptyImage="/images/states/empty-inbox.jpg">
          <ul class="list">
            @for (n of visible(); track n.id) {
              <li [class.unread]="!n.read">
                <span class="ic"><app-icon [name]="icon(n)" [size]="18" /></span>
                <div class="body">
                  <p>{{ n.message }}</p>
                  <small class="muted">{{ n.createdAt | ago }} · {{ t('notif.channel.' + n.notificationChannel) }}</small>
                </div>
                <div class="acts">
                  @if (!n.read) { <button type="button" class="btn btn-ghost btn-sm" [disabled]="working()" (click)="read(n)">{{ t('notif.markRead') }}</button> }
                  <button type="button" class="icon-btn" [disabled]="working()" (click)="remove(n)" [attr.aria-label]="t('notif.delete')"><app-icon name="trash" [size]="16" /></button>
                </div>
              </li>
            }
          </ul>
          <app-pager [page]="page()" [pages]="pages()" (go)="page.set($event)" />
        </app-data-view>
      </section>
    </ng-container>
  `,
  styles: `
    .list { list-style: none; margin: 0; padding: 0; display: grid; }
    .list li { display: flex; gap: 14px; align-items: flex-start; padding: 14px 0; border-bottom: 1px solid #EDF2FA; }
    .list li:last-child { border-bottom: 0; }
    .ic { width: 38px; height: 38px; flex: none; border-radius: 12px; display: grid; place-items: center; background: var(--surface-alt); color: var(--muted); }
    .unread .ic { background: var(--sky-50); color: var(--blue-600); }
    .unread p { font-weight: 600; color: var(--navy-700); }
    .body { flex: 1; min-width: 0; }
    .acts { display: flex; gap: 4px; align-items: center; flex-wrap: wrap; justify-content: flex-end; }
    /* Small phones: the actions go on their own line under the message, aligned with its text. */
    @media (max-width: 479px) {
      .list li { flex-wrap: wrap; row-gap: 6px; }
      .acts { flex-basis: 100%; justify-content: flex-start; padding-left: 52px; }
    }
  `,
})
export class NotificationCentre {
  private readonly api = inject(NotificationsApi);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);
  private readonly session = inject(SessionData);
  protected readonly data = loadState(() => this.api.list());
  protected readonly filter = signal<'all' | 'unread'>('all');
  protected readonly page = signal(1);
  protected readonly working = signal(false);
  protected readonly sorted = computed(() => [...(this.data.data() ?? [])].sort((a, b) => (toDate(b.createdAt)?.getTime() ?? 0) - (toDate(a.createdAt)?.getTime() ?? 0)));
  protected readonly filtered = computed(() => this.sorted().filter((n) => this.filter() === 'all' || !n.read));
  protected readonly unread = computed(() => (this.data.data() ?? []).filter((n) => !n.read).length);
  protected readonly pages = computed(() => pageCount(this.filtered().length, 15));
  protected readonly visible = computed(() => pageSlice(this.filtered(), this.page(), 15));
  protected icon(n: NotificationResponse) { return ICONS[n.notificationType] ?? 'bell'; }

  private replace(u: NotificationResponse) {
    this.data.data.set((this.data.data() ?? []).map((x) => (x.id === u.id ? u : x)));
    this.session.refreshUnread();
  }
  protected read(n: NotificationResponse) {
    this.working.set(true);
    this.api.markRead(n.id).subscribe({
      next: (u) => { this.working.set(false); this.replace(u); },
      error: (e: AppError) => { this.working.set(false); this.toast.error(e.messageKey); },
    });
  }
  protected readAll() {
    this.working.set(true);
    this.api.markAllRead().subscribe({
      next: () => { this.working.set(false); this.toast.success('notif.allReadToast'); this.data.reload(); this.session.refreshUnread(); },
      error: (e: AppError) => { this.working.set(false); this.toast.error(e.messageKey); },
    });
  }
  protected async remove(n: NotificationResponse) {
    const r = await this.confirm.ask({ titleKey: 'notif.deleteTitle', messageKey: 'notif.deleteText', confirmKey: 'notif.delete', tone: 'danger' });
    if (!r.confirmed) return;
    this.working.set(true);
    this.api.remove(n.id).subscribe({
      next: () => { this.working.set(false); this.data.data.set((this.data.data() ?? []).filter((x) => x.id !== n.id)); this.session.refreshUnread(); this.toast.success('notif.deletedToast'); },
      error: (e: AppError) => { this.working.set(false); this.toast.error(e.messageKey); },
    });
  }
}

/* ============================== Page 47 — Public user (provider) profile ============================== */
@Component({
  selector: 'app-public-profile',
  imports: [RouterLink, TranslocoDirective, Icon, Avatar, EmptyState, DataView],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ng-container *transloco="let t">
      <section class="page-hero slim">
        <div class="container">
          <nav class="breadcrumb" [attr.aria-label]="t('a11y.breadcrumb')"><a routerLink="/">{{ t('nav.home') }}</a> / <a routerLink="/freelancers">{{ t('nav.freelancers') }}</a> / <span>{{ t('pub.crumb') }}</span></nav>
        </div>
      </section>
      <div class="container wrap">
        @if (!auth.isAuthenticated()) {
          <div class="card"><app-empty-state titleKey="providers.gateTitle" messageKey="providers.gateText" image="/images/categories/masonry.jpg">
            <a routerLink="/login" [queryParams]="{ returnUrl: '/freelancers/' + id() }" class="btn btn-primary">{{ t('nav.login') }}</a>
          </app-empty-state></div>
        } @else {
          <app-data-view [status]="data.status()" [errorKey]="data.error()?.messageKey" (retry)="data.reload()" skeleton="block">
            @if (data.data(); as p) {
              <section class="card head">
                <div class="cover"><img [src]="cover(p)" alt="" width="1200" height="300" /></div>
                <div class="inner">
                  <app-avatar class="av" [name]="p.fullName" [photo]="p.profilePhoto" [size]="104" />
                  <div class="grow">
                    <h1>{{ p.fullName }}</h1>
                    <p class="muted"><app-icon name="map-pin" [size]="16" /> {{ p.neighborhood }}</p>
                  </div>
                  <span class="badge badge-success"><app-icon name="badge-check" [size]="14" /> {{ t('pub.verified') }}</span>
                </div>
              </section>
              <div class="grid">
                <div class="stack">
                  <section class="card card-pad">
                    <h2 class="card-title">{{ t('providers.skills') }}</h2>
                    <ul class="skills">
                      @for (s of p.skills; track s) { <li><app-icon [name]="icon(s)" [size]="16" /> {{ t('category.' + s) }}</li> }
                    </ul>
                  </section>
                  <section class="card card-pad">
                    <h2 class="card-title">{{ t('providers.portfolio') }}</h2>
                    <p class="muted">{{ t('pub.portfolioText') }}</p>
                  </section>
                </div>
                <aside class="stack">
                  <section class="card card-pad">
                    <h2 class="card-title">{{ t('pub.workTitle') }}</h2>
                    <p class="muted small">{{ t('pub.workText') }}</p>
                    <a routerLink="/dashboard/client/jobs/new" class="btn btn-primary btn-block">{{ t('cdash.post') }}</a>
                  </section>
                  <section class="card card-pad">
                    <p class="lock"><app-icon name="shield-check" [size]="18" /> {{ t('providers.phoneHidden') }}</p>
                  </section>
                </aside>
              </div>
            }
          </app-data-view>
        }
      </div>
    </ng-container>
  `,
  styles: `
    .page-hero.slim .container { padding-block: 22px 70px; }
    .wrap { margin-top: -56px; position: relative; z-index: 2; padding-bottom: 64px; }
    .head { overflow: hidden; margin-bottom: 20px; }
    .cover { height: 150px; } .cover img { width: 100%; height: 100%; object-fit: cover; }
    .inner { display: flex; flex-wrap: wrap; gap: 18px; align-items: flex-end; padding: 0 24px 22px; }
    .av { margin-top: -52px; border-radius: 50%; border: 5px solid #fff; box-shadow: var(--shadow); }
    .inner h1 { font-size: 28px; font-weight: 800; }
    .grow { flex: 1; min-width: 200px; }
    .grid { display: grid; gap: 20px; }
    @media (min-width: 1000px) { .grid { grid-template-columns: 1.6fr 1fr; align-items: start; } }
    .skills { list-style: none; margin: 12px 0 0; padding: 0; display: flex; gap: 8px; flex-wrap: wrap; }
    .skills li { display: inline-flex; align-items: center; gap: 6px; font-weight: 600; font-size: 14px; background: var(--sky-50); color: var(--navy-700); padding: 6px 12px; border-radius: 999px; }
    .lock { display: flex; gap: 8px; align-items: flex-start; font-size: 13.5px; color: var(--navy-700); }
    .lock app-icon { color: var(--blue-600); flex: none; }
    .stack { display: grid; gap: 20px; }
  `,
})
export class PublicProfile {
  private readonly api = inject(ProvidersApi);
  protected readonly auth = inject(AuthStore);
  readonly id = input.required<string>();
  protected readonly data = loadState<ProviderSummary | null>(() => (this.auth.isAuthenticated() ? this.api.get(Number(this.id())) : of(null)), { immediate: false });
  constructor() { effect(() => { this.id(); this.data.reload(); }); }
  protected cover(p: ProviderSummary) { return categoryMeta((p.skills[0] ?? 'OTHER') as never).image; }
  protected icon(s: string) { return categoryMeta(s as never).icon; }
}

/* ============================== Page 48 — Edit profile and account settings ============================== */
@Component({
  selector: 'app-account-settings',
  imports: [RouterLink, ReactiveFormsModule, TranslocoDirective, Icon, Avatar, StatusBadge, DayPipe, FieldError, PageHeader],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './account-settings.html',
  styles: `
    .grid { display: grid; gap: 20px; }
    @media (min-width: 1100px) { .grid { grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr); align-items: start; } }
    .stack { display: grid; gap: 20px; min-width: 0; }
    form, .block { display: grid; gap: 14px; }
    .me { display: flex; align-items: center; gap: 16px; }
    .lang-opts { display: flex; gap: 10px; flex-wrap: wrap; }
    .lang-opts label { display: flex; align-items: center; gap: 8px; border: 1.5px solid var(--border); border-radius: 12px; padding: 10px 16px; cursor: pointer; font-weight: 600; color: var(--navy-700); }
    .lang-opts label.on { border-color: var(--blue-600); background: var(--sky-50); }
    .lang-opts label:has(input:focus-visible) { box-shadow: var(--focus); }
    .req { display: flex; justify-content: space-between; gap: 10px; align-items: center; padding: 10px 0; border-bottom: 1px solid #EDF2FA; font-size: 14px; }
    .req:last-child { border-bottom: 0; }
    .plain { list-style: none; padding: 0; margin: 0; }
  `,
})
export class AccountSettings {
  private readonly fb = inject(FormBuilder);
  private readonly api = inject(AccountApi);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmService);
  private readonly router = inject(Router);
  protected readonly auth = inject(AuthStore);
  protected readonly lang = inject(LanguageService);

  protected readonly profile = loadState(() => this.auth.refresh());
  protected readonly requests = loadState(() => this.api.phoneChanges());
  protected readonly submitted = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly form = this.fb.nonNullable.group({
    fullName: ['', [Validators.required, Validators.maxLength(100)]],
    email: ['', [Validators.email, Validators.maxLength(150)]],
    profilePhoto: ['', [Validators.maxLength(1000), Validators.pattern(/^(https:\/\/\S+)?$/i)]],
  });

  protected readonly phoneStep = signal<'idle' | 'code'>('idle');
  protected readonly phoneBusy = signal(false);
  protected readonly phoneSubmitted = signal(false);
  protected readonly phoneError = signal<string | null>(null);
  protected readonly phoneForm = this.fb.nonNullable.group({ phone: ['+237 ', [Validators.required, phoneValidator]] });
  protected readonly codeForm = this.fb.nonNullable.group({ code: ['', [Validators.required, otpValidator]] });
  protected readonly pending = computed(() => (this.requests.data() ?? []).find((r) => r.status === 'PENDING') ?? null);

  constructor() {
    effect(() => {
      const u = this.profile.data();
      if (u) this.form.setValue({ fullName: u.fullName, email: u.email ?? '', profilePhoto: u.profilePhoto ?? '' });
    });
  }

  protected save() {
    this.submitted.set(true);
    this.error.set(null);
    if (this.form.invalid || this.saving()) return;
    const v = this.form.getRawValue();
    this.saving.set(true);
    this.api.update({ fullName: v.fullName.trim(), email: v.email.trim() || null, profilePhoto: v.profilePhoto.trim() || null }).subscribe({
      next: (u) => { this.saving.set(false); this.auth.applyUser(u); this.profile.data.set(u); this.toast.success('settings.savedToast'); },
      error: (e: AppError) => { this.saving.set(false); this.error.set(e.messageKey); },
    });
  }

  protected requestPhone() {
    this.phoneSubmitted.set(true);
    this.phoneError.set(null);
    if (this.phoneForm.invalid || this.phoneBusy()) return;
    this.phoneBusy.set(true);
    this.api.requestPhoneChange(normalisePhone(this.phoneForm.getRawValue().phone)).subscribe({
      next: () => { this.phoneBusy.set(false); this.phoneSubmitted.set(false); this.phoneStep.set('code'); this.toast.info('settings.codeSent'); this.requests.reload(); },
      error: (e: AppError) => { this.phoneBusy.set(false); this.phoneError.set(e.messageKey); },
    });
  }
  protected verifyPhone() {
    this.phoneSubmitted.set(true);
    this.phoneError.set(null);
    if (this.codeForm.invalid || this.phoneBusy()) return;
    this.phoneBusy.set(true);
    this.api.verifyPhoneChange(this.codeForm.getRawValue().code).subscribe({
      next: () => { this.phoneBusy.set(false); this.phoneStep.set('idle'); this.codeForm.reset(); this.phoneSubmitted.set(false); this.toast.success('settings.phoneVerified'); this.requests.reload(); },
      error: (e: AppError) => { this.phoneBusy.set(false); this.phoneError.set(e.messageKey); },
    });
  }

  protected async logout() {
    const r = await this.confirm.ask({ titleKey: 'shell.logoutTitle', messageKey: 'shell.logoutText', confirmKey: 'shell.logout' });
    if (!r.confirmed) return;
    this.auth.signOut();
    void this.router.navigateByUrl('/');
  }
}
