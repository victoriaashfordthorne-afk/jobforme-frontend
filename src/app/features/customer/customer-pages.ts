import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslocoDirective } from '@jsverse/transloco';
import { forkJoin, map, of } from 'rxjs';
import { ApplicationsApi, JobsApi, MissionsApi, NotificationsApi } from '../../core/api/api';
import { AuthStore } from '../../core/auth/auth.store';
import { loadState } from '../../core/data/load-state';
import { MissionRegistry } from '../../core/data/mission-registry';
import { notPastDate } from '../../core/forms/validators';
import { AppError } from '../../core/http/error.interceptor';
import { ApplicationStatus, JobApplicationResponse, JobRequest, JobResponse, JobStatus } from '../../core/models/api.models';
import { CATEGORIES, NEIGHBOURHOODS, categoryMeta } from '../../core/models/categories';
import { ConfirmService } from '../../core/ui/confirm.service';
import { AgoPipe, DayPipe, FcfaPipe } from '../../core/ui/format.pipes';
import { ToastService } from '../../core/ui/toast.service';
import { Avatar, StatusBadge } from '../../shared/cards/cards';
import { Icon } from '../../shared/icon/icon';
import { DataView, FieldError, PageHeader, Pager, Stat, pageCount, pageSlice } from '../../shared/ui/ui';
import { CustomerData } from './customer-data';

/** Accept / reject flow shared by the overview, the applications list and the applicant page. */
abstract class ApplicationActions {
  protected readonly appsApi = inject(ApplicationsApi);
  protected readonly confirm = inject(ConfirmService);
  protected readonly toast = inject(ToastService);
  protected readonly busy = signal<number | null>(null);

  protected async acceptApp(a: JobApplicationResponse, done: (updated: JobApplicationResponse) => void) {
    const r = await this.confirm.ask({
      titleKey: 'capps.acceptTitle', messageKey: 'capps.acceptText',
      params: { name: a.provider.fullName, title: a.job.title }, confirmKey: 'capps.accept',
    });
    if (!r.confirmed) return;
    this.busy.set(a.id);
    this.appsApi.accept(a.id).subscribe({
      next: (u) => { this.busy.set(null); this.toast.success('capps.acceptedToast', { name: a.provider.fullName }); done(u); },
      error: (e: AppError) => { this.busy.set(null); this.toast.error(e.messageKey); },
    });
  }

  protected async rejectApp(a: JobApplicationResponse, done: (updated: JobApplicationResponse) => void) {
    const r = await this.confirm.ask({
      titleKey: 'capps.rejectTitle', messageKey: 'capps.rejectText', params: { name: a.provider.fullName },
      confirmKey: 'capps.reject', tone: 'danger',
    });
    if (!r.confirmed) return;
    this.busy.set(a.id);
    this.appsApi.reject(a.id).subscribe({
      next: (u) => { this.busy.set(null); this.toast.info('capps.rejectedToast', { name: a.provider.fullName }); done(u); },
      error: (e: AppError) => { this.busy.set(null); this.toast.error(e.messageKey); },
    });
  }
}

/* ======================================================================
   Page 13 — Customer overview
   ====================================================================== */
