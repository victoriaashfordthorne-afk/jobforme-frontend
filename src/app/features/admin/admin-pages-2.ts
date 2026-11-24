import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { TranslocoDirective } from '@jsverse/transloco';
import { catchError, forkJoin, map, of } from 'rxjs';
import { AdminApi, NotificationsApi } from '../../core/api/api';
import { AuthStore } from '../../core/auth/auth.store';
import { SessionData } from '../../core/auth/session-data';
import { loadState } from '../../core/data/load-state';
import { AppError } from '../../core/http/error.interceptor';
import {
  AdminAuditLogResponse, CreditTransactionResponse, JobCategory, PaymentMethod, PaymentStatus, PhoneChangeResponse, ProviderProfileResponse, RoleName,
} from '../../core/models/api.models';
import { CATEGORIES } from '../../core/models/categories';
import { ConfirmService } from '../../core/ui/confirm.service';
import { AgoPipe, DayPipe, FcfaPipe, NumPipe, toDate } from '../../core/ui/format.pipes';
import { ToastService } from '../../core/ui/toast.service';
import { Avatar, StatusBadge } from '../../shared/cards/cards';
import { Icon } from '../../shared/icon/icon';
import { DataView, FieldError, PageHeader, Pager, Stat, pageCount, pageSlice } from '../../shared/ui/ui';
import { AdminData } from './admin-data';

const time = (v: string | null | undefined) => toDate(v)?.getTime() ?? 0;

