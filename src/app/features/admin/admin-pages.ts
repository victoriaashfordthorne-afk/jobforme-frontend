import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco';
import { catchError, forkJoin, map, of } from 'rxjs';
import { AdminApi } from '../../core/api/api';
import { loadState } from '../../core/data/load-state';
import { futureDateTime, operatorTransactionIdValidator, requiredText } from '../../core/forms/validators';
import { AppError } from '../../core/http/error.interceptor';
import {
  AdminAuditLogResponse, CreditPackageResponse, JobResponse, JobStatus, PaymentMethod, PaymentResponse, PaymentStatus,
  PhoneChangeResponse, ProviderProfileResponse, ProviderStatus, RefundResponse, RefundStatus, RoleName, UserResponse,
} from '../../core/models/api.models';
import { ConfirmService } from '../../core/ui/confirm.service';
import { AgoPipe, DayPipe, FcfaPipe, NumPipe, toDate } from '../../core/ui/format.pipes';
import { ToastService } from '../../core/ui/toast.service';
import { Avatar, StatusBadge } from '../../shared/cards/cards';
import { Icon } from '../../shared/icon/icon';
import { DataView, FieldError, PageHeader, Pager, Stat, pageCount, pageSlice } from '../../shared/ui/ui';
import { AdminData, downloadCsv } from './admin-data';

const time = (v: string | null | undefined) => toDate(v)?.getTime() ?? 0;
const byNewest = <T,>(key: (x: T) => string | null | undefined) => (a: T, b: T) => time(key(b)) - time(key(a));
const PAGE = 12;

/** Shared confirm-then-call helper for admin actions. */
abstract class AdminAction {
  protected readonly api = inject(AdminApi);
  protected readonly confirm = inject(ConfirmService);
  protected readonly toast = inject(ToastService);
  protected readonly busy = signal<number | null>(null);
}

/* ============================== Page 31 — Overview ============================== */
@Component({
  selector: 'app-admin-overview',
  imports: [RouterLink, TranslocoDirective, Icon, Avatar, StatusBadge, AgoPipe, FcfaPipe, NumPipe, DataView, PageHeader, Stat],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './admin-overview.html',
  styleUrl: './admin.css',
})
export class AdminOverview extends AdminAction {
  private readonly data$ = inject(AdminData);
  protected readonly data = loadState(() => forkJoin({
    users: this.api.users(),
    jobs: this.data$.allJobs(),
    payments: this.api.payments().pipe(catchError(() => of([] as PaymentResponse[]))),
    refunds: this.api.refunds().pipe(catchError(() => of([] as RefundResponse[]))),
    providers: this.api.providers().pipe(catchError(() => of([] as ProviderProfileResponse[]))),
    phones: this.api.phoneChanges('PENDING').pipe(catchError(() => of([] as PhoneChangeResponse[]))),
    audit: this.api.auditLogs().pipe(catchError(() => of([] as AdminAuditLogResponse[]))),
  }));
  protected readonly k = computed(() => {
    const d = this.data.data();
    if (!d) return null;
    const ok = d.payments.filter((p) => p.paymentStatus === 'SUCCESSFUL');
    return {
      users: d.users.length,
      suspended: d.users.filter((u) => u.accountStatus === 'SUSPENDED').length,
      providers: d.providers.filter((p) => p.providerStatus === 'ACTIVE').length,
      activeJobs: d.jobs.filter((j) => j.status === 'ACTIVE').length,
      filledJobs: d.jobs.filter((j) => j.status === 'FILLED').length,
      revenue: ok.reduce((s, p) => s + Number(p.amount), 0),
      creditsSold: ok.reduce((s, p) => s + p.creditsToReceive, 0),
      pendingPayments: d.payments.filter((p) => p.paymentStatus === 'PENDING').length,
      pendingRefunds: d.refunds.filter((r) => r.status === 'PENDING').length,
      approvedRefunds: d.refunds.filter((r) => r.status === 'APPROVED').length,
      pendingPhones: d.phones.length,
    };
  });
  protected readonly recentUsers = computed(() => [...(this.data.data()?.users ?? [])].sort(byNewest((u) => u.createdAt)).slice(0, 6));
  protected readonly recentPayments = computed(() => [...(this.data.data()?.payments ?? [])].sort(byNewest((p) => p.createdAt)).slice(0, 6));
  protected readonly recentAudit = computed(() => [...(this.data.data()?.audit ?? [])].sort(byNewest((a) => a.createdAt)).slice(0, 6));
}