@Component({
  selector: 'app-customer-overview',
  imports: [RouterLink, TranslocoDirective, Icon, Avatar, StatusBadge, AgoPipe, FcfaPipe, DataView, PageHeader, Stat],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ng-container *transloco="let t">
      <app-page-header eyebrowKey="shell.space.customer" titleKey="cdash.hello" subtitleKey="cdash.sub" [params]="{ name: firstName() }">
        <a routerLink="/dashboard/client/jobs/new" class="btn btn-yellow btn-lg"><app-icon name="plus" [size]="20" /> {{ t('cdash.post') }}</a>
      </app-page-header>

      <app-data-view [status]="data.status()" [errorKey]="data.error()?.messageKey" (retry)="data.reload()" skeleton="stat" [count]="4"
                     [empty]="!data.data()?.jobs?.length" emptyTitleKey="cdash.emptyTitle" emptyTextKey="cdash.emptyText" emptyImage="/images/categories/cleaning.jpg">
        <div empty><a routerLink="/dashboard/client/jobs/new" class="btn btn-primary"><app-icon name="plus" [size]="18" /> {{ t('cdash.post') }}</a></div>

        <div class="stats-row">
          <app-stat icon="briefcase" [value]="activeJobs()" labelKey="cdash.kpi.activeJobs" />
          <app-stat icon="users" [value]="pending().length" labelKey="cdash.kpi.toReview" [accent]="pending().length > 0" />
          <app-stat icon="check-circle" [value]="filledJobs()" labelKey="cdash.kpi.filled" />
          <app-stat icon="send" [value]="data.data()?.applications?.length ?? 0" labelKey="cdash.kpi.received" />
        </div>

        <div class="dash-grid two">
          <section class="card card-pad" aria-labelledby="pending-title">
            <div class="card-head">
              <h2 id="pending-title" class="card-title">{{ t('cdash.pendingTitle') }}</h2>
              <a routerLink="/dashboard/client/applications" class="see">{{ t('dash.seeAll') }} <app-icon name="arrow-right" [size]="15" /></a>
            </div>
            @if (pending().length) {
              <ul class="plain">
                @for (a of pending().slice(0, 5); track a.id) {
                  <li class="app-row">
                    <app-avatar [name]="a.provider.fullName" [photo]="a.provider.profilePhoto" [size]="44" />
                    <div class="grow">
                      <a [routerLink]="['/dashboard/client/jobs', a.job.id, 'applications', a.id]" class="cell-strong">{{ a.provider.fullName }}</a>
                      <p class="small muted">{{ t('capps.for') }} {{ a.job.title }} · {{ a.appliedAt | ago }}</p>
                      @if (a.message) { <p class="quote">“{{ a.message }}”</p> }
                    </div>
                    <div class="row-actions">
                      <button type="button" class="btn btn-success btn-sm" [disabled]="busy() === a.id" (click)="accept(a)"><app-icon name="check" [size]="16" /> {{ t('capps.accept') }}</button>
                      <button type="button" class="btn btn-ghost btn-sm" [disabled]="busy() === a.id" (click)="reject(a)">{{ t('capps.reject') }}</button>
                    </div>
                  </li>
                }
              </ul>
            } @else {
              <p class="muted">{{ t('cdash.noPending') }}</p>
            }
          </section>

          <div class="stack">
            <section class="card card-pad" aria-labelledby="jobs-title">
              <div class="card-head">
                <h2 id="jobs-title" class="card-title">{{ t('cdash.latestJobs') }}</h2>
                <a routerLink="/dashboard/client/jobs" class="see">{{ t('dash.seeAll') }} <app-icon name="arrow-right" [size]="15" /></a>
              </div>
              <ul class="plain">
                @for (j of data.data()?.jobs?.slice(0, 5); track j.id) {
                  <li class="line">
                    <span class="j-ic"><app-icon [name]="icon(j.category)" [size]="18" /></span>
                    <a [routerLink]="['/jobs', j.id]" class="grow"><strong class="cell-strong">{{ j.title }}</strong><small class="muted d">{{ j.budget | fcfa }} · {{ j.createdAt | ago }}</small></a>
                    <app-status [value]="j.status" group="jobStatus" />
                  </li>
                }
              </ul>
            </section>

            <section class="card card-pad" aria-labelledby="notif-title">
              <div class="card-head">
                <h2 id="notif-title" class="card-title">{{ t('notif.title') }}</h2>
                <a routerLink="/account/notifications" class="see">{{ t('dash.seeAll') }} <app-icon name="arrow-right" [size]="15" /></a>
              </div>
              @if (notifications.data()?.length) {
                <ul class="plain">
                  @for (n of notifications.data()!.slice(0, 4); track n.id) {
                    <li class="line"><span class="n-dot" [class.on]="!n.read"></span><div class="grow"><p class="small">{{ n.message }}</p><small class="muted">{{ n.createdAt | ago }}</small></div></li>
                  }
                </ul>
              } @else {
                <p class="muted small">{{ t('notif.emptyShort') }}</p>
              }
            </section>
          </div>
        </div>
      </app-data-view>
    </ng-container>
  `,
  styleUrl: './customer.css',
})
export class CustomerOverview extends ApplicationActions {
  private readonly cdata = inject(CustomerData);
  private readonly auth = inject(AuthStore);
  private readonly notifApi = inject(NotificationsApi);
  protected readonly data = loadState(() => this.cdata.snapshot());
  protected readonly notifications = loadState(() => this.notifApi.list());
  protected readonly firstName = computed(() => (this.auth.user()?.fullName ?? '').split(' ')[0]);
  protected readonly pending = computed(() => (this.data.data()?.applications ?? []).filter((a) => a.status === 'PENDING'));
  protected readonly activeJobs = computed(() => (this.data.data()?.jobs ?? []).filter((j) => j.status === 'ACTIVE').length);
  protected readonly filledJobs = computed(() => (this.data.data()?.jobs ?? []).filter((j) => j.status === 'FILLED').length);
  protected icon(c: string) { return categoryMeta(c as never).icon; }
  private replace(u: JobApplicationResponse) {
    const d = this.data.data();
    if (d) this.data.data.set({ ...d, applications: d.applications.map((a) => (a.id === u.id ? u : a)) });
    this.data.reload();
  }
  protected accept(a: JobApplicationResponse) { void this.acceptApp(a, (u) => this.replace(u)); }
  protected reject(a: JobApplicationResponse) { void this.rejectApp(a, (u) => this.replace(u)); }
}

/* ======================================================================
   Page 14 — Publish a job (also used to edit an active job)
   ====================================================================== */
@Component({
  selector: 'app-job-form',
  imports: [RouterLink, ReactiveFormsModule, TranslocoDirective, Icon, FieldError, PageHeader, DataView],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ng-container *transloco="let t">
      <app-page-header eyebrowKey="shell.space.customer" [titleKey]="id() ? 'jform.editTitle' : 'jform.title'" [subtitleKey]="id() ? 'jform.editSub' : 'jform.sub'" />

      <app-data-view [status]="existing.status()" [errorKey]="existing.error()?.messageKey" (retry)="existing.reload()" skeleton="block">
        <div class="form-layout">
          <form class="card card-pad form-card" [formGroup]="form" (ngSubmit)="save()" novalidate>
            <fieldset>
              <legend>{{ t('jform.catLegend') }}</legend>
              <div class="cat-grid" role="radiogroup" [attr.aria-label]="t('jobs.category')">
                @for (c of categories; track c.code) {
                  <label class="cat-opt" [class.on]="form.controls.category.value === c.code">
                    <input type="radio" formControlName="category" [value]="c.code" class="sr-only" />
                    <img [src]="c.image" alt="" width="160" height="120" loading="lazy" />
                    <span><app-icon [name]="c.icon" [size]="16" /> {{ t('category.' + c.code) }}</span>
                  </label>
                }
              </div>
              <app-field-error [control]="form.controls.category" [submitted]="submitted()" />
            </fieldset>

            <div class="field">
              <label class="label" for="jf-title">{{ t('jform.titleLabel') }}</label>
              <input id="jf-title" class="input" formControlName="title" maxlength="50" [placeholder]="t('jform.titlePh')" aria-describedby="e-title c-title" />
              <span class="hint" id="c-title">{{ form.controls.title.value.length }} / 50</span>
              <app-field-error id="e-title" [control]="form.controls.title" [submitted]="submitted()" />
            </div>
            <div class="field">
              <label class="label" for="customer-pages-description">{{ t('jform.descLabel') }}</label>
              <textarea id="customer-pages-description" class="textarea" rows="6" formControlName="description" [placeholder]="t('jform.descPh')" aria-describedby="e-desc"></textarea>
              <app-field-error id="e-desc" [control]="form.controls.description" [submitted]="submitted()" />
            </div>
            <div class="grid-2">
              <div class="field">
                <label class="label" for="customer-pages-neighborhood">{{ t('detail.neighbourhood') }}</label>
                <input id="customer-pages-neighborhood" class="input" formControlName="neighborhood" list="areas" maxlength="100" aria-describedby="e-area" />
                <datalist id="areas">@for (n of neighbourhoods; track n) { <option [value]="n"></option> }</datalist>
                <app-field-error id="e-area" [control]="form.controls.neighborhood" [submitted]="submitted()" />
              </div>
              <div class="field">
                <label class="label" for="customer-pages-desireddate">{{ t('detail.desiredDate') }} <span class="muted">({{ t('form.optional') }})</span></label>
                <input id="customer-pages-desireddate" class="input" type="date" formControlName="desiredDate" [min]="today" aria-describedby="e-date" />
                <app-field-error id="e-date" [control]="form.controls.desiredDate" [submitted]="submitted()" />
              </div>
            </div>
            <div class="field">
              <label class="label" for="jf-budget">{{ t('jform.budgetLabel') }}</label>
              <span class="suffix"><input id="jf-budget" class="input" type="number" min="1" step="500" inputmode="numeric" formControlName="budget" aria-describedby="e-budget h-budget" /><b aria-hidden="true">FCFA</b></span>
              <span class="hint" id="h-budget">{{ t('jform.budgetHint') }}</span>
              <app-field-error id="e-budget" [control]="form.controls.budget" [submitted]="submitted()" />
            </div>

            @if (error()) { <p class="form-error" role="alert"><app-icon name="alert" [size]="16" /> {{ t(error()!) }}</p> }
            <div class="row wrap end">
              <a [routerLink]="id() ? '/dashboard/client/jobs' : '/dashboard/client'" class="btn btn-ghost">{{ t('actions.cancel') }}</a>
              <button type="submit" class="btn btn-primary btn-lg" [disabled]="saving()" [attr.aria-busy]="saving()">
                @if (saving()) { <span class="spinner" aria-hidden="true"></span> } {{ t(id() ? 'jform.saveCta' : 'jform.publishCta') }}
              </button>
            </div>
          </form>

          <aside class="stack">
            <div class="card card-pad tips">
              <h2 class="card-title"><app-icon name="info" [size]="18" /> {{ t('jform.tipsTitle') }}</h2>
              <ul>
                <li>{{ t('jform.tip1') }}</li>
                <li>{{ t('jform.tip2') }}</li>
                <li>{{ t('jform.tip3') }}</li>
              </ul>
            </div>
            <div class="card card-pad free">
              <app-icon name="check-circle" [size]="22" />
              <p>{{ t('jform.free') }}</p>
            </div>
          </aside>
        </div>
      </app-data-view>
    </ng-container>
  `,
  styleUrl: './customer.css',
})
export class JobForm {
  private readonly fb = inject(FormBuilder);
  private readonly api = inject(JobsApi);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  /** Present on the edit route (/dashboard/client/jobs/:id/edit). */
  readonly id = input<string | undefined>(undefined);