/* ============================== Page 40 — Credit adjustments ============================== */
@Component({
  selector: 'app-admin-adjustments',
  imports: [ReactiveFormsModule, TranslocoDirective, Icon, AgoPipe, FieldError, DataView, PageHeader],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ng-container *transloco="let t">
      <app-page-header eyebrowKey="shell.space.admin" titleKey="aadj.title" subtitleKey="aadj.sub" />
      <app-data-view [status]="data.status()" [errorKey]="data.error()?.messageKey" (retry)="data.reload()" skeleton="block"
                     [empty]="!data.data()?.providers?.length" emptyTitleKey="aadj.noProviders" emptyImage="/images/categories/mechanics.jpg">
        <div class="dash-grid two">
          <form class="card card-pad form" [formGroup]="form" (ngSubmit)="submit()" novalidate>
            <h2 class="card-title">{{ t('aadj.formTitle') }}</h2>
            <div class="field"><label class="label" for="admin-pages-2-providerid">{{ t('aadj.provider') }}</label>
              <select id="admin-pages-2-providerid" class="select" formControlName="providerId">
                <option [ngValue]="null" disabled>{{ t('form.choose') }}</option>
                @for (p of data.data()?.providers ?? []; track p.id) {
                  <option [ngValue]="p.id">#{{ p.id }} · {{ p.neighborhood || '—' }} · {{ t('credits.count', { count: p.creditsBalance }) }}</option>
                }
              </select>
              <app-field-error [control]="form.controls.providerId" [submitted]="submitted()" />
            </div>
            @if (selected(); as p) { <p class="small muted">{{ t('aadj.current', { count: p.creditsBalance }) }}</p> }
            <fieldset class="field">
              <legend class="label">{{ t('aadj.direction') }}</legend>
              <div class="row wrap">
                <label class="checkbox"><input type="radio" formControlName="addCredits" [value]="true" /> {{ t('aadj.add') }}</label>
                <label class="checkbox"><input type="radio" formControlName="addCredits" [value]="false" /> {{ t('aadj.remove') }}</label>
              </div>
            </fieldset>
            <div class="field"><label class="label" for="admin-pages-2-amount">{{ t('aadj.amount') }}</label>
              <input id="admin-pages-2-amount" class="input" type="number" min="1" step="1" formControlName="amount" />
              <app-field-error [control]="form.controls.amount" [submitted]="submitted()" />
            </div>
            <div class="field"><label class="label" for="admin-pages-2-reason">{{ t('aadj.reason') }}</label>
              <textarea id="admin-pages-2-reason" class="textarea" rows="3" maxlength="500" formControlName="reason"></textarea>
              <app-field-error [control]="form.controls.reason" [submitted]="submitted()" />
            </div>
            <button type="submit" class="btn btn-primary" [disabled]="saving()">@if (saving()) { <span class="spinner" aria-hidden="true"></span> } {{ t('aadj.apply') }}</button>
            @if (last(); as tx) {
              <p class="form-success" role="status"><app-icon name="check-circle" [size]="16" /> {{ t('aadj.done', { amount: tx.creditAmount, balance: tx.balanceAfter }) }}</p>
            }
          </form>
          <aside class="card card-pad">
            <h2 class="card-title">{{ t('aadj.recent') }}</h2>
            @if (history().length) {
              <ul class="plain">
                @for (l of history(); track l.id) {
                  <li class="line"><span class="ic-sq"><app-icon name="coins" [size]="16" /></span><div class="grow"><p class="small">{{ l.description }}</p><small class="muted">{{ l.admin.fullName }} · {{ l.createdAt | ago }}</small></div></li>
                }
              </ul>
            } @else { <p class="muted small">{{ t('aadj.noHistory') }}</p> }
          </aside>
        </div>
      </app-data-view>
    </ng-container>
  `,
  styleUrl: './admin.css',
})
export class AdminAdjustments {
  private readonly api = inject(AdminApi);
  private readonly fb = inject(FormBuilder);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);
  protected readonly data = loadState(() => forkJoin({
    providers: this.api.providers(),
    audit: this.api.auditLogs().pipe(catchError(() => of([] as AdminAuditLogResponse[]))),
  }));
  protected readonly submitted = signal(false);
  protected readonly saving = signal(false);
  protected readonly last = signal<CreditTransactionResponse | null>(null);
  protected readonly form = this.fb.group({
    providerId: [null as number | null, Validators.required],
    addCredits: [true, Validators.required],
    amount: [null as number | null, [Validators.required, Validators.min(1)]],
    reason: ['', [Validators.required, Validators.maxLength(500)]],
  });
  private readonly providerId = signal<number | null>(null);
  protected readonly selected = computed(() => (this.data.data()?.providers ?? []).find((p) => p.id === this.providerId()) ?? null);
  protected readonly history = computed(() => (this.data.data()?.audit ?? [])
    .filter((l) => /credit/i.test(l.action) || l.targetType === 'PROVIDER_PROFILE')
    .sort((a, b) => time(b.createdAt) - time(a.createdAt)).slice(0, 10));

  constructor() {
    this.form.controls.providerId.valueChanges.pipe(takeUntilDestroyed()).subscribe((v) => this.providerId.set(v));
    inject(ActivatedRoute).queryParamMap.pipe(takeUntilDestroyed()).subscribe((p) => {
      const id = Number(p.get('provider'));
      if (id) this.form.controls.providerId.setValue(id);
    });
  }

  protected async submit() {
    this.submitted.set(true);
    if (this.form.invalid || this.saving()) return;
    const v = this.form.getRawValue();
    const r = await this.confirm.ask({
      titleKey: 'aadj.confirmTitle', messageKey: v.addCredits ? 'aadj.confirmAdd' : 'aadj.confirmRemove',
      params: { amount: v.amount, id: v.providerId }, confirmKey: 'aadj.apply', tone: v.addCredits ? 'primary' : 'danger',
    });
    if (!r.confirmed) return;
    this.saving.set(true);
    this.api.adjustCredits(Number(v.providerId), { amount: Number(v.amount), addCredits: !!v.addCredits, reason: String(v.reason).trim() }).subscribe({
      next: (tx) => {
        this.saving.set(false);
        this.last.set(tx);
        this.form.patchValue({ amount: null, reason: '' });
        this.submitted.set(false);
        this.toast.success('aadj.doneToast');
        this.data.reload();
      },
      error: (e: AppError) => { this.saving.set(false); this.toast.error(e.messageKey); },
    });
  }
}

/* ============================== Page 41 — Audit logs ============================== */
@Component({
  selector: 'app-admin-audit',
  imports: [TranslocoDirective, DayPipe, DataView, PageHeader, Pager],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ng-container *transloco="let t">
      <app-page-header eyebrowKey="shell.space.admin" titleKey="aaudit.title" subtitleKey="aaudit.sub" />
      <div class="toolbar-row">
        <label class="field grow"><span class="sr-only">{{ t('ausers.search') }}</span><input class="input" type="search" [value]="q()" (input)="q.set($any($event.target).value); page.set(1)" [placeholder]="t('aaudit.searchPh')" /></label>
        <label class="field"><span class="sr-only">{{ t('aaudit.action') }}</span>
          <select class="select" (change)="action.set($any($event.target).value); page.set(1)">
            <option value="">{{ t('aaudit.allActions') }}</option>
            @for (a of actions(); track a) { <option [value]="a">{{ a }}</option> }
          </select>
        </label>
        <label class="field"><span class="sr-only">{{ t('aaudit.admin') }}</span>
          <select class="select" (change)="admin.set($any($event.target).value); page.set(1)">
            <option value="">{{ t('aaudit.allAdmins') }}</option>
            @for (a of admins(); track a.id) { <option [value]="a.id">{{ a.name }}</option> }
          </select>
        </label>
      </div>
      <section class="card card-pad">
        <app-data-view [status]="data.status()" [errorKey]="data.error()?.messageKey" (retry)="data.reload()" skeleton="row" [count]="6"
                       [empty]="!filtered().length" emptyTitleKey="aaudit.empty" emptyImage="/images/states/empty-inbox.jpg">
          <div class="table-wrap">
            <table class="table">
              <caption class="sr-only">{{ t('aaudit.title') }}</caption>
              <thead><tr><th scope="col">{{ t('credits.col.date') }}</th><th scope="col">{{ t('aaudit.admin') }}</th><th scope="col">{{ t('aaudit.action') }}</th><th scope="col">{{ t('aaudit.target') }}</th><th scope="col">{{ t('aaudit.description') }}</th><th scope="col">{{ t('aaudit.ip') }}</th></tr></thead>
              <tbody>
                @for (l of visible(); track l.id) {
                  <tr>
                    <td class="nowrap">{{ l.createdAt | day: true }}</td>
                    <td>{{ l.admin.fullName }}</td>
                    <td><span class="badge badge-info">{{ l.action }}</span></td>
                    <td class="nowrap">{{ l.targetType }} #{{ l.targetId }}</td>
                    <td class="small">{{ l.description }}</td>
                    <td class="mono">{{ l.ipAddress || '—' }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
          <app-pager [page]="page()" [pages]="pages()" (go)="page.set($event)" />
        </app-data-view>
      </section>
    </ng-container>
  `,
  styleUrl: './admin.css',
})
export class AdminAudit {
  private readonly api = inject(AdminApi);
  protected readonly data = loadState(() => this.api.auditLogs().pipe(map((l) => [...l].sort((a, b) => time(b.createdAt) - time(a.createdAt)))));
  protected readonly q = signal('');
  protected readonly action = signal('');
  protected readonly admin = signal('');
  protected readonly page = signal(1);
  protected readonly actions = computed(() => [...new Set((this.data.data() ?? []).map((l) => l.action))].sort());
  protected readonly admins = computed(() => {
    const m = new Map<number, string>();
    for (const l of this.data.data() ?? []) m.set(l.admin.id, l.admin.fullName);
    return [...m.entries()].map(([id, name]) => ({ id, name }));
  });
  protected readonly filtered = computed(() => {
    const q = this.q().trim().toLowerCase();
    return (this.data.data() ?? []).filter((l) =>
      (!q || `${l.description} ${l.targetType} ${l.targetId} ${l.admin.fullName}`.toLowerCase().includes(q)) &&
      (!this.action() || l.action === this.action()) && (!this.admin() || String(l.admin.id) === this.admin()));
  });
  protected readonly pages = computed(() => pageCount(this.filtered().length, 15));
  protected readonly visible = computed(() => pageSlice(this.filtered(), this.page(), 15));
}