/* ============================== Page 32 — Users ============================== */
@Component({
  selector: 'app-admin-users',
  imports: [RouterLink, TranslocoDirective, Icon, Avatar, StatusBadge, DayPipe, DataView, PageHeader, Pager],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ng-container *transloco="let t">
      <app-page-header eyebrowKey="shell.space.admin" titleKey="ausers.title" subtitleKey="ausers.sub" />
      <div class="toolbar-row">
        <label class="field grow"><span class="label">{{ t('ausers.search') }}</span>
          <input class="input" type="search" [value]="q()" (input)="q.set($any($event.target).value); page.set(1)" [placeholder]="t('ausers.searchPh')" />
        </label>
        <label class="field"><span class="label">{{ t('ausers.role') }}</span>
          <select class="select" (change)="role.set($any($event.target).value); page.set(1)">
            <option value="">{{ t('myjobs.all') }}</option>
            @for (r of roles; track r) { <option [value]="r">{{ t('role.' + r) }}</option> }
          </select>
        </label>
        <label class="field"><span class="label">{{ t('ausers.status') }}</span>
          <select class="select" (change)="status.set($any($event.target).value); page.set(1)">
            <option value="">{{ t('myjobs.all') }}</option>
            <option value="ACTIVE">{{ t('accountStatus.ACTIVE') }}</option>
            <option value="SUSPENDED">{{ t('accountStatus.SUSPENDED') }}</option>
          </select>
        </label>
      </div>
      <section class="card card-pad">
        <app-data-view [status]="data.status()" [errorKey]="data.error()?.messageKey" (retry)="data.reload()" skeleton="row" [count]="6"
                       [empty]="!filtered().length" emptyTitleKey="ausers.empty" emptyImage="/images/states/empty-inbox.jpg">
          <p class="count">{{ t('ausers.count', { count: filtered().length }) }}</p>
          <div class="table-wrap">
            <table class="table">
              <caption class="sr-only">{{ t('ausers.title') }}</caption>
              <thead><tr><th scope="col">{{ t('ausers.col.user') }}</th><th scope="col">{{ t('auth.phone') }}</th><th scope="col">{{ t('ausers.role') }}</th><th scope="col">{{ t('ausers.status') }}</th><th scope="col">{{ t('ausers.col.joined') }}</th><th scope="col"><span class="sr-only">{{ t('myjobs.col.actions') }}</span></th></tr></thead>
              <tbody>
                @for (u of visible(); track u.id) {
                  <tr>
                    <td><span class="who"><app-avatar [name]="u.fullName" [photo]="u.profilePhoto" [size]="34" /><span><a [routerLink]="['/admin/users', u.id]" class="cell-strong">{{ u.fullName }}</a><br /><small class="muted">{{ u.email || '—' }}</small></span></span></td>
                    <td class="nowrap">{{ u.phoneNumber }}</td>
                    <td>@for (r of u.roles; track r) { <span class="badge badge-info">{{ t('role.' + r) }}</span> }</td>
                    <td><app-status [value]="u.accountStatus" group="accountStatus" /></td>
                    <td class="nowrap">{{ u.createdAt | day }}</td>
                    <td><a [routerLink]="['/admin/users', u.id]" class="btn btn-ghost btn-sm">{{ t('ausers.manage') }} <app-icon name="chevron-right" [size]="14" /></a></td>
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
export class AdminUsers {
  private readonly api = inject(AdminApi);
  protected readonly data = loadState(() => this.api.users().pipe(map((l) => [...l].sort(byNewest((u) => u.createdAt)))));
  protected readonly roles: RoleName[] = ['CUSTOMER', 'SERVICE_PROVIDER', 'ADMIN'];
  protected readonly q = signal('');
  protected readonly role = signal('');
  protected readonly status = signal('');
  protected readonly page = signal(1);
  protected readonly filtered = computed(() => {
    const q = this.q().trim().toLowerCase();
    return (this.data.data() ?? []).filter((u) =>
      (!q || `${u.fullName} ${u.email ?? ''} ${u.phoneNumber}`.toLowerCase().includes(q)) &&
      (!this.role() || u.roles.includes(this.role() as RoleName)) &&
      (!this.status() || u.accountStatus === this.status()));
  });
  protected readonly pages = computed(() => pageCount(this.filtered().length, PAGE));
  protected readonly visible = computed(() => pageSlice(this.filtered(), this.page(), PAGE));
}

/* ============================== Page 33 — User details and suspension ============================== */
@Component({
  selector: 'app-admin-user-detail',
  imports: [RouterLink, ReactiveFormsModule, TranslocoDirective, Avatar, StatusBadge, DayPipe, FieldError, DataView],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ng-container *transloco="let t">
      <nav class="crumbs" [attr.aria-label]="t('a11y.breadcrumb')"><a routerLink="/admin/users">{{ t('ausers.title') }}</a> / <span>{{ t('auser.title') }}</span></nav>
      <app-data-view [status]="data.status()" [errorKey]="data.error()?.messageKey" (retry)="data.reload()" skeleton="block">
        @if (data.data(); as d) {
          <section class="card card-pad head">
            <app-avatar [name]="d.user.fullName" [photo]="d.user.profilePhoto" [size]="80" />
            <div class="grow">
              <h1>{{ d.user.fullName }}</h1>
              <p class="muted">{{ d.user.email || '—' }} · {{ d.user.phoneNumber }}</p>
              <div class="row wrap">@for (r of d.user.roles; track r) { <span class="badge badge-info">{{ t('role.' + r) }}</span> } <app-status [value]="d.user.accountStatus" group="accountStatus" /></div>
            </div>
          </section>
          <div class="dash-grid two">
            <div class="stack">
              <section class="card card-pad">
                <h2 class="card-title">{{ t('auser.account') }}</h2>
                <dl class="dl">
                  <div><dt>{{ t('auser.id') }}</dt><dd>#{{ d.user.id }}</dd></div>
                  <div><dt>{{ t('ausers.col.joined') }}</dt><dd>{{ d.user.createdAt | day: true }}</dd></div>
                  <div><dt>{{ t('ausers.status') }}</dt><dd>{{ t('accountStatus.' + d.user.accountStatus) }}</dd></div>
                </dl>
              </section>
              <section class="card card-pad">
                <h2 class="card-title">{{ t('auser.history') }}</h2>
                @if (d.suspensions.length) {
                  <ul class="plain">
                    @for (s of d.suspensions; track s.id) {
                      <li class="line">
                        <div class="grow">
                          <strong class="small">{{ s.reason }}</strong>
                          <small class="muted d">{{ t('auser.suspendedOn', { date: (s.suspendedAt | day: true), by: s.admin.fullName }) }}</small>
                          @if (s.suspensionEndsAt) { <small class="muted d">{{ t('auser.until', { date: (s.suspensionEndsAt | day: true) }) }}</small> }
                          @if (s.reactivatedAt) { <small class="muted d">{{ t('auser.reactivatedOn', { date: (s.reactivatedAt | day: true) }) }}</small> }
                        </div>
                        <span class="badge" [class.badge-danger]="s.active" [class.badge-muted]="!s.active">{{ t(s.active ? 'auser.active' : 'auser.ended') }}</span>
                      </li>
                    }
                  </ul>
                } @else { <p class="muted small">{{ t('auser.noHistory') }}</p> }
              </section>
            </div>
            <aside class="stack">
              @if (d.user.roles.includes('ADMIN')) {
                <section class="card card-pad"><p class="muted small">{{ t('auser.adminProtected') }}</p></section>
              } @else if (d.user.accountStatus === 'ACTIVE') {
                <form class="card card-pad form" [formGroup]="form" (ngSubmit)="suspend(d.user)" novalidate>
                  <h2 class="card-title">{{ t('auser.suspendTitle') }}</h2>
                  <p class="muted small">{{ t('auser.suspendText') }}</p>
                  <div class="field"><label class="label" for="admin-pages-reason">{{ t('auser.reason') }}</label>
                    <textarea id="admin-pages-reason" class="textarea" rows="3" maxlength="500" formControlName="reason"></textarea>
                    <app-field-error [control]="form.controls.reason" [submitted]="submitted()" />
                  </div>
                  <div class="field"><label class="label" for="admin-pages-endsat">{{ t('auser.endsAt') }} <span class="muted">({{ t('form.optional') }})</span></label>
                    <input id="admin-pages-endsat" class="input" type="datetime-local" formControlName="endsAt" />
                    <span class="hint">{{ t('auser.endsHint') }}</span>
                    <app-field-error [control]="form.controls.endsAt" [submitted]="submitted()" />
                  </div>
                  <button type="submit" class="btn btn-danger btn-block" [disabled]="working()">{{ t('auser.suspend') }}</button>
                </form>
              } @else {
                <section class="card card-pad form">
                  <h2 class="card-title">{{ t('auser.reactivateTitle') }}</h2>
                  <p class="muted small">{{ t('auser.reactivateText') }}</p>
                  <button type="button" class="btn btn-success btn-block" [disabled]="working()" (click)="reactivate(d.user)">{{ t('auser.reactivate') }}</button>
                </section>
              }
            </aside>
          </div>
        }
      </app-data-view>
    </ng-container>
  `,
  styleUrl: './admin.css',
})
export class AdminUserDetail extends AdminAction {
  private readonly fb = inject(FormBuilder);
  readonly id = input.required<string>();
  protected readonly data = loadState(() => forkJoin({
    user: this.api.user(Number(this.id())),
    suspensions: this.api.suspensions(Number(this.id())).pipe(catchError(() => of([])), map((l) => [...l].sort(byNewest((s) => s.suspendedAt)))),
  }), { immediate: false });
  protected readonly submitted = signal(false);
  protected readonly working = signal(false);
  protected readonly form = this.fb.nonNullable.group({ reason: ['', [Validators.required, Validators.maxLength(500)]], endsAt: ['', futureDateTime] });
  constructor() { super(); effect(() => { this.id(); this.data.reload(); }); }

  protected async suspend(u: UserResponse) {
    this.submitted.set(true);
    if (this.form.invalid) return;
    const r = await this.confirm.ask({ titleKey: 'auser.suspendConfirm', messageKey: 'auser.suspendConfirmText', params: { name: u.fullName }, confirmKey: 'auser.suspend', tone: 'danger' });
    if (!r.confirmed) return;
    const v = this.form.getRawValue();
    this.working.set(true);
    this.api.suspendUser(u.id, { reason: v.reason.trim(), suspensionEndsAt: v.endsAt ? `${v.endsAt}:00`.slice(0, 19) : null }).subscribe({
      next: () => { this.working.set(false); this.form.reset(); this.submitted.set(false); this.toast.success('auser.suspendedToast', { name: u.fullName }); this.data.reload(); },
      error: (e: AppError) => { this.working.set(false); this.toast.error(e.messageKey); },
    });
  }
  protected async reactivate(u: UserResponse) {
    const r = await this.confirm.ask({ titleKey: 'auser.reactivateTitle', messageKey: 'auser.reactivateConfirm', params: { name: u.fullName }, confirmKey: 'auser.reactivate' });
    if (!r.confirmed) return;
    this.working.set(true);
    this.api.reactivateUser(u.id).subscribe({
      next: () => { this.working.set(false); this.toast.success('auser.reactivatedToast', { name: u.fullName }); this.data.reload(); },
      error: (e: AppError) => { this.working.set(false); this.toast.error(e.messageKey); },
    });
  }
}

/* ============================== Page 34 — Jobs ============================== */
@Component({
  selector: 'app-admin-jobs',
  imports: [RouterLink, TranslocoDirective, Icon, StatusBadge, AgoPipe, FcfaPipe, DataView, PageHeader, Pager],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ng-container *transloco="let t">
      <app-page-header eyebrowKey="shell.space.admin" titleKey="ajobs.title" subtitleKey="ajobs.sub" />
      <div class="toolbar-row">
        <div class="row wrap" role="group" [attr.aria-label]="t('myjobs.filter')">
          @for (s of statuses; track s) { <button type="button" class="chip" [attr.aria-pressed]="status() === s" (click)="setStatus(s)">{{ t('jobStatus.' + s) }}</button> }
        </div>
        <label class="field grow"><span class="sr-only">{{ t('ausers.search') }}</span>
          <input class="input" type="search" [value]="q()" (input)="q.set($any($event.target).value); page.set(1)" [placeholder]="t('ajobs.searchPh')" />
        </label>
      </div>
      <section class="card card-pad">
        <app-data-view [status]="data.status()" [errorKey]="data.error()?.messageKey" (retry)="data.reload()" skeleton="row" [count]="6"
                       [empty]="!filtered().length" emptyTitleKey="ajobs.empty" emptyImage="/images/categories/painting.jpg">
          <div class="table-wrap">
            <table class="table">
              <caption class="sr-only">{{ t('ajobs.title') }}</caption>
              <thead><tr><th scope="col">{{ t('myjobs.col.job') }}</th><th scope="col">{{ t('papps.col.customer') }}</th><th scope="col">{{ t('jobs.budget') }}</th><th scope="col">{{ t('myjobs.col.status') }}</th><th scope="col"><span class="sr-only">{{ t('myjobs.col.actions') }}</span></th></tr></thead>
              <tbody>
                @for (j of visible(); track j.id) {
                  <tr>
                    <td><a [routerLink]="['/jobs', j.id]" class="cell-strong">{{ j.title }}</a><br /><small class="muted">#{{ j.id }} · {{ t('category.' + j.category) }} · {{ j.neighborhood }} · {{ j.createdAt | ago }}</small></td>
                    <td>{{ j.customer.fullName }}</td>
                    <td class="nowrap">{{ j.budget | fcfa }}</td>
                    <td><app-status [value]="j.status" group="jobStatus" /></td>
                    <td class="nowrap">
                      @if (j.status === 'ACTIVE') { <button type="button" class="btn btn-ghost btn-sm danger" [disabled]="busy() === j.id" (click)="suspend(j)"><app-icon name="ban" [size]="15" /> {{ t('ajobs.suspend') }}</button> }
                      @if (j.status === 'SUSPENDED') { <button type="button" class="btn btn-ghost btn-sm" [disabled]="busy() === j.id" (click)="reactivate(j)"><app-icon name="refresh" [size]="15" /> {{ t('ajobs.reactivate') }}</button> }
                      @if (j.status === 'ACTIVE' || j.status === 'SUSPENDED' || j.status === 'EXPIRED') {
                        <button type="button" class="btn btn-ghost btn-sm danger" [disabled]="busy() === j.id" (click)="remove(j)"><app-icon name="trash" [size]="15" /> {{ t('ajobs.delete') }}</button>
                      }
                    </td>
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
export class AdminJobs extends AdminAction {
  protected readonly statuses: JobStatus[] = ['ACTIVE', 'SUSPENDED', 'FILLED', 'EXPIRED', 'DELETED'];
  protected readonly status = signal<JobStatus>('ACTIVE');
  protected readonly q = signal('');
  protected readonly page = signal(1);
  protected readonly data = loadState(() => this.api.jobsByStatus(this.status()).pipe(map((l) => [...l].sort(byNewest((j) => j.createdAt)))));
  protected readonly filtered = computed(() => {
    const q = this.q().trim().toLowerCase();
    return (this.data.data() ?? []).filter((j) => !q || `${j.title} ${j.customer.fullName} ${j.neighborhood} ${j.id}`.toLowerCase().includes(q));
  });
  protected readonly pages = computed(() => pageCount(this.filtered().length, PAGE));
  protected readonly visible = computed(() => pageSlice(this.filtered(), this.page(), PAGE));
  protected setStatus(s: JobStatus) { this.status.set(s); this.page.set(1); this.data.reload(); }

  protected async suspend(j: JobResponse) {
    const r = await this.confirm.ask({ titleKey: 'ajobs.suspendTitle', messageKey: 'ajobs.suspendText', params: { title: j.title }, confirmKey: 'ajobs.suspend', tone: 'danger', inputLabelKey: 'ajobs.reason', inputMaxLength: 500 });
    if (!r.confirmed) return;
    if (!r.text) { this.toast.error('apiErr.reasonRequired'); return; }
    this.busy.set(j.id);
    this.api.suspendJob(j.id, r.text).subscribe({
      next: () => { this.busy.set(null); this.toast.success('ajobs.suspendedToast'); this.data.reload(); },
      error: (e: AppError) => { this.busy.set(null); this.toast.error(e.messageKey); },
    });
  }
  protected async reactivate(j: JobResponse) {
    const r = await this.confirm.ask({ titleKey: 'ajobs.reactivateTitle', messageKey: 'ajobs.reactivateText', params: { title: j.title }, confirmKey: 'ajobs.reactivate' });
    if (!r.confirmed) return;
    this.busy.set(j.id);
    this.api.reactivateJob(j.id).subscribe({
      next: () => { this.busy.set(null); this.toast.success('ajobs.reactivatedToast'); this.data.reload(); },
      error: (e: AppError) => { this.busy.set(null); this.toast.error(e.messageKey); },
    });
  }
  /** Soft delete with a required reason; providers with a pending application get their credit back. */
  protected async remove(j: JobResponse) {
    const r = await this.confirm.ask({
      titleKey: 'ajobs.deleteTitle', messageKey: 'ajobs.deleteText', params: { title: j.title },
      confirmKey: 'ajobs.delete', tone: 'danger', inputLabelKey: 'ajobs.reason', inputMaxLength: 500,
    });
    if (!r.confirmed) return;
    if (!r.text.trim()) { this.toast.error('apiErr.reasonRequired'); return; }
    this.busy.set(j.id);
    this.api.deleteJob(j.id, { reason: r.text.trim() }).subscribe({
      next: () => { this.busy.set(null); this.toast.success('ajobs.deletedToast'); this.data.reload(); },
      error: (e: AppError) => { this.busy.set(null); this.toast.error(e.messageKey); },
    });
  }
}

/* ============================== Page 35 — Missions (engagements) ============================== */
@Component({
  selector: 'app-admin-missions',
  imports: [RouterLink, TranslocoDirective, FcfaPipe, DayPipe, DataView, PageHeader, Stat, Pager],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ng-container *transloco="let t">
      <app-page-header eyebrowKey="shell.space.admin" titleKey="amissions.title" subtitleKey="amissions.sub" />
      <app-data-view [status]="data.status()" [errorKey]="data.error()?.messageKey" (retry)="data.reload()" skeleton="stat" [count]="3">
        <div class="stats-row">
          <app-stat icon="handshake" [value]="filled().length" labelKey="amissions.engaged" />
          <app-stat icon="briefcase" [value]="active()" labelKey="amissions.open" />
          <app-stat icon="trending-up" [value]="rate()" labelKey="amissions.fillRate" />
        </div>
        <section class="card card-pad">
          <h2 class="card-title">{{ t('amissions.listTitle') }}</h2>
          <p class="muted small">{{ t('amissions.listText') }}</p>
          @if (filled().length) {
            <div class="table-wrap">
              <table class="table">
                <caption class="sr-only">{{ t('amissions.listTitle') }}</caption>
                <thead><tr><th scope="col">{{ t('myjobs.col.job') }}</th><th scope="col">{{ t('papps.col.customer') }}</th><th scope="col">{{ t('jobs.category') }}</th><th scope="col">{{ t('jobs.budget') }}</th><th scope="col">{{ t('amissions.published') }}</th></tr></thead>
                <tbody>
                  @for (j of visible(); track j.id) {
                    <tr>
                      <td><a [routerLink]="['/jobs', j.id]" class="cell-strong">{{ j.title }}</a><br /><small class="muted">#{{ j.id }} · {{ j.neighborhood }}</small></td>
                      <td>{{ j.customer.fullName }}</td>
                      <td>{{ t('category.' + j.category) }}</td>
                      <td class="nowrap">{{ j.budget | fcfa }}</td>
                      <td class="nowrap">{{ j.createdAt | day }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
            <app-pager [page]="page()" [pages]="pages()" (go)="page.set($event)" />
          } @else {
            <p class="muted">{{ t('amissions.empty') }}</p>
          }
        </section>
      </app-data-view>
    </ng-container>
  `,
  styleUrl: './admin.css',
})
export class AdminMissions {
  private readonly api = inject(AdminApi);
  protected readonly data = loadState(() => forkJoin({ filled: this.api.jobsByStatus('FILLED'), active: this.api.jobsByStatus('ACTIVE') }));
  protected readonly page = signal(1);
  protected readonly filled = computed(() => [...(this.data.data()?.filled ?? [])].sort(byNewest((j) => j.createdAt)));
  protected readonly active = computed(() => this.data.data()?.active.length ?? 0);
  protected readonly rate = computed(() => {
    const total = this.filled().length + this.active();
    return total ? `${Math.round((this.filled().length / total) * 100)} %` : '—';
  });
  protected readonly pages = computed(() => pageCount(this.filled().length, PAGE));
  protected readonly visible = computed(() => pageSlice(this.filled(), this.page(), PAGE));
}

/* ============================== Page 36 — Providers ============================== */
@Component({
  selector: 'app-admin-providers',
  imports: [RouterLink, TranslocoDirective, Icon, StatusBadge, DayPipe, DataView, PageHeader, Pager],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ng-container *transloco="let t">
      <app-page-header eyebrowKey="shell.space.admin" titleKey="aprov.title" subtitleKey="aprov.sub" />
      <div class="toolbar-row" role="group" [attr.aria-label]="t('myjobs.filter')">
        @for (s of statuses; track s) { <button type="button" class="chip" [attr.aria-pressed]="status() === s" (click)="status.set(s); page.set(1)">{{ s === 'ALL' ? t('myjobs.all') : t('providerStatus.' + s) }} <span class="muted">({{ countFor(s) }})</span></button> }
      </div>
      <section class="card card-pad">
        <app-data-view [status]="data.status()" [errorKey]="data.error()?.messageKey" (retry)="data.reload()" skeleton="row" [count]="6"
                       [empty]="!filtered().length" emptyTitleKey="aprov.empty" emptyImage="/images/categories/mechanics.jpg">
          <div class="table-wrap">
            <table class="table">
              <caption class="sr-only">{{ t('aprov.title') }}</caption>
              <thead><tr><th scope="col">{{ t('aprov.col.profile') }}</th><th scope="col">{{ t('pprofile.area') }}</th><th scope="col">{{ t('pprofile.skills') }}</th><th scope="col">{{ t('credits.balance') }}</th><th scope="col">{{ t('ausers.status') }}</th><th scope="col"><span class="sr-only">{{ t('myjobs.col.actions') }}</span></th></tr></thead>
              <tbody>
                @for (p of visible(); track p.id) {
                  <tr>
                    <td><a [routerLink]="['/freelancers', p.id]" class="cell-strong">#{{ p.id }}</a><br /><small class="muted">{{ t('aprov.since', { date: (p.createdAt | day) }) }}</small></td>
                    <td>{{ p.neighborhood || '—' }}</td>
                    <td class="small">@for (s of p.skills; track s; let last = $last) { {{ t('category.' + s) }}@if (!last) {, } }</td>
                    <td><strong>{{ p.creditsBalance }}</strong></td>
                    <td><app-status [value]="p.providerStatus" group="providerStatus" /></td>
                    <td class="nowrap">
                      <a [routerLink]="['/admin/users', p.userId]" class="btn btn-ghost btn-sm">{{ t('aprov.account') }}</a>
                      <a routerLink="/admin/credit-adjustments" [queryParams]="{ provider: p.id }" class="btn btn-ghost btn-sm">{{ t('aprov.adjust') }}</a>
                      @if (p.providerStatus === 'ACTIVE') { <button type="button" class="btn btn-ghost btn-sm danger" [disabled]="busy() === p.id" (click)="suspend(p)"><app-icon name="ban" [size]="15" /> {{ t('aprov.suspend') }}</button> }
                    </td>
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
export class AdminProviders extends AdminAction {
  protected readonly data = loadState(() => this.api.providers().pipe(map((l) => [...l].sort(byNewest((p) => p.createdAt)))));
  protected readonly statuses: (ProviderStatus | 'ALL')[] = ['ALL', 'ACTIVE', 'INCOMPLETE', 'SUSPENDED'];
  protected readonly status = signal<ProviderStatus | 'ALL'>('ALL');
  protected readonly page = signal(1);
  protected readonly filtered = computed(() => (this.data.data() ?? []).filter((p) => this.status() === 'ALL' || p.providerStatus === this.status()));
  protected readonly pages = computed(() => pageCount(this.filtered().length, PAGE));
  protected readonly visible = computed(() => pageSlice(this.filtered(), this.page(), PAGE));
  protected countFor(s: ProviderStatus | 'ALL') { return (this.data.data() ?? []).filter((p) => s === 'ALL' || p.providerStatus === s).length; }

  protected async suspend(p: ProviderProfileResponse) {
    const r = await this.confirm.ask({ titleKey: 'aprov.suspendTitle', messageKey: 'aprov.suspendText', params: { id: p.id }, confirmKey: 'aprov.suspend', tone: 'danger' });
    if (!r.confirmed) return;
    this.busy.set(p.id);
    this.api.suspendProvider(p.id).subscribe({
      next: (u) => { this.busy.set(null); this.data.data.set((this.data.data() ?? []).map((x) => (x.id === u.id ? u : x))); this.toast.success('aprov.suspendedToast'); },
      error: (e: AppError) => { this.busy.set(null); this.toast.error(e.messageKey); },
    });
  }
}

/* ============================== Page 37 — Payments ============================== */
@Component({
  selector: 'app-admin-payments',
  imports: [ReactiveFormsModule, TranslocoDirective, Icon, StatusBadge, DayPipe, FcfaPipe, FieldError, DataView, PageHeader, Pager, Stat],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ng-container *transloco="let t">
      <app-page-header eyebrowKey="shell.space.admin" titleKey="apay.title" subtitleKey="apay.sub">
        <button type="button" class="btn btn-outline" [disabled]="!filtered().length" (click)="exportCsv()"><app-icon name="file-text" [size]="18" /> {{ t('apay.export') }}</button>
      </app-page-header>
      <app-data-view [status]="data.status()" [errorKey]="data.error()?.messageKey" (retry)="data.reload()" skeleton="row" [count]="6">
        <div class="stats-row">
          <app-stat icon="wallet" [value]="(totals().revenue | fcfa)" labelKey="apay.revenue" [accent]="true" />
          <app-stat icon="check-circle" [value]="totals().ok" labelKey="paymentStatus.SUCCESSFUL" />
          <app-stat icon="clock" [value]="totals().pending" labelKey="paymentStatus.PENDING" />
          <app-stat icon="alert" [value]="totals().failed" labelKey="apay.failedOrCancelled" />
        </div>
        <div class="toolbar-row">
          <label class="field grow"><span class="sr-only">{{ t('ausers.search') }}</span>
            <input class="input" type="search" [value]="q()" (input)="q.set($any($event.target).value); page.set(1)" [placeholder]="t('apay.searchPh')" />
          </label>
          <label class="field"><span class="sr-only">{{ t('ausers.status') }}</span>
            <select class="select" (change)="status.set($any($event.target).value); page.set(1)">
              <option value="">{{ t('apay.allStatuses') }}</option>
              @for (s of statuses; track s) { <option [value]="s">{{ t('paymentStatus.' + s) }}</option> }
            </select>
          </label>
          <label class="field"><span class="sr-only">{{ t('credits.operator') }}</span>
            <select class="select" (change)="method.set($any($event.target).value); page.set(1)">
              <option value="">{{ t('apay.allOperators') }}</option>
              <option value="MTN_MOBILE_MONEY">{{ t('paymentMethod.MTN_MOBILE_MONEY') }}</option>
              <option value="ORANGE_MONEY">{{ t('paymentMethod.ORANGE_MONEY') }}</option>
            </select>
          </label>
          <label class="field"><span class="sr-only">{{ t('apay.from') }}</span><input class="input" type="date" [value]="from()" (change)="from.set($any($event.target).value); page.set(1)" [attr.aria-label]="t('apay.from')" /></label>
          <label class="field"><span class="sr-only">{{ t('apay.to') }}</span><input class="input" type="date" [value]="to()" (change)="to.set($any($event.target).value); page.set(1)" [attr.aria-label]="t('apay.to')" /></label>
        </div>
        @if (reviewing(); as p) {
          <section class="card card-pad review-panel" id="pay-review" aria-labelledby="pay-review-title">
            <div class="row wrap between">
              <h2 id="pay-review-title" class="card-title">{{ t('apay.reviewTitle', { ref: p.transactionReference }) }}</h2>
              <app-status [value]="p.paymentStatus" group="paymentStatus" />
            </div>
            <dl class="facts">
              <dt>{{ t('credits.operator') }}</dt><dd>{{ t('paymentMethod.' + p.paymentMethod) }}</dd>
              <dt>{{ t('apay.payerPhone') }}</dt><dd class="mono">{{ p.paymentPhoneNumber ?? '—' }}</dd>
              <dt>{{ t('credits.col.amount') }}</dt><dd><strong>{{ p.amount | fcfa }}</strong> · {{ t('credits.count', { count: p.creditsToReceive }) }}</dd>
              <dt>{{ t('apay.submittedId') }}</dt>
              <dd>@if (p.operatorTransactionId) { <span class="mono">{{ p.operatorTransactionId }}</span> <small class="muted">{{ p.proofSubmittedAt | day: true }}</small> } @else { <span class="muted">{{ t('apay.noIdYet') }}</span> }</dd>
            </dl>
            <p class="hint">{{ t('apay.reviewHint') }}</p>
            <form class="review-form" [formGroup]="confirmForm" (ngSubmit)="confirmPayment(p)" novalidate>
              <div class="field">
                <label class="label" for="apay-tx">{{ t('apay.verifiedId') }}</label>
                <input id="apay-tx" class="input mono" formControlName="operatorTransactionId" maxlength="120" autocomplete="off" aria-describedby="apay-tx-hint e-apay-tx" />
                <p id="apay-tx-hint" class="hint">{{ t('apay.verifiedIdHint') }}</p>
                <app-field-error id="e-apay-tx" [control]="confirmForm.controls.operatorTransactionId" [submitted]="reviewSubmitted()" />
              </div>
              <div class="field">
                <label class="label" for="apay-amount">{{ t('apay.amountReceived') }}</label>
                <input id="apay-amount" class="input" type="number" min="0" step="0.01" formControlName="amountReceived" aria-describedby="e-apay-amount" />
                <app-field-error id="e-apay-amount" [control]="confirmForm.controls.amountReceived" [submitted]="reviewSubmitted()" />
              </div>
              <div class="field">
                <label class="label" for="apay-note">{{ t('apay.note') }}</label>
                <textarea id="apay-note" class="textarea" rows="2" maxlength="500" formControlName="note"></textarea>
              </div>
              @if (reviewError()) { <p class="form-error" role="alert"><app-icon name="alert" [size]="16" /> {{ t(reviewError()!) }}</p> }
              @if (p.paymentStatus === 'PENDING') {
                <div class="row wrap">
                  <button type="submit" class="btn btn-success" [disabled]="busy() === p.id">@if (busy() === p.id) { <span class="spinner" aria-hidden="true"></span> } <app-icon name="check" [size]="16" /> {{ t('apay.confirm') }}</button>
                  <button type="button" class="btn btn-ghost danger" [disabled]="busy() === p.id" (click)="rejectPayment(p)">{{ t('apay.reject') }}</button>
                  <button type="button" class="btn btn-ghost" (click)="reviewingId.set(null)">{{ t('actions.close') }}</button>
                </div>
              } @else {
                <button type="button" class="btn btn-ghost" (click)="reviewingId.set(null)">{{ t('actions.close') }}</button>
              }
            </form>
          </section>
        }
        <section class="card card-pad">
          @if (filtered().length) {
            <div class="table-wrap">
              <table class="table">
                <caption class="sr-only">{{ t('apay.title') }}</caption>
                <thead><tr><th scope="col">{{ t('apay.col.ref') }}</th><th scope="col">{{ t('credits.operator') }}</th><th scope="col">{{ t('credits.col.amount') }}</th><th scope="col">{{ t('apay.col.credits') }}</th><th scope="col">{{ t('apay.col.operatorId') }}</th><th scope="col">{{ t('ausers.status') }}</th><th scope="col">{{ t('credits.col.date') }}</th><th scope="col">{{ t('apay.col.paid') }}</th><th scope="col"><span class="sr-only">{{ t('myjobs.col.actions') }}</span></th></tr></thead>
                <tbody>
                  @for (p of visible(); track p.id) {
                    <tr>
                      <td class="mono">{{ p.transactionReference }}<br /><small class="muted">#{{ p.id }}</small></td>
                      <td class="nowrap">{{ t('paymentMethod.' + p.paymentMethod) }}</td>
                      <td class="nowrap"><strong>{{ p.amount | fcfa }}</strong></td>
                      <td>{{ p.creditsToReceive }}</td>
                      <td class="mono small">{{ p.operatorTransactionId ?? '—' }}</td>
                      <td><app-status [value]="p.paymentStatus" group="paymentStatus" />
                        @if (p.paymentStatus === 'FAILED' && p.reviewNote) { <br /><small class="muted">{{ p.reviewNote }}</small> }</td>
                      <td class="nowrap">{{ p.createdAt | day: true }}</td>
                      <td class="nowrap">{{ p.paidAt | day: true }}</td>
                      <td class="nowrap">
                        <button type="button" class="btn btn-sm" [class.btn-primary]="p.paymentStatus === 'PENDING'" [class.btn-ghost]="p.paymentStatus !== 'PENDING'" (click)="openReview(p)">
                          {{ t(p.paymentStatus === 'PENDING' ? 'apay.review' : 'apay.details') }}
                        </button>
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
            <app-pager [page]="page()" [pages]="pages()" (go)="page.set($event)" />
          } @else { <p class="muted">{{ t('apay.empty') }}</p> }
        </section>
      </app-data-view>
    </ng-container>
  `,
  styleUrl: './admin.css',
})
export class AdminPayments extends AdminAction {
  private readonly transloco = inject(TranslocoService);
  private readonly fb = inject(FormBuilder);
  protected readonly data = loadState(() => this.api.payments().pipe(map((l) => [...l].sort(byNewest((p) => p.createdAt)))));
  protected readonly statuses: PaymentStatus[] = ['PENDING', 'SUCCESSFUL', 'FAILED', 'CANCELLED', 'REFUNDED'];
  protected readonly q = signal('');
  /** Pending payments first: they are the ones waiting for an administrator. */
  protected readonly status = signal('PENDING');

  protected readonly reviewingId = signal<number | null>(null);
  protected readonly reviewing = computed(() => (this.data.data() ?? []).find((p) => p.id === this.reviewingId()) ?? null);
  protected readonly reviewSubmitted = signal(false);
  protected readonly reviewError = signal<string | null>(null);
  protected readonly confirmForm = this.fb.group({
    operatorTransactionId: ['', [operatorTransactionIdValidator]],
    amountReceived: [null as number | null, [Validators.required, Validators.min(0.01)]],
    note: ['', [Validators.maxLength(500)]],
  });

  protected openReview(p: PaymentResponse) {
    this.reviewingId.set(p.id);
    this.reviewSubmitted.set(false);
    this.reviewError.set(null);
    this.confirmForm.reset({ operatorTransactionId: p.operatorTransactionId ?? '', amountReceived: Number(p.amount), note: '' });
    setTimeout(() => document.getElementById('pay-review')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  }

  protected async confirmPayment(p: PaymentResponse) {
    this.reviewSubmitted.set(true);
    if (this.confirmForm.invalid || this.busy()) return;
    const v = this.confirmForm.getRawValue();
    const txId = (v.operatorTransactionId ?? '').trim();
    if (!txId && !p.operatorTransactionId) { this.reviewError.set('apiErr.txIdRequired'); return; }
    const r = await this.confirm.ask({
      titleKey: 'apay.confirmTitle', messageKey: 'apay.confirmText',
      params: { ref: p.transactionReference, count: p.creditsToReceive }, confirmKey: 'apay.confirm',
    });
    if (!r.confirmed) return;
    this.busy.set(p.id);
    this.reviewError.set(null);
    this.api.confirmPayment(p.id, { operatorTransactionId: txId || null, amountReceived: Number(v.amountReceived), note: (v.note ?? '').trim() || null }).subscribe({
      next: () => { this.busy.set(null); this.toast.success('apay.confirmedToast'); this.data.reload(); },
      error: (e: AppError) => { this.busy.set(null); this.reviewError.set(e.messageKey); },
    });
  }

  protected async rejectPayment(p: PaymentResponse) {
    const r = await this.confirm.ask({
      titleKey: 'apay.rejectTitle', messageKey: 'apay.rejectText', params: { ref: p.transactionReference },
      confirmKey: 'apay.reject', tone: 'danger', inputLabelKey: 'apay.rejectReason', inputMaxLength: 500,
    });
    if (!r.confirmed) return;
    if (r.text.trim().length < 5) { this.toast.error('apay.rejectReasonShort'); return; }
    this.busy.set(p.id);
    this.reviewError.set(null);
    this.api.rejectPayment(p.id, { reason: r.text.trim() }).subscribe({
      next: () => { this.busy.set(null); this.toast.success('apay.rejectedToast'); this.data.reload(); },
      error: (e: AppError) => { this.busy.set(null); this.reviewError.set(e.messageKey); },
    });
  }
  protected readonly method = signal('');
  protected readonly from = signal('');
  protected readonly to = signal('');
  protected readonly page = signal(1);
  protected readonly filtered = computed(() => {
    const q = this.q().trim().toLowerCase();
    const from = this.from() ? new Date(this.from()).getTime() : null;
    const to = this.to() ? new Date(this.to()).getTime() + 86_400_000 : null;
    return (this.data.data() ?? []).filter((p) =>
      (!q || `${p.transactionReference} ${p.id}`.toLowerCase().includes(q)) &&
      (!this.status() || p.paymentStatus === this.status()) &&
      (!this.method() || p.paymentMethod === (this.method() as PaymentMethod)) &&
      (from == null || time(p.createdAt) >= from) && (to == null || time(p.createdAt) < to));
  });
  protected readonly totals = computed(() => {
    const l = this.filtered();
    return {
      revenue: l.filter((p) => p.paymentStatus === 'SUCCESSFUL').reduce((s, p) => s + Number(p.amount), 0),
      ok: l.filter((p) => p.paymentStatus === 'SUCCESSFUL').length,
      pending: l.filter((p) => p.paymentStatus === 'PENDING').length,
      failed: l.filter((p) => p.paymentStatus === 'FAILED' || p.paymentStatus === 'CANCELLED').length,
    };
  });
  protected readonly pages = computed(() => pageCount(this.filtered().length, PAGE));
  protected readonly visible = computed(() => pageSlice(this.filtered(), this.page(), PAGE));

  protected exportCsv() {
    const tr = (k: string) => this.transloco.translate(k);
    downloadCsv(`paiements-${new Date().toISOString().slice(0, 10)}.csv`,
      [tr('apay.col.ref'), 'ID', tr('credits.operator'), tr('credits.col.amount'), tr('apay.col.credits'), tr('ausers.status'), tr('credits.col.date'), tr('apay.col.paid')],
      this.filtered().map((p) => [p.transactionReference, p.id, tr('paymentMethod.' + p.paymentMethod), p.amount, p.creditsToReceive, tr('paymentStatus.' + p.paymentStatus),
        toDate(p.createdAt)?.toISOString() ?? '', toDate(p.paidAt)?.toISOString() ?? '']));
  }
}

/* ============================== Page 38 — Refunds ============================== */
@Component({
  selector: 'app-admin-refunds',
  imports: [ReactiveFormsModule, TranslocoDirective, Icon, StatusBadge, DayPipe, FcfaPipe, FieldError, DataView, PageHeader, Pager],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ng-container *transloco="let t">
      <app-page-header eyebrowKey="shell.space.admin" titleKey="arefunds.title" subtitleKey="arefunds.sub" />
      <div class="toolbar-row" role="group" [attr.aria-label]="t('myjobs.filter')">
        @for (s of statuses; track s) { <button type="button" class="chip" [attr.aria-pressed]="status() === s" (click)="status.set(s); page.set(1)">{{ s === 'ALL' ? t('myjobs.all') : t('refundStatus.' + s) }} <span class="muted">({{ countFor(s) }})</span></button> }
      </div>
      <section class="card card-pad">
        <app-data-view [status]="data.status()" [errorKey]="data.error()?.messageKey" (retry)="data.reload()" skeleton="row" [count]="5"
                       [empty]="!filtered().length" emptyTitleKey="arefunds.empty" emptyImage="/images/states/empty-inbox.jpg">
          <ul class="plain">
            @for (r of visible(); track r.id) {
              <li class="review">
                <div class="row wrap between">
                  <strong>{{ t('arefunds.item', { id: r.id, payment: r.paymentId }) }}</strong>
                  <span class="row"><strong class="amount">{{ r.amount | fcfa }}</strong><app-status [value]="r.status" group="refundStatus" /></span>
                </div>
                <p class="quote">“{{ r.reason }}”</p>
                <p class="small muted">{{ t('arefunds.requested', { date: (r.createdAt | day: true) }) }} @if (r.reviewedAt) { · {{ t('arefunds.reviewed', { date: (r.reviewedAt | day: true) }) }} }</p>
                @if (r.paymentTransactionReference) { <p class="small muted">{{ t('arefunds.paymentRef', { ref: r.paymentTransactionReference, credits: r.creditsToReverse ?? 0 }) }}</p> }
                @if (r.adminResponse) { <p class="small"><strong>{{ t('arefunds.response') }}</strong> {{ r.adminResponse }}</p> }
                @if (r.status === 'COMPLETED' && r.refundOperatorTransactionId) {
                  <p class="small"><strong>{{ t('arefunds.completedInfo') }}</strong> {{ (r.refundedAmount ?? r.amount) | fcfa }} · <span class="mono">{{ r.refundOperatorTransactionId }}</span> · {{ r.completedAt | day: true }}
                    @if (r.completionNote) { <br />{{ r.completionNote }} }</p>
                }
                @if (r.status === 'CANCELLED') { <p class="small"><strong>{{ t('arefunds.cancelledInfo') }}</strong> {{ r.cancellationReason }} · {{ r.cancelledAt | day: true }}</p> }
                <div class="row wrap">
                  @if (r.status === 'PENDING') {
                    <button type="button" class="btn btn-success btn-sm" [disabled]="busy() === r.id" (click)="review(r, 'APPROVED')"><app-icon name="check" [size]="15" /> {{ t('arefunds.approve') }}</button>
                    <button type="button" class="btn btn-ghost btn-sm danger" [disabled]="busy() === r.id" (click)="review(r, 'REJECTED')">{{ t('arefunds.reject') }}</button>
                  }
                  @if (r.status === 'APPROVED' && completingId() !== r.id) {
                    <button type="button" class="btn btn-primary btn-sm" [disabled]="busy() === r.id" (click)="startComplete(r)">{{ t('arefunds.complete') }}</button>
                    <button type="button" class="btn btn-ghost btn-sm danger" [disabled]="busy() === r.id" (click)="cancel(r)">{{ t('arefunds.cancel') }}</button>
                  }
                </div>
                @if (completingId() === r.id) {
                  <form class="review-form" [formGroup]="completeForm" (ngSubmit)="complete(r)" novalidate [attr.aria-label]="t('arefunds.completeTitle')">
                    <p class="hint">{{ t('arefunds.completeHint') }}</p>
                    <div class="field">
                      <label class="label" [for]="'rf-tx-' + r.id">{{ t('arefunds.payoutId') }}</label>
                      <input [id]="'rf-tx-' + r.id" class="input mono" formControlName="refundOperatorTransactionId" maxlength="120" autocomplete="off" />
                      <app-field-error [control]="completeForm.controls.refundOperatorTransactionId" [submitted]="completeSubmitted()" />
                    </div>
                    <div class="row wrap">
                      <div class="field grow">
                        <label class="label" [for]="'rf-amt-' + r.id">{{ t('arefunds.amountSent') }}</label>
                        <input [id]="'rf-amt-' + r.id" class="input" type="number" formControlName="amountRefunded" readonly />
                      </div>
                      <div class="field">
                        <label class="label" [for]="'rf-cur-' + r.id">{{ t('arefunds.currency') }}</label>
                        <input [id]="'rf-cur-' + r.id" class="input" value="XAF" readonly />
                      </div>
                    </div>
                    <div class="field">
                      <label class="label" [for]="'rf-note-' + r.id">{{ t('apay.note') }}</label>
                      <textarea [id]="'rf-note-' + r.id" class="textarea" rows="2" maxlength="1000" formControlName="note"></textarea>
                    </div>
                    @if (completeError()) { <p class="form-error" role="alert"><app-icon name="alert" [size]="16" /> {{ t(completeError()!) }}</p> }
                    <div class="row wrap">
                      <button type="submit" class="btn btn-primary btn-sm" [disabled]="busy() === r.id">@if (busy() === r.id) { <span class="spinner" aria-hidden="true"></span> } {{ t('arefunds.completeCta') }}</button>
                      <button type="button" class="btn btn-ghost btn-sm" (click)="completingId.set(null)">{{ t('actions.cancel') }}</button>
                    </div>
                  </form>
                }
              </li>
            }
          </ul>
          <app-pager [page]="page()" [pages]="pages()" (go)="page.set($event)" />
        </app-data-view>
      </section>
    </ng-container>
  `,
  styleUrl: './admin.css',
})
export class AdminRefunds extends AdminAction {
  private readonly fb = inject(FormBuilder);
  protected readonly data = loadState(() => this.api.refunds().pipe(map((l) => [...l].sort(byNewest((r) => r.createdAt)))));
  protected readonly statuses: (RefundStatus | 'ALL')[] = ['PENDING', 'APPROVED', 'COMPLETED', 'REJECTED', 'CANCELLED', 'ALL'];
  protected readonly completingId = signal<number | null>(null);
  protected readonly completeSubmitted = signal(false);
  protected readonly completeError = signal<string | null>(null);
  protected readonly completeForm = this.fb.nonNullable.group({
    refundOperatorTransactionId: ['', [Validators.required, operatorTransactionIdValidator]],
    amountRefunded: [0, [Validators.required, Validators.min(0.01)]],
    note: ['', [Validators.maxLength(1000)]],
  });
  protected readonly status = signal<RefundStatus | 'ALL'>('PENDING');
  protected readonly page = signal(1);
  protected readonly filtered = computed(() => (this.data.data() ?? []).filter((r) => this.status() === 'ALL' || r.status === this.status()));
  protected readonly pages = computed(() => pageCount(this.filtered().length, PAGE));
  protected readonly visible = computed(() => pageSlice(this.filtered(), this.page(), PAGE));
  protected countFor(s: RefundStatus | 'ALL') { return (this.data.data() ?? []).filter((r) => s === 'ALL' || r.status === s).length; }

  protected async review(r: RefundResponse, decision: 'APPROVED' | 'REJECTED') {
    const approve = decision === 'APPROVED';
    const res = await this.confirm.ask({
      titleKey: approve ? 'arefunds.approveTitle' : 'arefunds.rejectTitle', messageKey: approve ? 'arefunds.approveText' : 'arefunds.rejectText',
      params: { amount: r.amount }, confirmKey: approve ? 'arefunds.approve' : 'arefunds.reject', tone: approve ? 'primary' : 'danger',
      inputLabelKey: 'arefunds.response', inputMaxLength: 500,
    });
    if (!res.confirmed) return;
    // The backend requires a reason for both decisions.
    if (!res.text.trim()) { this.toast.error('apiErr.reasonRequired'); return; }
    this.busy.set(r.id);
    this.api.reviewRefund(r.id, { decision, adminResponse: res.text.trim() }).subscribe({
      next: () => { this.busy.set(null); this.toast.success(approve ? 'arefunds.approvedToast' : 'arefunds.rejectedToast'); this.data.reload(); },
      error: (e: AppError) => { this.busy.set(null); this.toast.error(e.messageKey); },
    });
  }

  /** Opens the completion form; the amount is the full payment amount (partial refunds are not supported). */
  protected startComplete(r: RefundResponse) {
    this.completingId.set(r.id);
    this.completeSubmitted.set(false);
    this.completeError.set(null);
    this.completeForm.reset({ refundOperatorTransactionId: '', amountRefunded: Number(r.amount), note: '' });
  }

  protected async complete(r: RefundResponse) {
    this.completeSubmitted.set(true);
    if (this.completeForm.invalid || this.busy()) return;
    const res = await this.confirm.ask({
      titleKey: 'arefunds.completeTitle', messageKey: 'arefunds.completeText',
      params: { amount: r.amount, credits: r.creditsToReverse ?? 0 }, confirmKey: 'arefunds.completeCta',
    });
    if (!res.confirmed) return;
    const v = this.completeForm.getRawValue();
    this.busy.set(r.id);
    this.completeError.set(null);
    this.api.completeRefund(r.id, {
      refundOperatorTransactionId: v.refundOperatorTransactionId.trim(), amountRefunded: Number(v.amountRefunded),
      currency: 'XAF', note: v.note.trim() || null,
    }).subscribe({
      next: () => { this.busy.set(null); this.completingId.set(null); this.toast.success('arefunds.completedToast'); this.data.reload(); },
      error: (e: AppError) => { this.busy.set(null); this.completeError.set(e.messageKey); },
    });
  }

  protected async cancel(r: RefundResponse) {
    const res = await this.confirm.ask({
      titleKey: 'arefunds.cancelTitle', messageKey: 'arefunds.cancelText', params: { amount: r.amount },
      confirmKey: 'arefunds.cancel', tone: 'danger', inputLabelKey: 'arefunds.cancelReason', inputMaxLength: 1000,
    });
    if (!res.confirmed) return;
    if (!res.text.trim()) { this.toast.error('apiErr.reasonRequired'); return; }
    this.busy.set(r.id);
    this.api.cancelRefund(r.id, { reason: res.text.trim() }).subscribe({
      next: () => { this.busy.set(null); this.toast.success('arefunds.cancelledToast'); this.data.reload(); },
      error: (e: AppError) => { this.busy.set(null); this.toast.error(e.messageKey); },
    });
  }
}

/* ============================== Page 39 — Credit packages ============================== */
@Component({
  selector: 'app-admin-packages',
  imports: [ReactiveFormsModule, TranslocoDirective, Icon, DayPipe, FcfaPipe, FieldError, DataView, PageHeader],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ng-container *transloco="let t">
      <app-page-header eyebrowKey="shell.space.admin" titleKey="apack.title" subtitleKey="apack.sub">
        <button type="button" class="btn btn-primary" (click)="startCreate()"><app-icon name="plus" [size]="18" /> {{ t('apack.new') }}</button>
      </app-page-header>
      <div class="dash-grid two">
        <section class="card card-pad">
          <app-data-view [status]="data.status()" [errorKey]="data.error()?.messageKey" (retry)="data.reload()" skeleton="row" [count]="4"
                         [empty]="!(data.data() ?? []).length" emptyTitleKey="apack.empty" emptyTextKey="apack.emptyText" emptyImage="/images/categories/delivery.jpg">
            <div class="table-wrap">
              <table class="table">
                <caption class="sr-only">{{ t('apack.title') }}</caption>
                <thead><tr><th scope="col">{{ t('apack.name') }}</th><th scope="col">{{ t('apack.credits') }}</th><th scope="col">{{ t('apack.price') }}</th><th scope="col">{{ t('apack.perCredit') }}</th><th scope="col">{{ t('ausers.status') }}</th><th scope="col"><span class="sr-only">{{ t('myjobs.col.actions') }}</span></th></tr></thead>
                <tbody>
                  @for (p of data.data(); track p.id) {
                    <tr>
                      <td><strong class="cell-strong">{{ p.name }}</strong><br /><small class="muted">{{ p.description || '—' }} · {{ p.createdAt | day }}</small></td>
                      <td>{{ p.creditQuantity }}</td>
                      <td class="nowrap">{{ p.price | fcfa }}</td>
                      <td class="nowrap">{{ (p.price / p.creditQuantity) | fcfa }}</td>
                      <td><span class="badge" [class.badge-success]="p.active" [class.badge-muted]="!p.active">{{ t(p.active ? 'apack.active' : 'apack.inactive') }}</span></td>
                      <td class="nowrap">
                        <button type="button" class="btn btn-ghost btn-sm" (click)="startEdit(p)">{{ t('apack.edit') }}</button>
                        <button type="button" class="btn btn-ghost btn-sm" [disabled]="busy() === p.id" (click)="toggle(p)">{{ t(p.active ? 'apack.deactivate' : 'apack.activate') }}</button>
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          </app-data-view>
        </section>
        <aside>
          @if (editing()) {
            <form class="card card-pad form" [formGroup]="form" (ngSubmit)="save()" novalidate>
              <h2 class="card-title">{{ t(editId() ? 'apack.editTitle' : 'apack.newTitle') }}</h2>
              <div class="field"><label class="label" for="admin-pages-name">{{ t('apack.name') }}</label><input id="admin-pages-name" class="input" formControlName="name" maxlength="100" /><app-field-error [control]="form.controls.name" [submitted]="submitted()" /></div>
              <!-- The backend stores the description in a NOT NULL column, so it is required here. -->
              <div class="field"><label class="label" for="pack-desc">{{ t('apack.description') }}</label><textarea id="pack-desc" class="textarea" rows="2" maxlength="500" formControlName="description"></textarea><app-field-error [control]="form.controls.description" [submitted]="submitted()" /></div>
              <div class="grid-2">
                <div class="field"><label class="label" for="admin-pages-creditquantity">{{ t('apack.credits') }}</label><input id="admin-pages-creditquantity" class="input" type="number" min="1" formControlName="creditQuantity" /><app-field-error [control]="form.controls.creditQuantity" [submitted]="submitted()" /></div>
                <div class="field"><label class="label" for="admin-pages-price">{{ t('apack.price') }} (FCFA)</label><input id="admin-pages-price" class="input" type="number" min="1" step="100" formControlName="price" /><app-field-error [control]="form.controls.price" [submitted]="submitted()" /></div>
              </div>
              <label class="checkbox"><input type="checkbox" formControlName="active" /> {{ t('apack.activeLabel') }}</label>
              <div class="row wrap">
                <button type="submit" class="btn btn-primary" [disabled]="saving()">{{ t('apack.save') }}</button>
                <button type="button" class="btn btn-ghost" (click)="editing.set(false)">{{ t('actions.cancel') }}</button>
              </div>
            </form>
          } @else {
            <section class="card card-pad"><h2 class="card-title">{{ t('apack.helpTitle') }}</h2><p class="muted small">{{ t('apack.helpText') }}</p></section>
          }
        </aside>
      </div>
    </ng-container>
  `,
  styleUrl: './admin.css',
})
export class AdminPackages extends AdminAction {
  private readonly fb = inject(FormBuilder);
  protected readonly data = loadState(() => this.api.packages());
  protected readonly editing = signal(false);
  protected readonly editId = signal<number | null>(null);
  protected readonly submitted = signal(false);
  protected readonly saving = signal(false);
  protected readonly form = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.maxLength(100)]],
    description: ['', [requiredText, Validators.maxLength(500)]],
    creditQuantity: [null as number | null, [Validators.required, Validators.min(1)]],
    price: [null as number | null, [Validators.required, Validators.min(1)]],
    active: [true],
  });
  protected startCreate() { this.editId.set(null); this.form.reset({ name: '', description: '', creditQuantity: null, price: null, active: true }); this.submitted.set(false); this.editing.set(true); }
  protected startEdit(p: CreditPackageResponse) {
    this.editId.set(p.id);
    this.form.setValue({ name: p.name, description: p.description ?? '', creditQuantity: p.creditQuantity, price: Number(p.price), active: p.active });
    this.submitted.set(false);
    this.editing.set(true);
  }
  protected save() {
    this.submitted.set(true);
    if (this.form.invalid || this.saving()) return;
    const v = this.form.getRawValue();
    const body = { name: v.name.trim(), description: v.description.trim(), creditQuantity: Number(v.creditQuantity), price: Number(v.price), active: v.active };
    this.saving.set(true);
    (this.editId() ? this.api.updatePackage(this.editId()!, body) : this.api.createPackage(body)).subscribe({
      next: () => { this.saving.set(false); this.editing.set(false); this.toast.success('apack.savedToast'); this.data.reload(); },
      error: (e: AppError) => { this.saving.set(false); this.toast.error(e.messageKey); },
    });
  }
  protected async toggle(p: CreditPackageResponse) {
    const r = await this.confirm.ask({ titleKey: p.active ? 'apack.deactivateTitle' : 'apack.activateTitle', messageKey: p.active ? 'apack.deactivateText' : 'apack.activateText', params: { name: p.name }, confirmKey: p.active ? 'apack.deactivate' : 'apack.activate', tone: p.active ? 'danger' : 'primary' });
    if (!r.confirmed) return;
    this.busy.set(p.id);
    this.api.setPackageActive(p.id, !p.active).subscribe({
      next: () => { this.busy.set(null); this.toast.success('apack.savedToast'); this.data.reload(); },
      error: (e: AppError) => { this.busy.set(null); this.toast.error(e.messageKey); },
    });
  }
}