  protected readonly categories = CATEGORIES;
  protected readonly neighbourhoods = NEIGHBOURHOODS;
  protected readonly today = new Date().toISOString().slice(0, 10);
  protected readonly submitted = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly form = this.fb.nonNullable.group({
    category: ['' as string, Validators.required],
    title: ['', [Validators.required, Validators.maxLength(50)]],
    description: ['', [Validators.required, Validators.minLength(20), Validators.maxLength(2000)]],
    neighborhood: ['', [Validators.required, Validators.maxLength(100)]],
    desiredDate: ['', notPastDate],
    budget: [null as number | null, [Validators.required, Validators.min(1)]],
  });

  protected readonly existing = loadState<JobResponse | null>(() => (this.id() ? this.api.get(Number(this.id())) : of(null)), { immediate: false });

  constructor() {
    effect(() => {
      this.id();
      this.existing.reload();
    });
    effect(() => {
      const j = this.existing.data();
      if (j) {
        this.form.setValue({
          category: j.category, title: j.title, description: j.description, neighborhood: j.neighborhood,
          desiredDate: typeof j.desiredDate === 'string' ? j.desiredDate.slice(0, 10) : '', budget: j.budget,
        });
      }
    });
  }

  protected save() {
    this.submitted.set(true);
    this.error.set(null);
    if (this.form.invalid || this.saving()) {
      this.form.markAllAsTouched();
      document.querySelector<HTMLElement>('.ng-invalid:not(form)')?.focus();
      return;
    }
    const v = this.form.getRawValue();
    const body: JobRequest = {
      title: v.title.trim(), description: v.description.trim(), category: v.category as JobRequest['category'],
      neighborhood: v.neighborhood.trim(), desiredDate: v.desiredDate || null, budget: Number(v.budget),
    };
    this.saving.set(true);
    const req$ = this.id() ? this.api.update(Number(this.id()), body) : this.api.create(body);
    req$.subscribe({
      next: (job) => {
        this.toast.success(this.id() ? 'jform.updatedToast' : 'jform.publishedToast', { title: job.title });
        void this.router.navigate(['/dashboard/client/jobs']);
      },
      error: (e: AppError) => { this.saving.set(false); this.error.set(e.messageKey); },
    });
  }
}