/* ============================== Page 42 — Notifications and user requests ============================== */
@Component({
  selector: 'app-admin-notifications',
  imports: [TranslocoDirective, Icon, AgoPipe, DayPipe, DataView, PageHeader],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ng-container *transloco="let t">
      <app-page-header eyebrowKey="shell.space.admin" titleKey="anotif.title" subtitleKey="anotif.sub" />
      <div class="dash-grid two">
        <section class="card card-pad">
          <div class="card-head">
            <h2 class="card-title">{{ t('anotif.phoneTitle') }}</h2>
            <div class="period" role="group" [attr.aria-label]="t('myjobs.filter')">
              @for (s of phoneStatuses; track s) { <button type="button" [attr.aria-pressed]="phoneStatus() === s" (click)="setPhoneStatus(s)">{{ t('anotif.ps.' + s) }}</button> }
            </div>
          </div>
          <app-data-view [status]="phones.status()" [errorKey]="phones.error()?.messageKey" (retry)="phones.reload()" skeleton="row" [count]="3"
                         [empty]="!(phones.data() ?? []).length" emptyTitleKey="anotif.phoneEmpty" emptyImage="/images/states/empty-inbox.jpg">
            <ul class="plain">
              @for (p of phones.data(); track p.id) {
                <li class="review">
                  <div class="row wrap between"><strong>{{ p.oldPhoneNumber }} → {{ p.newPhoneNumber }}</strong>
                    @if (p.newPhoneVerified) { <span class="badge badge-success">{{ t('anotif.verified') }}</span> } @else { <span class="badge badge-warning">{{ t('anotif.unverified') }}</span> }</div>
                  <p class="small muted">{{ t('anotif.requested', { date: (p.createdAt | day: true) }) }} @if (p.reviewedAt) { · {{ t('arefunds.reviewed', { date: (p.reviewedAt | day: true) }) }} }</p>
                  @if (p.adminResponse) { <p class="small">{{ p.adminResponse }}</p> }
                  @if (p.status === 'PENDING') {
                    <div class="row wrap">
                      <button type="button" class="btn btn-success btn-sm" [disabled]="busy() === p.id || !p.newPhoneVerified" (click)="review(p, true)">{{ t('arefunds.approve') }}</button>
                      <button type="button" class="btn btn-ghost btn-sm danger" [disabled]="busy() === p.id" (click)="review(p, false)">{{ t('arefunds.reject') }}</button>
                    </div>
                  }
                </li>
              }
            </ul>
          </app-data-view>
        </section>
        <aside class="card card-pad">
          <div class="card-head">
            <h2 class="card-title">{{ t('anotif.mine') }}</h2>
            @if (unread()) { <button type="button" class="link-btn" (click)="readAll()">{{ t('notif.markAll') }}</button> }
          </div>
          <app-data-view [status]="mine.status()" [errorKey]="mine.error()?.messageKey" (retry)="mine.reload()" skeleton="row" [count]="3"
                         [empty]="!(mine.data() ?? []).length" emptyTitleKey="notif.empty" emptyImage="/images/states/empty-inbox.jpg">
            <ul class="plain">
              @for (n of mine.data(); track n.id) {
                <li class="line"><span class="ic-sq"><app-icon name="bell" [size]="16" /></span><div class="grow"><p class="small" [class.cell-strong]="!n.read">{{ n.message }}</p><small class="muted">{{ n.createdAt | ago }}</small></div></li>
              }
            </ul>
          </app-data-view>
        </aside>
      </div>
    </ng-container>
  `,
  styleUrl: './admin.css',
})
export class AdminNotifications {
  private readonly api = inject(AdminApi);
  private readonly notif = inject(NotificationsApi);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);
  private readonly session = inject(SessionData);
  protected readonly phoneStatuses: ('PENDING' | 'APPROVED' | 'REJECTED')[] = ['PENDING', 'APPROVED', 'REJECTED'];
  protected readonly phoneStatus = signal<'PENDING' | 'APPROVED' | 'REJECTED'>('PENDING');
  protected readonly phones = loadState(() => this.api.phoneChanges(this.phoneStatus()));
  protected readonly mine = loadState(() => this.notif.list());
  protected readonly unread = computed(() => (this.mine.data() ?? []).filter((n) => !n.read).length);
  protected readonly busy = signal<number | null>(null);
  protected setPhoneStatus(s: 'PENDING' | 'APPROVED' | 'REJECTED') { this.phoneStatus.set(s); this.phones.reload(); }

  protected async review(p: PhoneChangeResponse, approved: boolean) {
    const r = await this.confirm.ask({
      titleKey: approved ? 'anotif.approveTitle' : 'anotif.rejectTitle', messageKey: approved ? 'anotif.approveText' : 'anotif.rejectText',
      params: { phone: p.newPhoneNumber }, confirmKey: approved ? 'arefunds.approve' : 'arefunds.reject', tone: approved ? 'primary' : 'danger',
      inputLabelKey: 'arefunds.response', inputMaxLength: 500,
    });
    if (!r.confirmed) return;
    this.busy.set(p.id);
    this.api.reviewPhoneChange(p.id, approved, r.text || null).subscribe({
      next: () => { this.busy.set(null); this.toast.success('anotif.reviewedToast'); this.phones.reload(); },
      error: (e: AppError) => { this.busy.set(null); this.toast.error(e.messageKey); },
    });
  }
  protected readAll() {
    this.notif.markAllRead().subscribe({ next: () => { this.mine.reload(); this.session.refreshUnread(); }, error: (e: AppError) => this.toast.error(e.messageKey) });
  }
}

/* ============================== Page 43 — Platform statistics ============================== */
type Range = 30 | 90 | 365 | 0;
@Component({
  selector: 'app-admin-statistics',
  imports: [TranslocoDirective, Icon, DayPipe, FcfaPipe, NumPipe, DataView, PageHeader, Stat],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './admin-statistics.html',
  styleUrl: './admin.css',
})
export class AdminStatistics {
  private readonly api = inject(AdminApi);
  private readonly adminData = inject(AdminData);
  protected readonly ranges: Range[] = [30, 90, 365, 0];
  protected readonly range = signal<Range>(90);
  protected readonly hovered = signal<number | null>(null);
  protected readonly data = loadState(() => forkJoin({
    users: this.api.users(),
    jobs: this.adminData.allJobs(),
    payments: this.api.payments().pipe(catchError(() => of([]))),
    providers: this.api.providers().pipe(catchError(() => of([] as ProviderProfileResponse[]))),
  }));

  private inRange(v: string | null | undefined) {
    if (!this.range()) return true;
    return time(v) >= Date.now() - this.range() * 86_400_000;
  }

  protected readonly s = computed(() => {
    const d = this.data.data();
    if (!d) return null;
    const users = d.users.filter((u) => this.inRange(u.createdAt));
    const jobs = d.jobs.filter((j) => this.inRange(j.createdAt));
    const pays = d.payments.filter((p) => this.inRange(p.createdAt));
    const ok = pays.filter((p) => p.paymentStatus === 'SUCCESSFUL');
    const roles: RoleName[] = ['CUSTOMER', 'SERVICE_PROVIDER', 'ADMIN'];
    const statuses: PaymentStatus[] = ['SUCCESSFUL', 'PENDING', 'FAILED', 'CANCELLED', 'REFUNDED'];
    const methods: PaymentMethod[] = ['MTN_MOBILE_MONEY', 'ORANGE_MONEY'];
    const bar = <K extends string>(keys: K[], count: (k: K) => number) => {
      const rows = keys.map((k) => ({ key: k, n: count(k) }));
      const max = Math.max(1, ...rows.map((r) => r.n));
      return rows.map((r) => ({ ...r, pct: (r.n / max) * 100 }));
    };
    // Revenue per month (successful payments), oldest first, last 12 months at most.
    const months = new Map<string, number>();
    for (const p of ok) {
      const dt = toDate(p.paidAt ?? p.createdAt);
      if (!dt) continue;
      const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
      months.set(key, (months.get(key) ?? 0) + Number(p.amount));
    }
    const revenue = [...months.entries()].sort(([a], [b]) => a.localeCompare(b)).slice(-12).map(([m, amount]) => ({ m, amount }));
    const maxRev = Math.max(1, ...revenue.map((r) => r.amount));
    return {
      newUsers: users.length,
      newJobs: jobs.length,
      revenueTotal: ok.reduce((s, p) => s + Number(p.amount), 0),
      creditsSold: ok.reduce((s, p) => s + p.creditsToReceive, 0),
      fillRate: jobs.length ? Math.round((jobs.filter((j) => j.status === 'FILLED').length / jobs.length) * 100) : 0,
      usersByRole: bar(roles, (r) => users.filter((u) => u.roles.includes(r)).length),
      jobsByCategory: bar(CATEGORIES.map((c) => c.code) as JobCategory[], (c) => jobs.filter((j) => j.category === c).length)
        .sort((a, b) => b.n - a.n),
      jobsByStatus: bar(['ACTIVE', 'FILLED', 'SUSPENDED', 'EXPIRED', 'DELETED'], (st) => jobs.filter((j) => j.status === st).length),
      paymentsByStatus: bar(statuses, (st) => pays.filter((p) => p.paymentStatus === st).length),
      paymentsByMethod: bar(methods, (m) => pays.filter((p) => p.paymentMethod === m).length),
      revenue: revenue.map((r) => ({ ...r, pct: (r.amount / maxRev) * 100 })),
      maxRev,
      providersActive: d.providers.filter((p) => p.providerStatus === 'ACTIVE').length,
    };
  });
  protected monthLabel(m: string) {
    const [y, mo] = m.split('-').map(Number);
    return new Date(y, mo - 1, 1).toISOString();
  }
}

/* ============================== Page 44 — Platform settings ============================== */
@Component({
  selector: 'app-admin-settings',
  imports: [RouterLink, TranslocoDirective, Icon, PageHeader],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ng-container *transloco="let t">
      <app-page-header eyebrowKey="shell.space.admin" titleKey="asettings.title" subtitleKey="asettings.sub" />
      <div class="dash-grid two">
        <div class="stack">
          @for (g of groups; track g.key) {
            <section class="card card-pad">
              <h2 class="card-title"><app-icon [name]="g.icon" [size]="18" /> {{ t(g.key) }}</h2>
              <div class="params">
                @for (p of g.params; track p.key) {
                  <div class="param"><span>{{ t(p.key) }}</span><strong>{{ t(p.value, p.params) }}</strong></div>
                }
              </div>
            </section>
          }
        </div>
        <aside class="stack">
          <section class="card card-pad">
            <h2 class="card-title">{{ t('asettings.manageTitle') }}</h2>
            <p class="muted small">{{ t('asettings.manageText') }}</p>
            <div class="stack-sm">
              <a routerLink="/admin/packages" class="btn btn-outline btn-block">{{ t('nav.a.packages') }}</a>
              <a routerLink="/admin/credit-adjustments" class="btn btn-outline btn-block">{{ t('nav.a.adjustments') }}</a>
            </div>
          </section>
          <section class="card card-pad">
            <h2 class="card-title">{{ t('asettings.changeTitle') }}</h2>
            <p class="muted small">{{ t('asettings.changeText') }}</p>
          </section>
        </aside>
      </div>
    </ng-container>
  `,
  styleUrl: './admin.css',
  styles: `.card-title { display: flex; gap: 8px; align-items: center; margin-bottom: 12px; } .stack-sm { display: grid; gap: 8px; margin-top: 12px; }`,
})
export class AdminSettings {
  /** Values currently enforced by the backend (constants in the Spring Boot code). */
  protected readonly groups = [
    { key: 'asettings.credits', icon: 'coins', params: [
      { key: 'asettings.applicationCost', value: 'credits.count', params: { count: 1 } },
      { key: 'asettings.welcome', value: 'credits.count', params: { count: 5 } },
    ] },
    { key: 'asettings.otp', icon: 'smartphone', params: [
      { key: 'asettings.otpValidity', value: 'asettings.minutes', params: { n: 10 } },
      { key: 'asettings.otpAttempts', value: 'asettings.attempts', params: { n: 3 } },
      { key: 'asettings.otpBlock', value: 'asettings.minutes', params: { n: 15 } },
      { key: 'asettings.otpResend', value: 'asettings.seconds', params: { n: 60 } },
    ] },
    { key: 'asettings.jobs', icon: 'briefcase', params: [
      { key: 'asettings.jobExpiry', value: 'asettings.days', params: { n: 30 } },
      { key: 'asettings.titleMax', value: 'asettings.chars', params: { n: 50 } },
      { key: 'asettings.messageMax', value: 'asettings.chars', params: { n: 200 } },
      { key: 'asettings.skillsMax', value: 'asettings.skills', params: { n: 12 } },
    ] },
    { key: 'asettings.security', icon: 'shield-check', params: [
      { key: 'asettings.session', value: 'asettings.minutes', params: { n: 30 } },
      { key: 'asettings.passwordMin', value: 'asettings.chars', params: { n: 8 } },
    ] },
  ];
}