/* ======================================================================
   Page 15 — My published jobs
   ====================================================================== */
@Component({
  selector: 'app-my-jobs',
  imports: [RouterLink, TranslocoDirective, Icon, StatusBadge, AgoPipe, FcfaPipe, DayPipe, DataView, PageHeader, Pager],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ng-container *transloco="let t">
      <app-page-header eyebrowKey="shell.space.customer" titleKey="myjobs.title" subtitleKey="myjobs.sub">
        <a routerLink="/dashboard/client/jobs/new" class="btn btn-yellow"><app-icon name="plus" [size]="18" /> {{ t('cdash.post') }}</a>
      </app-page-header>

      <div class="toolbar-row" role="group" [attr.aria-label]="t('myjobs.filter')">
        @for (s of statuses; track s) {
          <button type="button" class="chip" [attr.aria-pressed]="status() === s" (click)="status.set(s); page.set(1)">
            {{ s === 'ALL' ? t('myjobs.all') : t('jobStatus.' + s) }} <span class="muted">({{ countFor(s) }})</span>
          </button>
        }
      </div>

      <section class="card card-pad">
        <app-data-view [status]="data.status()" [errorKey]="data.error()?.messageKey" (retry)="data.reload()" skeleton="row" [count]="5"
                       [empty]="!filtered().length" emptyTitleKey="myjobs.emptyTitle" emptyTextKey="myjobs.emptyText" emptyImage="/images/categories/painting.jpg">
          <div empty><a routerLink="/dashboard/client/jobs/new" class="btn btn-primary">{{ t('cdash.post') }}</a></div>
          <div class="table-wrap">
            <table class="table">
              <caption class="sr-only">{{ t('myjobs.title') }}</caption>
              <thead><tr>
                <th scope="col">{{ t('myjobs.col.job') }}</th><th scope="col">{{ t('myjobs.col.status') }}</th>
                <th scope="col">{{ t('myjobs.col.applications') }}</th><th scope="col">{{ t('jobs.budget') }}</th>
                <th scope="col">{{ t('detail.expires') }}</th><th scope="col"><span class="sr-only">{{ t('myjobs.col.actions') }}</span></th>
              </tr></thead>
              <tbody>
                @for (j of visible(); track j.id) {
                  <tr>
                    <td><a [routerLink]="['/jobs', j.id]" class="cell-strong">{{ j.title }}</a><br /><small class="muted">{{ t('category.' + j.category) }} · {{ j.neighborhood }} · {{ j.createdAt | ago }}</small></td>
                    <td><app-status [value]="j.status" group="jobStatus" /></td>
                    <td>
                      <a [routerLink]="['/dashboard/client/applications']" [queryParams]="{ job: j.id }" class="cell-strong">{{ appCount(j.id) }}</a>
                      @if (pendingCount(j.id)) { <span class="badge badge-warning">{{ t('myjobs.pending', { count: pendingCount(j.id) }) }}</span> }
                    </td>
                    <td class="nowrap">{{ j.budget | fcfa }}</td>
                    <td class="nowrap">{{ j.expiresAt | day }}</td>
                    <td class="nowrap actions">
                      <a [routerLink]="['/dashboard/client/applications']" [queryParams]="{ job: j.id }" class="btn btn-ghost btn-sm">{{ t('myjobs.viewApps') }}</a>
                      @if (j.status === 'ACTIVE') {
                        <a [routerLink]="['/dashboard/client/jobs', j.id, 'edit']" class="btn btn-ghost btn-sm" [attr.aria-label]="t('myjobs.editAria', { title: j.title })"><app-icon name="settings" [size]="16" /></a>
                        <button type="button" class="btn btn-ghost btn-sm danger" [disabled]="busy() === j.id" (click)="remove(j)" [attr.aria-label]="t('myjobs.deleteAria', { title: j.title })"><app-icon name="trash" [size]="16" /></button>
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
  styleUrl: './customer.css',
})
export class MyJobs {
  private readonly cdata = inject(CustomerData);
  private readonly api = inject(JobsApi);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);
  protected readonly data = loadState(() => this.cdata.snapshot());
  protected readonly statuses: (JobStatus | 'ALL')[] = ['ALL', 'ACTIVE', 'FILLED', 'SUSPENDED', 'EXPIRED'];
  protected readonly status = signal<JobStatus | 'ALL'>('ALL');
  protected readonly page = signal(1);
  protected readonly busy = signal<number | null>(null);
  protected readonly filtered = computed(() => (this.data.data()?.jobs ?? []).filter((j) => this.status() === 'ALL' || j.status === this.status()));
  protected readonly pages = computed(() => pageCount(this.filtered().length, 10));
  protected readonly visible = computed(() => pageSlice(this.filtered(), this.page(), 10));
  protected countFor(s: JobStatus | 'ALL') { return (this.data.data()?.jobs ?? []).filter((j) => s === 'ALL' || j.status === s).length; }
  protected appCount(jobId: number) { return (this.data.data()?.applications ?? []).filter((a) => a.job.id === jobId).length; }
  protected pendingCount(jobId: number) { return (this.data.data()?.applications ?? []).filter((a) => a.job.id === jobId && a.status === 'PENDING').length; }

  protected async remove(j: JobResponse) {
    const r = await this.confirm.ask({ titleKey: 'myjobs.deleteTitle', messageKey: 'myjobs.deleteText', params: { title: j.title }, confirmKey: 'myjobs.delete', tone: 'danger' });
    if (!r.confirmed) return;
    this.busy.set(j.id);
    this.api.remove(j.id).subscribe({
      next: () => { this.busy.set(null); this.toast.success('myjobs.deletedToast'); this.data.reload(); },
      error: (e: AppError) => { this.busy.set(null); this.toast.error(e.messageKey); },
    });
  }
}

/* ======================================================================
   Page 16 — Applications received
   ====================================================================== */
@Component({
  selector: 'app-received-applications',
  imports: [RouterLink, TranslocoDirective, Icon, Avatar, StatusBadge, AgoPipe, DataView, PageHeader, Pager],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ng-container *transloco="let t">
      <app-page-header eyebrowKey="shell.space.customer" titleKey="capps.title" subtitleKey="capps.sub" />

      <div class="toolbar-row">
        <label class="field grow">
          <span class="label">{{ t('capps.jobFilter') }}</span>
          <select class="select" (change)="setJob($any($event.target).value)">
            <option value="">{{ t('capps.allJobs') }}</option>
            @for (j of data.data()?.jobs ?? []; track j.id) { <option [value]="j.id" [selected]="jobId() === j.id">{{ j.title }}</option> }
          </select>
        </label>
        <div class="row wrap" role="group" [attr.aria-label]="t('capps.statusFilter')">
          @for (s of statuses; track s) {
            <button type="button" class="chip" [attr.aria-pressed]="status() === s" (click)="status.set(s); page.set(1)">{{ s === 'ALL' ? t('myjobs.all') : t('applicationStatus.' + s) }}</button>
          }
        </div>
      </div>

      <section class="card card-pad">
        <app-data-view [status]="data.status()" [errorKey]="data.error()?.messageKey" (retry)="data.reload()" skeleton="row" [count]="5"
                       [empty]="!filtered().length" emptyTitleKey="capps.emptyTitle" emptyTextKey="capps.emptyText" emptyImage="/images/states/empty-inbox.jpg">
          <ul class="plain">
            @for (a of visible(); track a.id) {
              <li class="app-row">
                <app-avatar [name]="a.provider.fullName" [photo]="a.provider.profilePhoto" [size]="48" />
                <div class="grow">
                  <div class="row wrap">
                    <a [routerLink]="['/dashboard/client/jobs', a.job.id, 'applications', a.id]" class="cell-strong">{{ a.provider.fullName }}</a>
                    <app-status [value]="a.status" group="applicationStatus" />
                  </div>
                  <p class="small muted">{{ t('capps.for') }} <a [routerLink]="['/jobs', a.job.id]">{{ a.job.title }}</a> · {{ a.provider.neighborhood }} · {{ a.appliedAt | ago }}</p>
                  <ul class="skills">@for (s of a.provider.skills; track s) { <li>{{ t('category.' + s) }}</li> }</ul>
                  @if (a.message) { <p class="quote">“{{ a.message }}”</p> }
                </div>
                <div class="row-actions">
                  <a [routerLink]="['/dashboard/client/jobs', a.job.id, 'applications', a.id]" class="btn btn-outline btn-sm">{{ t('capps.viewProfile') }}</a>
                  @if (a.status === 'PENDING') {
                    <button type="button" class="btn btn-success btn-sm" [disabled]="busy() === a.id" (click)="accept(a)"><app-icon name="check" [size]="16" /> {{ t('capps.accept') }}</button>
                    <button type="button" class="btn btn-ghost btn-sm" [disabled]="busy() === a.id" (click)="reject(a)">{{ t('capps.reject') }}</button>
                  }
                </div>
              </li>
            }
          </ul>
          <app-pager [page]="page()" [pages]="pages()" (go)="page.set($event)" />
        </app-data-view>
      </section>
    </ng-container>
  `,
  styleUrl: './customer.css',
})
export class ReceivedApplications extends ApplicationActions {
  private readonly cdata = inject(CustomerData);
  private readonly router = inject(Router);
  protected readonly data = loadState(() => this.cdata.snapshot());
  protected readonly statuses: (ApplicationStatus | 'ALL')[] = ['ALL', 'PENDING', 'ACCEPTED', 'REJECTED', 'WITHDRAWN', 'CLOSED'];
  protected readonly status = signal<ApplicationStatus | 'ALL'>('PENDING');
  protected readonly jobId = signal<number | null>(null);
  protected readonly page = signal(1);
  protected readonly filtered = computed(() => (this.data.data()?.applications ?? []).filter((a) =>
    (this.status() === 'ALL' || a.status === this.status()) && (!this.jobId() || a.job.id === this.jobId())));
  protected readonly pages = computed(() => pageCount(this.filtered().length, 10));
  protected readonly visible = computed(() => pageSlice(this.filtered(), this.page(), 10));

  constructor() {
    super();
    inject(ActivatedRoute).queryParamMap.pipe(takeUntilDestroyed()).subscribe((p) => {
      const j = p.get('job');
      this.jobId.set(j ? Number(j) : null);
      if (j) this.status.set('ALL');
    });
  }
  protected setJob(v: string) {
    void this.router.navigate([], { queryParams: { job: v || null }, queryParamsHandling: 'merge' });
    this.page.set(1);
  }
  private replace(u: JobApplicationResponse) {
    const d = this.data.data();
    if (d) this.data.data.set({ ...d, applications: d.applications.map((a) => (a.id === u.id ? u : a)) });
    this.data.reload();
  }
  protected accept(a: JobApplicationResponse) { void this.acceptApp(a, (u) => this.replace(u)); }
  protected reject(a: JobApplicationResponse) { void this.rejectApp(a, (u) => this.replace(u)); }
}

/* ======================================================================
   Page 17 — Applicant details
   ====================================================================== */
@Component({
  selector: 'app-applicant-details',
  imports: [RouterLink, TranslocoDirective, Icon, Avatar, StatusBadge, DayPipe, FcfaPipe, DataView],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ng-container *transloco="let t">
      <nav class="crumbs" [attr.aria-label]="t('a11y.breadcrumb')"><a routerLink="/dashboard/client/applications">{{ t('capps.title') }}</a> / <span>{{ t('applicant.title') }}</span></nav>
      <app-data-view [status]="data.status()" [errorKey]="data.error()?.messageKey" (retry)="data.reload()" skeleton="block"
                     [empty]="!app()" emptyTitleKey="applicant.notFound" emptyTextKey="applicant.notFoundText" emptyImage="/images/states/not-found.jpg">
        <div empty><a routerLink="/dashboard/client/applications" class="btn btn-primary">{{ t('capps.title') }}</a></div>
        @if (app(); as a) {
          <div class="dash-grid two">
            <div class="stack">
              <section class="card card-pad profile-head">
                <app-avatar [name]="a.provider.fullName" [photo]="a.provider.profilePhoto" [size]="84" />
                <div class="grow">
                  <h1>{{ a.provider.fullName }}</h1>
                  <p class="muted"><app-icon name="map-pin" [size]="15" /> {{ a.provider.neighborhood }}</p>
                  <ul class="skills">@for (s of a.provider.skills; track s) { <li>{{ t('category.' + s) }}</li> }</ul>
                </div>
                <app-status [value]="a.status" group="applicationStatus" />
              </section>

              <section class="card card-pad">
                <h2 class="card-title">{{ t('applicant.message') }}</h2>
                @if (a.message) { <p class="quote big">“{{ a.message }}”</p> } @else { <p class="muted">{{ t('applicant.noMessage') }}</p> }
                <p class="small muted">{{ t('applicant.appliedOn', { date: (a.appliedAt | day: true) }) }}</p>
              </section>

              <section class="card card-pad">
                <h2 class="card-title">{{ t('applicant.forJob') }}</h2>
                <dl class="dl">
                  <div><dt>{{ t('myjobs.col.job') }}</dt><dd><a [routerLink]="['/jobs', a.job.id]">{{ a.job.title }}</a></dd></div>
                  <div><dt>{{ t('jobs.category') }}</dt><dd>{{ t('category.' + a.job.category) }}</dd></div>
                  <div><dt>{{ t('jobs.budget') }}</dt><dd>{{ a.job.budget | fcfa }}</dd></div>
                  <div><dt>{{ t('myjobs.col.status') }}</dt><dd>{{ t('jobStatus.' + a.job.status) }}</dd></div>
                </dl>
              </section>
            </div>

            <aside class="stack">
              <section class="card card-pad decide">
                @if (a.status === 'PENDING') {
                  <h2 class="card-title">{{ t('applicant.decideTitle') }}</h2>
                  <p class="muted small">{{ t('applicant.decideText') }}</p>
                  <button type="button" class="btn btn-success btn-block" [disabled]="busy() === a.id" (click)="accept(a)"><app-icon name="check" [size]="18" /> {{ t('capps.accept') }}</button>
                  <button type="button" class="btn btn-outline btn-block" [disabled]="busy() === a.id" (click)="reject(a)">{{ t('capps.reject') }}</button>
                } @else if (a.status === 'ACCEPTED') {
                  <h2 class="card-title">{{ t('applicant.acceptedTitle') }}</h2>
                  <p class="muted small">{{ t('applicant.acceptedText') }}</p>
                  @if (mission(); as m) {
                    <a [routerLink]="['/dashboard/client/missions', m.missionId]" class="btn btn-primary btn-block"><app-icon name="handshake" [size]="18" /> {{ t('applicant.openMission') }}</a>
                  } @else {
                    <button type="button" class="btn btn-primary btn-block" [disabled]="creating()" (click)="createMission(a)">
                      @if (creating()) { <span class="spinner" aria-hidden="true"></span> } <app-icon name="handshake" [size]="18" /> {{ t('applicant.startMission') }}
                    </button>
                  }
                } @else {
                  <h2 class="card-title">{{ t('applicant.closedTitle') }}</h2>
                  <p class="muted small">{{ t('applicant.closedText', { status: t('applicationStatus.' + a.status) }) }}</p>
                }
              </section>
              <section class="card card-pad">
                <p class="lock"><app-icon name="shield-check" [size]="18" /> {{ t('applicant.privacy') }}</p>
                <a [routerLink]="['/freelancers', a.provider.id]" class="btn btn-ghost btn-block">{{ t('applicant.publicProfile') }}</a>
              </section>
            </aside>
          </div>
        }
      </app-data-view>
    </ng-container>
  `,
  styleUrl: './customer.css',
})
export class ApplicantDetails extends ApplicationActions {
  private readonly missionsApi = inject(MissionsApi);
  private readonly registry = inject(MissionRegistry);
  private readonly router = inject(Router);
  readonly jobId = input.required<string>();
  readonly applicationId = input.required<string>();
  protected readonly data = loadState(() => this.appsApi.forJob(Number(this.jobId())), { immediate: false });
  protected readonly app = computed(() => (this.data.data() ?? []).find((a) => a.id === Number(this.applicationId())) ?? null);
  protected readonly mission = computed(() => (this.app() ? this.registry.byApplication(this.app()!.id) : undefined));
  protected readonly creating = signal(false);

  constructor() {
    super();
    effect(() => { this.jobId(); this.applicationId(); this.data.reload(); });
  }
  private replace(u: JobApplicationResponse) {
    this.data.data.set((this.data.data() ?? []).map((a) => (a.id === u.id ? u : a)));
    this.data.reload();
  }
  protected accept(a: JobApplicationResponse) { void this.acceptApp(a, (u) => this.replace(u)); }
  protected reject(a: JobApplicationResponse) { void this.rejectApp(a, (u) => this.replace(u)); }

  protected createMission(a: JobApplicationResponse) {
    this.creating.set(true);
    this.missionsApi.create(a.id).subscribe({
      next: (m) => {
        this.registry.remember({ missionId: m.id, applicationId: a.id, jobId: a.job.id, jobTitle: a.job.title, counterpart: a.provider.fullName });
        this.toast.success('applicant.missionCreated');
        void this.router.navigate(['/dashboard/client/missions', m.id]);
      },
      error: (e: AppError) => { this.creating.set(false); this.toast.error(e.messageKey); },
    });
  }
}

/* ======================================================================
   Page 18 — My missions (customer)
   ====================================================================== */
@Component({
  selector: 'app-customer-missions',
  imports: [RouterLink, TranslocoDirective, Avatar, AgoPipe, DataView, PageHeader],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ng-container *transloco="let t">
      <app-page-header eyebrowKey="shell.space.customer" titleKey="cmissions.title" subtitleKey="cmissions.sub" />
      <section class="card card-pad open-by-id">
        <form class="row wrap" (submit)="$event.preventDefault(); openById()">
          <label class="field grow"><span class="label">{{ t('missions.openLabel') }}</span>
            <input class="input" type="number" min="1" inputmode="numeric" [value]="lookup()" (input)="lookup.set($any($event.target).value)" />
          </label>
          <button type="submit" class="btn btn-outline" [disabled]="!lookup()">{{ t('missions.open') }}</button>
        </form>
      </section>
      <section class="card card-pad">
        <app-data-view [status]="data.status()" [errorKey]="data.error()?.messageKey" (retry)="data.reload()" skeleton="row" [count]="4"
                       [empty]="!accepted().length" emptyTitleKey="cmissions.emptyTitle" emptyTextKey="cmissions.emptyText" emptyImage="/images/categories/plumbing.jpg">
          <div empty><a routerLink="/dashboard/client/applications" class="btn btn-primary">{{ t('capps.title') }}</a></div>
          <ul class="plain">
            @for (a of accepted(); track a.id) {
              <li class="app-row">
                <app-avatar [name]="a.provider.fullName" [photo]="a.provider.profilePhoto" [size]="44" />
                <div class="grow">
                  <strong class="cell-strong">{{ a.job.title }}</strong>
                  <p class="small muted">{{ t('missions.with', { name: a.provider.fullName }) }} · {{ t('missions.acceptedAgo', { when: (a.updatedAt ?? a.appliedAt) | ago }) }}</p>
                </div>
                <div class="row-actions">
                  @if (registry.byApplication(a.id); as m) {
                    <a [routerLink]="['/dashboard/client/missions', m.missionId]" class="btn btn-primary btn-sm">{{ t('missions.openMission', { id: m.missionId }) }}</a>
                  } @else {
                    <button type="button" class="btn btn-yellow btn-sm" [disabled]="busy() === a.id" (click)="create(a)">{{ t('applicant.startMission') }}</button>
                  }
                </div>
              </li>
            }
          </ul>
        </app-data-view>
      </section>
    </ng-container>
  `,
  styleUrl: './customer.css',
})
export class CustomerMissions {
  private readonly cdata = inject(CustomerData);
  private readonly missionsApi = inject(MissionsApi);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  protected readonly registry = inject(MissionRegistry);
  protected readonly data = loadState(() => this.cdata.snapshot());
  protected readonly accepted = computed(() => (this.data.data()?.applications ?? []).filter((a) => a.status === 'ACCEPTED'));
  protected readonly lookup = signal('');
  protected readonly busy = signal<number | null>(null);

  protected create(a: JobApplicationResponse) {
    this.busy.set(a.id);
    this.missionsApi.create(a.id).subscribe({
      next: (m) => {
        this.registry.remember({ missionId: m.id, applicationId: a.id, jobId: a.job.id, jobTitle: a.job.title, counterpart: a.provider.fullName });
        this.toast.success('applicant.missionCreated');
        void this.router.navigate(['/dashboard/client/missions', m.id]);
      },
      error: (e: AppError) => { this.busy.set(null); this.toast.error(e.messageKey === 'apiErr.missionExists' ? 'missions.existsElsewhere' : e.messageKey); },
    });
  }
  protected openById() {
    const id = Number(this.lookup());
    if (id > 0) void this.router.navigate(['/dashboard/client/missions', id]);
  }
}

/* ======================================================================
   Page 20 — Payments and refunds (customer)
   ====================================================================== */
@Component({
  selector: 'app-customer-payments',
  imports: [RouterLink, TranslocoDirective, Icon, PageHeader],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ng-container *transloco="let t">
      <app-page-header eyebrowKey="shell.space.customer" titleKey="cpay.title" subtitleKey="cpay.sub" />
      <div class="dash-grid two">
        <section class="card card-pad">
          <div class="free-hero">
            <span class="big-ic"><app-icon name="wallet" [size]="30" /></span>
            <div>
              <h2>{{ t('cpay.freeTitle') }}</h2>
              <p class="muted">{{ t('cpay.freeText') }}</p>
            </div>
          </div>
          <ul class="ticks">
            @for (k of free; track k) { <li><app-icon name="check-circle" [size]="18" /> {{ t(k) }}</li> }
          </ul>
        </section>
        <aside class="stack">
          <section class="card card-pad">
            <h2 class="card-title">{{ t('cpay.providerTitle') }}</h2>
            <p class="muted small">{{ t('cpay.providerText') }}</p>
            <a [routerLink]="auth.isProvider() ? '/dashboard/provider/credits' : '/dashboard/provider/profile'" class="btn btn-outline btn-block">
              {{ t(auth.isProvider() ? 'cpay.toCredits' : 'cpay.becomeProvider') }}
            </a>
          </section>
          <section class="card card-pad">
            <h2 class="card-title">{{ t('cpay.safetyTitle') }}</h2>
            <p class="muted small">{{ t('cpay.safetyText') }}</p>
          </section>
        </aside>
      </div>
    </ng-container>
  `,
  styleUrl: './customer.css',
})
export class CustomerPayments {
  protected readonly auth = inject(AuthStore);
  protected readonly free = ['cpay.f1', 'cpay.f2', 'cpay.f3', 'cpay.f4', 'cpay.f5'];
}

/* ======================================================================
   Page 21 — Customer profile
   ====================================================================== */
@Component({
  selector: 'app-customer-profile',
  imports: [RouterLink, TranslocoDirective, Icon, Avatar, DayPipe, DataView, PageHeader, Stat],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ng-container *transloco="let t">
      <app-page-header eyebrowKey="shell.space.customer" titleKey="cprofile.title" subtitleKey="cprofile.sub">
        <a routerLink="/account/settings" class="btn btn-primary"><app-icon name="settings" [size]="18" /> {{ t('cprofile.edit') }}</a>
      </app-page-header>
      <app-data-view [status]="data.status()" [errorKey]="data.error()?.messageKey" (retry)="data.reload()" skeleton="block">
        @if (data.data(); as d) {
          <div class="dash-grid two">
            <div class="stack">
              <section class="card card-pad profile-head">
                <app-avatar [name]="d.user.fullName" [photo]="d.user.profilePhoto" [size]="88" />
                <div class="grow">
                  <h2 class="name">{{ d.user.fullName }}</h2>
                  <p class="muted">{{ t('cprofile.memberSince', { date: (d.user.createdAt | day) }) }}</p>
                  <div class="row wrap">@for (r of d.user.roles; track r) { <span class="badge badge-info">{{ t('role.' + r) }}</span> }</div>
                </div>
              </section>
              <div class="stats-row">
                <app-stat icon="briefcase" [value]="d.jobs.length" labelKey="cprofile.jobsPosted" />
                <app-stat icon="check-circle" [value]="filled()" labelKey="cdash.kpi.filled" />
                <app-stat icon="users" [value]="d.applications" labelKey="cdash.kpi.received" />
              </div>
              <section class="card card-pad">
                <h2 class="card-title">{{ t('cprofile.contact') }}</h2>
                <dl class="dl">
                  <div><dt>{{ t('auth.phone') }}</dt><dd>{{ d.user.phoneNumber }}</dd></div>
                  <div><dt>{{ t('auth.email') }}</dt><dd>{{ d.user.email || '—' }}</dd></div>
                  <div><dt>{{ t('cprofile.status') }}</dt><dd>{{ t('accountStatus.' + d.user.accountStatus) }}</dd></div>
                </dl>
                <p class="lock small"><app-icon name="shield-check" [size]="16" /> {{ t('cprofile.phonePrivate') }}</p>
              </section>
            </div>
            <aside class="stack">
              <section class="card card-pad">
                <h2 class="card-title">{{ t('cprofile.actions') }}</h2>
                <div class="stack-sm">
                  <a routerLink="/dashboard/client/jobs/new" class="btn btn-yellow btn-block"><app-icon name="plus" [size]="18" /> {{ t('cdash.post') }}</a>
                  <a routerLink="/account/settings" class="btn btn-outline btn-block">{{ t('cprofile.edit') }}</a>
                  @if (!auth.isProvider()) { <a routerLink="/dashboard/provider/profile" class="btn btn-ghost btn-block">{{ t('cpay.becomeProvider') }}</a> }
                </div>
              </section>
            </aside>
          </div>
        }
      </app-data-view>
    </ng-container>
  `,
  styleUrl: './customer.css',
})
export class CustomerProfile {
  protected readonly auth = inject(AuthStore);
  private readonly cdata = inject(CustomerData);
  protected readonly data = loadState(() => forkJoin({ user: this.auth.refresh(), snap: this.cdata.snapshot() }).pipe(
    map(({ user, snap }) => ({ user, jobs: snap.jobs, applications: snap.applications.length }))));
  protected readonly filled = computed(() => (this.data.data()?.jobs ?? []).filter((j) => j.status === 'FILLED').length);
}