/* ============================== Page 45 — Administrator profile and settings ============================== */
@Component({
  selector: 'app-admin-profile',
  imports: [RouterLink, TranslocoDirective, Icon, Avatar, DayPipe, AgoPipe, DataView, PageHeader, Stat],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ng-container *transloco="let t">
      <app-page-header eyebrowKey="shell.space.admin" titleKey="aprofile.title" subtitleKey="aprofile.sub">
        <a routerLink="/account/settings" class="btn btn-primary"><app-icon name="settings" [size]="18" /> {{ t('cprofile.edit') }}</a>
      </app-page-header>
      <app-data-view [status]="data.status()" [errorKey]="data.error()?.messageKey" (retry)="data.reload()" skeleton="block">
        @if (data.data(); as d) {
          <section class="card card-pad head">
            <app-avatar [name]="d.user.fullName" [photo]="d.user.profilePhoto" [size]="80" />
            <div class="grow">
              <h1>{{ d.user.fullName }}</h1>
              <p class="muted">{{ d.user.email }} · {{ d.user.phoneNumber }}</p>
              <div class="row wrap">@for (r of d.user.roles; track r) { <span class="badge badge-info">{{ t('role.' + r) }}</span> }</div>
            </div>
          </section>
          <div class="stats-row">
            <app-stat icon="file-text" [value]="d.logs.length" labelKey="aprofile.actions" />
            <app-stat icon="calendar" [value]="(d.user.createdAt | day)" labelKey="aprofile.since" />
          </div>
          <section class="card card-pad">
            <h2 class="card-title">{{ t('aprofile.myActivity') }}</h2>
            @if (d.logs.length) {
              <ul class="plain">
                @for (l of d.logs.slice(0, 20); track l.id) {
                  <li class="line"><span class="ic-sq"><app-icon name="file-text" [size]="16" /></span><div class="grow"><p class="small"><strong>{{ l.action }}</strong> — {{ l.description }}</p><small class="muted">{{ l.createdAt | ago }}</small></div></li>
                }
              </ul>
            } @else { <p class="muted small">{{ t('aprofile.noActivity') }}</p> }
          </section>
        }
      </app-data-view>
    </ng-container>
  `,
  styleUrl: './admin.css',
})
export class AdminProfile {
  private readonly api = inject(AdminApi);
  private readonly auth = inject(AuthStore);
  protected readonly data = loadState(() => forkJoin({
    user: this.auth.refresh(),
    logs: this.api.auditLogs().pipe(catchError(() => of([] as AdminAuditLogResponse[])),
      map((l) => l.filter((x) => x.admin.id === this.auth.user()?.userId).sort((a, b) => time(b.createdAt) - time(a.createdAt)))),
  }));
}
