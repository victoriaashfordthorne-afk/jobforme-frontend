import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco';
import { Observable, catchError, forkJoin, map, of } from 'rxjs';
import { AccountApi, ApplicationsApi, CreditsApi, JobsApi, MissionsApi, ProvidersApi } from '../../core/api/api';
import { AuthStore } from '../../core/auth/auth.store';
import { SessionData } from '../../core/auth/session-data';
import { loadState } from '../../core/data/load-state';
import { MissionRegistry } from '../../core/data/mission-registry';
import { normalisePhone, operatorTransactionIdValidator, phoneValidator } from '../../core/forms/validators';
import { AppError } from '../../core/http/error.interceptor';
import {
  ApplicationStatus, CreditPackageResponse, JobApplicationResponse, JobResponse, PaymentInstructionsResponse, PaymentMethod,
  PaymentResponse, ProviderProfileResponse, RefundResponse,
} from '../../core/models/api.models';
import { CATEGORIES, NEIGHBOURHOODS, jobImage } from '../../core/models/categories';
import { ConfirmService } from '../../core/ui/confirm.service';
import { AgoPipe, DayPipe, FcfaPipe, toDate } from '../../core/ui/format.pipes';
import { ToastService } from '../../core/ui/toast.service';
import { Avatar, StatusBadge } from '../../shared/cards/cards';
import { Icon } from '../../shared/icon/icon';
import { DataView, FieldError, PageHeader, Pager, Stat, pageCount, pageSlice } from '../../shared/ui/ui';

const time = (v: string | null | undefined) => toDate(v)?.getTime() ?? 0;

/** Provider profile or null when the user hasn't created one yet (GET /api/provider-profiles/me → 4xx). */
function profileOrNull(api: ProvidersApi): Observable<ProviderProfileResponse | null> {
  // The backend answers "Provider profile not found." (currently as a 4xx/5xx) when none exists yet.
  return api.mine().pipe(catchError(() => of(null)));
}

/* ======================================================================
   Page 22 — Provider overview
   ====================================================================== */
@Component({
  selector: 'app-provider-overview',
  imports: [RouterLink, TranslocoDirective, Icon, StatusBadge, AgoPipe, FcfaPipe, DayPipe, DataView, PageHeader, Stat],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ng-container *transloco="let t">
      <app-page-header eyebrowKey="shell.space.provider" titleKey="cdash.hello" subtitleKey="pdash.sub" [params]="{ name: firstName() }">
        @if (auth.isProvider()) { <a routerLink="/dashboard/provider/jobs" class="btn btn-primary btn-lg"><app-icon name="search" [size]="20" /> {{ t('pdash.findJobs') }}</a> }
      </app-page-header>

      <app-data-view [status]="data.status()" [errorKey]="data.error()?.messageKey" (retry)="data.reload()" skeleton="stat" [count]="4">
        @if (data.data(); as d) {
          @if (!d.profile || d.profile.providerStatus !== 'ACTIVE') {
            <section class="card onboard">
              <img src="/images/categories/electricity.jpg" alt="" width="400" height="300" loading="lazy" />
              <div>
                <span class="badge badge-yellow">{{ t(d.profile ? 'providerStatus.' + d.profile.providerStatus : 'pdash.noProfileBadge') }}</span>
                <h2>{{ t(d.profile ? 'pdash.activateTitle' : 'pdash.onboardTitle') }}</h2>
                <p class="muted">{{ t(d.profile ? 'pdash.activateText' : 'pdash.onboardText') }}</p>
                <a routerLink="/dashboard/provider/profile" class="btn btn-primary">{{ t(d.profile ? 'pdash.activateCta' : 'pdash.onboardCta') }}</a>
              </div>
            </section>
          } @else {
            <div class="stats-row">
              <app-stat icon="coins" [value]="d.balance" labelKey="credits.balance" [accent]="true" />
              <app-stat icon="send" [value]="d.apps.length" labelKey="pdash.kpi.sent" />
              <app-stat icon="clock" [value]="count(d.apps, 'PENDING')" labelKey="pdash.kpi.pending" />
              <app-stat icon="check-circle" [value]="count(d.apps, 'ACCEPTED')" labelKey="pdash.kpi.accepted" />
            </div>

            <div class="dash-grid two">
              <div class="stack">
                <section class="card card-pad">
                  <div class="card-head">
                    <h2 class="card-title">{{ t('pdash.recommended', { area: d.profile.neighborhood }) }}</h2>
                    <a routerLink="/dashboard/provider/jobs" class="see">{{ t('dash.seeAll') }} <app-icon name="arrow-right" [size]="15" /></a>
                  </div>
                  @if (d.recommended.length) {
                    <ul class="rec">
                      @for (j of d.recommended; track j.id) {
                        <li><a [routerLink]="['/dashboard/provider/jobs', j.id]">
                          <img [src]="img(j)" alt="" width="72" height="56" loading="lazy" />
                          <span><strong>{{ j.title }}</strong><small class="muted">{{ t('category.' + j.category) }} · {{ j.neighborhood }} · {{ j.createdAt | ago }}</small></span>
                          <span class="amount small">{{ j.budget | fcfa }}</span>
                        </a></li>
                      }
                    </ul>
                  } @else { <p class="muted">{{ t('pdash.noRecommended') }}</p> }
                </section>

                <section class="card card-pad">
                  <div class="card-head">
                    <h2 class="card-title">{{ t('pdash.myApplications') }}</h2>
                    <a routerLink="/dashboard/provider/applications" class="see">{{ t('dash.seeAll') }} <app-icon name="arrow-right" [size]="15" /></a>
                  </div>
                  @if (d.apps.length) {
                    <ul class="plain">
                      @for (a of d.apps.slice(0, 5); track a.id) {
                        <li class="line">
                          <a [routerLink]="['/dashboard/provider/applications', a.id]" class="grow"><strong class="cell-strong">{{ a.job.title }}</strong><small class="muted d">{{ a.job.customer.fullName }} · {{ a.appliedAt | ago }}</small></a>
                          <app-status [value]="a.status" group="applicationStatus" />
                        </li>
                      }
                    </ul>
                  } @else { <p class="muted">{{ t('pdash.noAppsText') }}</p> }
                </section>
              </div>

              <aside class="stack">
                <section class="credit">
                  <span class="lbl">{{ t('credits.balance') }}</span>
                  <div class="big"><strong>{{ d.balance }}</strong><span>{{ t('credits.word', { count: d.balance }) }}</span></div>
                  <p>{{ t('pdash.creditRule') }}</p>
                  @if (d.balance === 0) { <p class="low" role="alert"><app-icon name="alert" [size]="16" /> {{ t('pdash.noCredits') }}</p> }
                  <a routerLink="/dashboard/provider/credits" class="btn btn-yellow">{{ t('credits.topUp') }}</a>
                </section>
                <section class="card card-pad">
                  <div class="card-head">
                    <h2 class="card-title">{{ t('pdash.creditHistory') }}</h2>
                    <a routerLink="/dashboard/provider/credits" class="see">{{ t('dash.seeAll') }} <app-icon name="arrow-right" [size]="15" /></a>
                  </div>
                  @if (d.transactions.length) {
                    <ul class="plain">
                      @for (tx of d.transactions.slice(0, 5); track tx.id) {
                        <li class="line"><div class="grow"><strong class="small">{{ t('txType.' + tx.transactionType) }}</strong><small class="muted d">{{ tx.createdAt | day }}</small></div>
                          <span class="tx" [class.plus]="tx.creditAmount > 0">{{ tx.creditAmount > 0 ? '+' : '' }}{{ tx.creditAmount }}</span></li>
                      }
                    </ul>
                  } @else { <p class="muted small">{{ t('pdash.noTransactions') }}</p> }
                </section>
              </aside>
            </div>
          }
        }
      </app-data-view>
    </ng-container>
  `,
  styleUrl: '../customer/customer.css',
  styles: `
    .onboard { display: grid; gap: 22px; padding: 22px; align-items: center; }
    @media (min-width: 800px) { .onboard { grid-template-columns: 280px 1fr; } }
    .onboard img { width: 100%; aspect-ratio: 4 / 3; object-fit: cover; border-radius: 14px; }
    .onboard h2 { font-size: 22px; font-weight: 800; margin: 10px 0 6px; }
    .onboard p { margin-bottom: 16px; }
    .rec { list-style: none; margin: 0; padding: 0; display: grid; gap: 6px; }
    .rec a { display: grid; grid-template-columns: 72px 1fr auto; gap: 12px; align-items: center; padding: 8px; border-radius: 12px; color: inherit; }
    .rec a:hover { background: var(--surface-alt); text-decoration: none; }
    .rec img { width: 72px; height: 56px; object-fit: cover; border-radius: 10px; }
    .rec strong { display: block; color: var(--navy-700); font-weight: 600; font-size: 14px; }
    .credit { position: relative; overflow: hidden; color: #fff; border-radius: var(--radius-lg); padding: 22px; background: linear-gradient(120deg, #124384 0%, #05336F 55%, #01264D 100%); box-shadow: var(--shadow); display: grid; gap: 6px; justify-items: start; }
    .credit .lbl { font-size: 13px; color: rgba(255,255,255,.8); }
    .credit .big { display: flex; align-items: baseline; gap: 10px; }
    .credit .big strong { font-family: var(--font-display); font-size: 46px; font-weight: 900; color: var(--yellow-300); line-height: 1; }
    .credit p { color: rgba(255,255,255,.85); font-size: 14px; }
    .low { display: inline-flex; gap: 6px; align-items: center; background: rgba(253,200,29,.16); color: var(--yellow-300) !important; padding: 6px 10px; border-radius: 10px; }
    .tx { font-family: var(--font-display); font-weight: 800; color: var(--navy-700); }
    .tx.plus { color: var(--success); }
  `,
})
export class ProviderOverview {
  protected readonly auth = inject(AuthStore);
  private readonly providers = inject(ProvidersApi);
  private readonly apps = inject(ApplicationsApi);
  private readonly credits = inject(CreditsApi);
  private readonly jobs = inject(JobsApi);
  protected readonly firstName = computed(() => (this.auth.user()?.fullName ?? '').split(' ')[0]);

  protected readonly data = loadState(() => profileOrNull(this.providers).pipe(
    map((profile) => profile),
    (profile$) => forkJoin({
      profile: profile$,
      apps: this.auth.isProvider() ? this.apps.mine().pipe(catchError(() => of([] as JobApplicationResponse[]))) : of([] as JobApplicationResponse[]),
      balance: this.auth.isProvider() ? this.credits.balance().pipe(catchError(() => of(0))) : of(0),
      transactions: this.auth.isProvider() ? this.credits.transactions().pipe(catchError(() => of([]))) : of([]),
      jobs: this.auth.isProvider() ? this.jobs.active().pipe(catchError(() => of([] as JobResponse[]))) : of([] as JobResponse[]),
    }),
    map(({ profile, apps, balance, transactions, jobs }) => {
      const applied = new Set(apps.map((a) => a.job.id));
      const area = profile?.neighborhood?.toLowerCase() ?? '';
      const recommended = jobs
        .filter((j) => !applied.has(j.id) && (j.neighborhood.toLowerCase() === area || (profile?.skills ?? []).includes(j.category)))
        .sort((a, b) => time(b.createdAt) - time(a.createdAt)).slice(0, 5);
      return { profile, apps: [...apps].sort((a, b) => time(b.appliedAt) - time(a.appliedAt)), balance, transactions, recommended };
    }),
  ));

  protected count(list: JobApplicationResponse[], s: ApplicationStatus) { return list.filter((a) => a.status === s).length; }
  protected img(j: JobResponse) { return jobImage(j); }
}

/* ======================================================================
   Page 23 — Provider profile and portfolio (create, edit, activate)
   ====================================================================== */
@Component({
  selector: 'app-provider-profile',
  imports: [RouterLink, ReactiveFormsModule, TranslocoDirective, Icon, Avatar, StatusBadge, FieldError, DataView, PageHeader],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ng-container *transloco="let t">
      <app-page-header eyebrowKey="shell.space.provider" [titleKey]="profile() ? 'pprofile.title' : 'pprofile.createTitle'" [subtitleKey]="profile() ? 'pprofile.sub' : 'pprofile.createSub'" />

      <app-data-view [status]="data.status()" [errorKey]="data.error()?.messageKey" (retry)="data.reload()" skeleton="block">
        <div class="dash-grid two">
          <div class="stack">
            <form class="card card-pad form" [formGroup]="form" (ngSubmit)="save()" novalidate>
              <div class="card-head">
                <h2 class="card-title">{{ t('pprofile.formTitle') }}</h2>
                @if (profile(); as p) { <app-status [value]="p.providerStatus" group="providerStatus" /> }
              </div>
              <div class="field">
                <label class="label" for="provider-pages-neighborhood">{{ t('pprofile.area') }}</label>
                <input id="provider-pages-neighborhood" class="input" formControlName="neighborhood" list="p-areas" maxlength="100" aria-describedby="pe-area" />
                <datalist id="p-areas">@for (n of neighbourhoods; track n) { <option [value]="n"></option> }</datalist>
                <app-field-error id="pe-area" [control]="form.controls.neighborhood" [submitted]="submitted()" />
              </div>
              <fieldset>
                <legend class="label">{{ t('pprofile.skills') }} <span class="muted">({{ t('pprofile.skillsMax') }})</span></legend>
                <div class="skill-grid">
                  @for (c of categories; track c.code) {
                    <label class="chip" [class.on]="skills().has(c.code)">
                      <input type="checkbox" class="sr-only" [checked]="skills().has(c.code)" (change)="toggle(c.code)" [disabled]="!skills().has(c.code) && skills().size >= 12" />
                      <app-icon [name]="c.icon" [size]="15" /> {{ t('category.' + c.code) }}
                    </label>
                  }
                </div>
                @if (submitted() && !skills().size) { <span class="ferr" role="alert">{{ t('pprofile.skillRequired') }}</span> }
              </fieldset>
              @if (error()) { <p class="form-error" role="alert"><app-icon name="alert" [size]="16" /> {{ t(error()!) }}</p> }
              <div class="row wrap end">
                <button type="submit" class="btn btn-primary" [disabled]="saving()">@if (saving()) { <span class="spinner" aria-hidden="true"></span> } {{ t(profile() ? 'pprofile.save' : 'pprofile.create') }}</button>
              </div>
            </form>

            <section class="card card-pad">
              <h2 class="card-title">{{ t('pprofile.portfolio') }}</h2>
              <div class="port-empty">
                <img src="/images/categories/masonry.jpg" alt="" width="200" height="150" loading="lazy" />
                <p class="muted">{{ t('pprofile.portfolioText') }}</p>
              </div>
            </section>
          </div>

          <aside class="stack">
            <section class="card card-pad preview">
              <h2 class="card-title">{{ t('pprofile.preview') }}</h2>
              <app-avatar [name]="auth.user()?.fullName ?? ''" [photo]="auth.user()?.profilePhoto ?? null" [size]="80" />
              <strong>{{ auth.user()?.fullName }}</strong>
              <span class="muted small"><app-icon name="map-pin" [size]="14" /> {{ form.controls.neighborhood.value || '—' }}</span>
              <ul class="skills">@for (s of skills(); track s) { <li>{{ t('category.' + s) }}</li> }</ul>
              @if (profile()) { <a [routerLink]="['/freelancers', profile()!.id]" class="btn btn-ghost btn-sm">{{ t('pprofile.viewPublic') }}</a> }
            </section>

            @if (profile(); as p) {
              <section class="card card-pad activation">
                <h2 class="card-title">{{ t('pprofile.activation') }}</h2>
                <ul class="checklist">
                  <li [class.ok]="!!auth.user()?.profilePhoto"><app-icon [name]="auth.user()?.profilePhoto ? 'check-circle' : 'alert'" [size]="18" /> {{ t('pprofile.chkPhoto') }}</li>
                  <li [class.ok]="!!p.neighborhood"><app-icon [name]="p.neighborhood ? 'check-circle' : 'alert'" [size]="18" /> {{ t('pprofile.chkArea') }}</li>
                  <li [class.ok]="p.skills.length > 0"><app-icon [name]="p.skills.length ? 'check-circle' : 'alert'" [size]="18" /> {{ t('pprofile.chkSkills') }}</li>
                </ul>
                @if (!auth.user()?.profilePhoto) {
                  <form class="photo" (submit)="$event.preventDefault(); savePhoto()">
                    <div class="field"><label class="label" for="provider-pages-field">{{ t('pprofile.photoUrl') }}</label>
                      <input id="provider-pages-field" class="input" type="url" maxlength="1000" placeholder="https://" [value]="photoUrl()" (input)="photoUrl.set($any($event.target).value)" />
                      <span class="hint">{{ t('pprofile.photoHint') }}</span>
                    </div>
                    <button type="submit" class="btn btn-outline btn-sm" [disabled]="!validPhoto() || saving()">{{ t('pprofile.savePhoto') }}</button>
                  </form>
                }
                @if (p.providerStatus === 'ACTIVE') {
                  <p class="form-success"><app-icon name="check-circle" [size]="16" /> {{ t('pprofile.active') }}</p>
                } @else if (p.providerStatus === 'SUSPENDED') {
                  <p class="form-error"><app-icon name="ban" [size]="16" /> {{ t('pprofile.suspended') }}</p>
                } @else {
                  <p class="small muted">{{ t('pprofile.activationText') }}</p>
                  <button type="button" class="btn btn-yellow btn-block" [disabled]="activating()" (click)="activate()">@if (activating()) { <span class="spinner" aria-hidden="true"></span> } {{ t('pprofile.activate') }}</button>
                }
              </section>
            }
          </aside>
        </div>
      </app-data-view>
    </ng-container>
  `,
  styleUrl: '../customer/customer.css',
  styles: `
    .form { display: grid; gap: 16px; }
    fieldset { border: 0; padding: 0; margin: 0; min-width: 0; }
    .skill-grid { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 8px; }
    .skill-grid .chip.on { background: var(--navy-700); border-color: var(--navy-700); color: #fff; }
    .skill-grid .chip:has(input:focus-visible) { box-shadow: var(--focus); }
    .skill-grid .chip:has(input:disabled) { opacity: .5; cursor: not-allowed; }
    .ferr { display: block; color: var(--danger); font-size: 12.5px; margin-top: 6px; }
    .preview { display: grid; justify-items: center; text-align: center; gap: 6px; }
    .preview .card-title { justify-self: start; }
    .preview .skills { justify-content: center; }
    .checklist { list-style: none; margin: 10px 0; padding: 0; display: grid; gap: 8px; font-size: 14px; }
    .checklist li { display: flex; gap: 8px; align-items: center; color: var(--warning); }
    .checklist li.ok { color: var(--success); }
    .activation { display: grid; gap: 10px; }
    .photo { display: grid; gap: 8px; }
    .port-empty { display: flex; flex-wrap: wrap; gap: 16px; align-items: center; margin-top: 10px; }
    .port-empty img { width: 160px; aspect-ratio: 4 / 3; object-fit: cover; border-radius: 12px; }
    .port-empty p { flex: 1; min-width: 200px; }
  `,
})
export class ProviderProfile {
  private readonly fb = inject(FormBuilder);
  private readonly api = inject(ProvidersApi);
  private readonly account = inject(AccountApi);
  private readonly toast = inject(ToastService);
  private readonly session = inject(SessionData);
  protected readonly auth = inject(AuthStore);
  protected readonly categories = CATEGORIES;
  protected readonly neighbourhoods = NEIGHBOURHOODS;
  protected readonly data = loadState(() => profileOrNull(this.api));
  protected readonly profile = computed(() => this.data.data() ?? null);
  protected readonly skills = signal<Set<string>>(new Set());
  protected readonly submitted = signal(false);
  protected readonly saving = signal(false);
  protected readonly activating = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly photoUrl = signal('');
  protected readonly validPhoto = computed(() => /^https:\/\/\S+$/i.test(this.photoUrl().trim()));
  protected readonly form = this.fb.nonNullable.group({ neighborhood: ['', [Validators.required, Validators.maxLength(100)]] });

  constructor() {
    effect(() => {
      const p = this.profile();
      if (p) {
        this.form.setValue({ neighborhood: p.neighborhood ?? '' });
        this.skills.set(new Set(p.skills));
      }
    });
  }

  protected toggle(code: string) {
    const next = new Set(this.skills());
    if (next.has(code)) next.delete(code); else if (next.size < 12) next.add(code);
    this.skills.set(next);
  }

  protected save() {
    this.submitted.set(true);
    this.error.set(null);
    if (this.form.invalid || !this.skills().size || this.saving()) return;
    const body = { neighborhood: this.form.getRawValue().neighborhood.trim(), skills: [...this.skills()] };
    this.saving.set(true);
    (this.profile() ? this.api.update(body) : this.api.create(body)).subscribe({
      next: (p) => { this.saving.set(false); this.data.data.set(p); this.toast.success(this.profile() ? 'pprofile.savedToast' : 'pprofile.createdToast'); },
      error: (e: AppError) => { this.saving.set(false); this.error.set(e.messageKey); },
    });
  }

  protected savePhoto() {
    const u = this.auth.user();
    if (!u || !this.validPhoto()) return;
    this.saving.set(true);
    this.account.update({ fullName: u.fullName, email: u.email, profilePhoto: this.photoUrl().trim() }).subscribe({
      next: (user) => { this.saving.set(false); this.auth.applyUser(user); this.toast.success('pprofile.photoSaved'); },
      error: (e: AppError) => { this.saving.set(false); this.toast.error(e.messageKey); },
    });
  }

  protected activate() {
    this.activating.set(true);
    this.api.activate().subscribe({
      next: (p) => {
        // Show the activated state only once the session has the provider role, so the
        // provider menu and pages are available straight away.
        const done = () => { this.activating.set(false); this.data.data.set(p); this.toast.success('pprofile.activatedToast'); };
        this.auth.refresh().subscribe({
          next: () => { done(); this.session.refreshCredits(); },
          error: () => done(), // the provider-only guard re-checks the roles on navigation
        });
      },
      error: (e: AppError) => { this.activating.set(false); this.toast.error(e.messageKey); },
    });
  }
}

/* ======================================================================
   Page 25 — My applications
   ====================================================================== */
@Component({
  selector: 'app-my-applications',
  imports: [RouterLink, TranslocoDirective, StatusBadge, AgoPipe, FcfaPipe, DataView, PageHeader, Pager],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ng-container *transloco="let t">
      <app-page-header eyebrowKey="shell.space.provider" titleKey="papps.title" subtitleKey="papps.sub" />
      <div class="toolbar-row" role="group" [attr.aria-label]="t('capps.statusFilter')">
        @for (s of statuses; track s) {
          <button type="button" class="chip" [attr.aria-pressed]="status() === s" (click)="status.set(s); page.set(1)">
            {{ s === 'ALL' ? t('myjobs.all') : t('applicationStatus.' + s) }} <span class="muted">({{ countFor(s) }})</span>
          </button>
        }
      </div>
      <section class="card card-pad">
        <app-data-view [status]="data.status()" [errorKey]="data.error()?.messageKey" (retry)="data.reload()" skeleton="row" [count]="5"
                       [empty]="!filtered().length" emptyTitleKey="pdash.noAppsTitle" emptyTextKey="pdash.noAppsText">
          <div empty><a routerLink="/dashboard/provider/jobs" class="btn btn-primary">{{ t('pdash.findJobs') }}</a></div>
          <div class="table-wrap">
            <table class="table">
              <caption class="sr-only">{{ t('papps.title') }}</caption>
              <thead><tr><th scope="col">{{ t('myjobs.col.job') }}</th><th scope="col">{{ t('papps.col.customer') }}</th><th scope="col">{{ t('jobs.budget') }}</th><th scope="col">{{ t('papps.col.sent') }}</th><th scope="col">{{ t('myjobs.col.status') }}</th><th scope="col"><span class="sr-only">{{ t('myjobs.col.actions') }}</span></th></tr></thead>
              <tbody>
                @for (a of visible(); track a.id) {
                  <tr>
                    <td><a [routerLink]="['/dashboard/provider/applications', a.id]" class="cell-strong">{{ a.job.title }}</a><br /><small class="muted">{{ t('category.' + a.job.category) }} · {{ a.job.neighborhood }}</small></td>
                    <td>{{ a.job.customer.fullName }}</td>
                    <td class="nowrap">{{ a.job.budget | fcfa }}</td>
                    <td class="nowrap">{{ a.appliedAt | ago }}</td>
                    <td><app-status [value]="a.status" group="applicationStatus" /></td>
                    <td class="nowrap">
                      <a [routerLink]="['/dashboard/provider/applications', a.id]" class="btn btn-ghost btn-sm">{{ t('papps.details') }}</a>
                      @if (a.status === 'PENDING') { <button type="button" class="btn btn-ghost btn-sm danger" [disabled]="busy() === a.id" (click)="withdraw(a)">{{ t('papps.withdraw') }}</button> }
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
  styleUrl: '../customer/customer.css',
})
export class MyApplications {
  private readonly api = inject(ApplicationsApi);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);
  protected readonly data = loadState(() => this.api.mine().pipe(map((l) => [...l].sort((a, b) => time(b.appliedAt) - time(a.appliedAt)))));
  protected readonly statuses: (ApplicationStatus | 'ALL')[] = ['ALL', 'PENDING', 'ACCEPTED', 'REJECTED', 'WITHDRAWN', 'CLOSED'];
  protected readonly status = signal<ApplicationStatus | 'ALL'>('ALL');
  protected readonly page = signal(1);
  protected readonly busy = signal<number | null>(null);
  protected readonly filtered = computed(() => (this.data.data() ?? []).filter((a) => this.status() === 'ALL' || a.status === this.status()));
  protected readonly pages = computed(() => pageCount(this.filtered().length, 10));
  protected readonly visible = computed(() => pageSlice(this.filtered(), this.page(), 10));
  protected countFor(s: ApplicationStatus | 'ALL') { return (this.data.data() ?? []).filter((a) => s === 'ALL' || a.status === s).length; }

  protected async withdraw(a: JobApplicationResponse) {
    const r = await this.confirm.ask({ titleKey: 'papps.withdrawTitle', messageKey: 'papps.withdrawText', params: { title: a.job.title }, confirmKey: 'papps.withdraw', tone: 'danger' });
    if (!r.confirmed) return;
    this.busy.set(a.id);
    this.api.withdraw(a.id).subscribe({
      next: (u) => { this.busy.set(null); this.data.data.set((this.data.data() ?? []).map((x) => (x.id === u.id ? u : x))); this.toast.info('papps.withdrawnToast'); },
      error: (e: AppError) => { this.busy.set(null); this.toast.error(e.messageKey); },
    });
  }
}

/* ======================================================================
   Page 26 — Application details and status
   ====================================================================== */
@Component({
  selector: 'app-application-detail',
  imports: [RouterLink, TranslocoDirective, Icon, StatusBadge, DayPipe, FcfaPipe, DataView, PageHeader],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ng-container *transloco="let t">
      <nav class="crumbs" [attr.aria-label]="t('a11y.breadcrumb')"><a routerLink="/dashboard/provider/applications">{{ t('papps.title') }}</a> / <span>{{ t('papps.detailTitle') }}</span></nav>
      <app-data-view [status]="data.status()" [errorKey]="data.error()?.messageKey" (retry)="data.reload()" skeleton="block"
                     [empty]="!app()" emptyTitleKey="applicant.notFound" emptyTextKey="papps.notFoundText" emptyImage="/images/states/not-found.jpg">
        <div empty><a routerLink="/dashboard/provider/applications" class="btn btn-primary">{{ t('papps.title') }}</a></div>
        @if (app(); as a) {
          <app-page-header [title]="a.job.title" subtitleKey="papps.detailSub" [params]="{ name: a.job.customer.fullName }">
            <app-status [value]="a.status" group="applicationStatus" />
          </app-page-header>
          <section class="card card-pad">
            <ol class="flow" [attr.aria-label]="t('papps.flow')">
              <li class="done"><span class="dot"><app-icon name="send" [size]="14" /></span><span>{{ t('papps.stepSent') }}</span><small>{{ a.appliedAt | day }}</small></li>
              <li [class.done]="a.status !== 'PENDING'" [class.now]="a.status === 'PENDING'"><span class="dot"><app-icon name="clock" [size]="14" /></span><span>{{ t('papps.stepReview') }}</span></li>
              <li [class.done]="a.status === 'ACCEPTED'" [class.bad]="a.status === 'REJECTED' || a.status === 'CLOSED' || a.status === 'WITHDRAWN'">
                <span class="dot"><app-icon [name]="a.status === 'ACCEPTED' ? 'check' : a.status === 'PENDING' ? 'handshake' : 'x'" [size]="14" /></span>
                <span>{{ a.status === 'PENDING' ? t('papps.stepDecision') : t('applicationStatus.' + a.status) }}</span>
                @if (a.updatedAt && a.status !== 'PENDING') { <small>{{ a.updatedAt | day }}</small> }
              </li>
            </ol>
          </section>
          <div class="dash-grid two">
            <div class="stack">
              <section class="card card-pad">
                <h2 class="card-title">{{ t('papps.yourMessage') }}</h2>
                @if (a.message) { <p class="quote big">“{{ a.message }}”</p> } @else { <p class="muted">{{ t('applicant.noMessage') }}</p> }
              </section>
              <section class="card card-pad">
                <h2 class="card-title">{{ t('applicant.forJob') }}</h2>
                <dl class="dl">
                  <div><dt>{{ t('jobs.category') }}</dt><dd>{{ t('category.' + a.job.category) }}</dd></div>
                  <div><dt>{{ t('detail.neighbourhood') }}</dt><dd>{{ a.job.neighborhood }}</dd></div>
                  <div><dt>{{ t('jobs.budget') }}</dt><dd>{{ a.job.budget | fcfa }}</dd></div>
                  <div><dt>{{ t('papps.col.customer') }}</dt><dd>{{ a.job.customer.fullName }}</dd></div>
                </dl>
                <a [routerLink]="['/dashboard/provider/jobs', a.job.id]" class="btn btn-ghost btn-sm" style="margin-top:12px">{{ t('papps.viewJob') }}</a>
              </section>
            </div>
            <aside class="stack">
              <section class="card card-pad decide">
                @switch (a.status) {
                  @case ('PENDING') {
                    <h2 class="card-title">{{ t('papps.pendingTitle') }}</h2>
                    <p class="muted small">{{ t('papps.pendingText') }}</p>
                    <button type="button" class="btn btn-outline btn-block danger" [disabled]="busy()" (click)="withdraw(a)">{{ t('papps.withdraw') }}</button>
                  }
                  @case ('ACCEPTED') {
                    <h2 class="card-title">{{ t('papps.acceptedTitle') }}</h2>
                    <p class="muted small">{{ t('papps.acceptedText') }}</p>
                    @if (mission(); as m) {
                      <a [routerLink]="['/dashboard/provider/missions', m.missionId]" class="btn btn-primary btn-block">{{ t('applicant.openMission') }}</a>
                    } @else {
                      <a routerLink="/dashboard/provider/missions" class="btn btn-primary btn-block">{{ t('pmissions.title') }}</a>
                    }
                  }
                  @default {
                    <h2 class="card-title">{{ t('papps.closedTitle') }}</h2>
                    <p class="muted small">{{ t('papps.closedText') }}</p>
                    <a routerLink="/dashboard/provider/jobs" class="btn btn-primary btn-block">{{ t('pdash.findJobs') }}</a>
                  }
                }
              </section>
            </aside>
          </div>
        }
      </app-data-view>
    </ng-container>
  `,
  styleUrl: '../customer/customer.css',
  styles: `
    .flow { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
    .flow li { display: grid; justify-items: center; gap: 4px; text-align: center; font-size: 13px; font-weight: 600; color: var(--ink-soft); }
    .flow small { color: var(--muted); font-weight: 400; }
    .flow .dot { width: 34px; height: 34px; border-radius: 50%; display: grid; place-items: center; background: #E3EAF6; color: var(--navy-700); }
    .flow li.done .dot { background: var(--success); color: #fff; }
    .flow li.now .dot { background: var(--blue-600); color: #fff; }
    .flow li.bad .dot { background: var(--danger-bg); color: var(--danger); }
  `,
})
export class ApplicationDetail {
  private readonly api = inject(ApplicationsApi);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);
  private readonly registry = inject(MissionRegistry);
  readonly id = input.required<string>();
  protected readonly data = loadState(() => this.api.mine(), { immediate: false });
  protected readonly app = computed(() => (this.data.data() ?? []).find((a) => a.id === Number(this.id())) ?? null);
  protected readonly mission = computed(() => (this.app() ? this.registry.byApplication(this.app()!.id) : undefined));
  protected readonly busy = signal(false);
  constructor() { effect(() => { this.id(); this.data.reload(); }); }

  protected async withdraw(a: JobApplicationResponse) {
    const r = await this.confirm.ask({ titleKey: 'papps.withdrawTitle', messageKey: 'papps.withdrawText', params: { title: a.job.title }, confirmKey: 'papps.withdraw', tone: 'danger' });
    if (!r.confirmed) return;
    this.busy.set(true);
    this.api.withdraw(a.id).subscribe({
      next: (u) => { this.busy.set(false); this.data.data.set((this.data.data() ?? []).map((x) => (x.id === u.id ? u : x))); this.toast.info('papps.withdrawnToast'); },
      error: (e: AppError) => { this.busy.set(false); this.toast.error(e.messageKey); },
    });
  }
}

/* ======================================================================
   Page 29 — Credits and credit history (+ Mobile Money purchase, refunds)
   ====================================================================== */
@Component({
  selector: 'app-credits',
  imports: [ReactiveFormsModule, TranslocoDirective, Icon, StatusBadge, DayPipe, AgoPipe, FcfaPipe, FieldError, DataView, PageHeader, Pager],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './credits.html',
  styleUrl: '../customer/customer.css',
  styles: `
    .credit-hero { display: grid; gap: 16px; padding: 22px; color: #fff; border-radius: var(--radius-lg); background: linear-gradient(120deg, #124384 0%, #05336F 55%, #01264D 100%); box-shadow: var(--shadow); margin-bottom: 20px; }
    @media (min-width: 800px) { .credit-hero { grid-template-columns: 1fr auto; align-items: center; } }
    .credit-hero strong { font-family: var(--font-display); font-size: 52px; font-weight: 900; color: var(--yellow-300); line-height: 1; }
    .credit-hero p { color: rgba(255,255,255,.85); }
    .packs { list-style: none; margin: 0; padding: 0; display: grid; gap: 12px; grid-template-columns: repeat(auto-fill, minmax(min(100%, 170px), 1fr)); }
    .pack { border: 1.5px solid var(--border); border-radius: 14px; padding: 16px; display: grid; gap: 4px; text-align: center; }
    .pack.sel { border-color: var(--blue-600); box-shadow: 0 0 0 3px rgba(20,80,200,.18); }
    .pack strong { font-family: var(--font-display); font-size: 28px; color: var(--navy-700); }
    .pack .price { font-weight: 700; color: var(--navy-700); }
    .buy { display: grid; gap: 14px; margin-top: 16px; padding-top: 16px; border-top: 1px solid var(--border); }
    .methods { display: flex; gap: 10px; flex-wrap: wrap; }
    .method { display: flex; align-items: center; gap: 8px; border: 1.5px solid var(--border); border-radius: 12px; padding: 10px 14px; cursor: pointer; font-weight: 600; color: var(--navy-700); }
    .method.on { border-color: var(--blue-600); background: var(--sky-50); }
    .method:has(input:focus-visible) { box-shadow: var(--focus); }
    .pending { display: grid; gap: 8px; padding: 14px; border-radius: 12px; background: var(--warning-bg); color: #6B4400; margin-top: 12px; }
    .tx-amt { font-family: var(--font-display); font-weight: 800; color: var(--navy-700); }
    .tx-amt.plus { color: var(--success); }
    .refund-form { display: grid; gap: 12px; margin-top: 12px; }
    .method.off { opacity: .55; cursor: not-allowed; }
    .notice { display: flex; gap: 8px; align-items: flex-start; padding: 12px; border-radius: 12px; background: var(--sky-50); color: var(--navy-700); margin: 0 0 12px; }
    .negative { margin: -8px 0 20px; }
    .pay-panel { border: 2px solid var(--blue-600); }
    .steps { display: grid; gap: 10px; padding-left: 20px; margin: 8px 0 16px; }
    .account { display: grid; grid-template-columns: auto 1fr; gap: 4px 12px; margin: 8px 0; padding: 12px; border-radius: 12px; background: var(--sky-50); }
    .account dt { color: var(--muted, #5b6b80); }
    .account dd { margin: 0; font-weight: 600; overflow-wrap: anywhere; }
    .pre { white-space: pre-line; }
    .proof-form { display: grid; gap: 12px; }
  `,
})
export class Credits {
  private readonly api = inject(CreditsApi);
  private readonly fb = inject(FormBuilder);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmService);
  private readonly session = inject(SessionData);
  private readonly auth = inject(AuthStore);
  private readonly transloco = inject(TranslocoService);

  protected readonly data = loadState(() => forkJoin({
    balance: this.api.balance(),
    transactions: this.api.transactions().pipe(map((l) => [...l].sort((a, b) => time(b.createdAt) - time(a.createdAt)))),
    packages: this.api.activePackages().pipe(catchError(() => of([] as CreditPackageResponse[]))),
    refunds: this.api.myRefunds().pipe(catchError(() => of([] as RefundResponse[]))),
    payments: this.api.myPayments().pipe(
      map((l) => [...l].sort((a, b) => time(b.createdAt) - time(a.createdAt))),
      catchError(() => of([] as PaymentResponse[]))),
    instructions: this.api.paymentInstructions().pipe(catchError(() => of([] as PaymentInstructionsResponse[]))),
  }));
  protected readonly methods: PaymentMethod[] = ['MTN_MOBILE_MONEY', 'ORANGE_MONEY'];
  protected readonly selected = signal<CreditPackageResponse | null>(null);
  protected readonly method = signal<PaymentMethod>('MTN_MOBILE_MONEY');
  protected readonly paying = signal(false);
  protected readonly payError = signal<string | null>(null);
  protected readonly submitted = signal(false);
  protected readonly payForm = this.fb.nonNullable.group({ phone: [this.auth.user()?.phoneNumber ?? '+237 ', [Validators.required, phoneValidator]] });
  protected readonly payments = computed(() => this.data.data()?.payments ?? []);
  protected readonly checking = signal<number | null>(null);
  protected readonly txPage = signal(1);
  protected readonly txPages = computed(() => pageCount(this.data.data()?.transactions.length ?? 0, 10));
  protected readonly txVisible = computed(() => pageSlice(this.data.data()?.transactions ?? [], this.txPage(), 10));
  protected readonly anyMethodAvailable = computed(() => this.methods.some((m) => this.isAvailable(m)));

  /** The pending payment whose "how to pay" panel is open. */
  protected readonly activeId = signal<number | null>(null);
  protected readonly active = computed(() => this.payments().find((p) => p.id === this.activeId()) ?? null);
  protected readonly proofForm = this.fb.nonNullable.group({ txId: ['', [Validators.required, operatorTransactionIdValidator]] });
  protected readonly proofSubmitted = signal(false);
  protected readonly sendingProof = signal(false);
  protected readonly proofError = signal<string | null>(null);

  protected readonly refundForm = this.fb.nonNullable.group({
    paymentId: [null as number | null, Validators.required],
    reason: ['', [Validators.required, Validators.maxLength(1000)]],
  });
  protected readonly refundSubmitted = signal(false);
  protected readonly refunding = signal(false);
  /** Successful payments without a refund request yet (one request per payment, ever). */
  protected readonly refundable = computed(() => {
    const requested = new Set((this.data.data()?.refunds ?? []).map((r) => r.paymentId));
    return this.payments().filter((p) => p.paymentStatus === 'SUCCESSFUL' && !requested.has(p.id));
  });

  protected instructionsFor(m: PaymentMethod): PaymentInstructionsResponse | undefined {
    return this.data.data()?.instructions.find((i) => i.paymentMethod === m);
  }
  protected isAvailable(m: PaymentMethod): boolean {
    return this.instructionsFor(m)?.available === true;
  }
  /** Instructions in the interface language, falling back to the other language. */
  protected instructionText(i: PaymentInstructionsResponse | undefined): string | null {
    if (!i) return null;
    return this.transloco.getActiveLang() === 'en' ? (i.instructionsEn ?? i.instructionsFr) : (i.instructionsFr ?? i.instructionsEn);
  }

  protected choose(p: CreditPackageResponse) {
    this.selected.set(p);
    this.payError.set(null);
    if (!this.isAvailable(this.method())) {
      const first = this.methods.find((m) => this.isAvailable(m));
      if (first) this.method.set(first);
    }
    setTimeout(() => document.getElementById('pay-phone')?.focus());
  }

  protected async pay() {
    this.submitted.set(true);
    const pack = this.selected();
    if (!pack || this.payForm.invalid || this.paying() || !this.isAvailable(this.method())) return;
    const phone = normalisePhone(this.payForm.getRawValue().phone);
    const r = await this.confirm.ask({
      titleKey: 'credits.confirmTitle', messageKey: 'credits.confirmText',
      params: { name: pack.name, count: pack.creditQuantity, price: pack.price, phone }, confirmKey: 'credits.confirmPay',
    });
    if (!r.confirmed) return;
    this.paying.set(true);
    this.payError.set(null);
    this.api.initPayment({ creditPackageId: pack.id, paymentMethod: this.method(), paymentPhoneNumber: phone }).subscribe({
      next: (p) => {
        this.paying.set(false);
        this.selected.set(null);
        this.submitted.set(false);
        this.toast.info('credits.paymentCreated', { ref: p.transactionReference });
        this.data.reload();
        this.open(p);
      },
      error: (e: AppError) => { this.paying.set(false); this.payError.set(e.messageKey); },
    });
  }

  /** Opens the payment panel: where to send the money and the form for the operator transaction ID. */
  protected open(p: PaymentResponse) {
    this.activeId.set(p.id);
    this.proofSubmitted.set(false);
    this.proofError.set(null);
    this.proofForm.reset({ txId: p.operatorTransactionId ?? '' });
    setTimeout(() => document.getElementById('pay-panel')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  }

  protected submitProof() {
    this.proofSubmitted.set(true);
    const p = this.active();
    if (!p || this.proofForm.invalid || this.sendingProof()) return;
    this.sendingProof.set(true);
    this.proofError.set(null);
    this.api.submitProof(p.id, { operatorTransactionId: this.proofForm.getRawValue().txId.trim() }).subscribe({
      next: () => { this.sendingProof.set(false); this.toast.success('credits.proofSent'); this.data.reload(); },
      error: (e: AppError) => { this.sendingProof.set(false); this.proofError.set(e.messageKey); },
    });
  }

  protected check(p: PaymentResponse) {
    this.checking.set(p.id);
    this.api.payment(p.id).subscribe({
      next: (u) => {
        this.checking.set(null);
        if (u.paymentStatus === 'SUCCESSFUL') this.session.refreshCredits();
        this.data.reload();
        this.toast.info('credits.statusIs', { status: this.transloco.translate('paymentStatus.' + u.paymentStatus) });
      },
      error: (e: AppError) => { this.checking.set(null); this.toast.error(e.messageKey); },
    });
  }

  protected requestRefund() {
    this.refundSubmitted.set(true);
    if (this.refundForm.invalid || this.refunding()) return;
    const v = this.refundForm.getRawValue();
    this.refunding.set(true);
    this.api.requestRefund({ paymentId: Number(v.paymentId), reason: v.reason.trim() }).subscribe({
      next: () => { this.refunding.set(false); this.refundForm.reset(); this.refundSubmitted.set(false); this.toast.success('credits.refundSent'); this.data.reload(); },
      error: (e: AppError) => { this.refunding.set(false); this.toast.error(e.messageKey); },
    });
  }
}

/* ======================================================================
   Page 30 — Ratings and reviews
   ====================================================================== */
@Component({
  selector: 'app-provider-reviews',
  imports: [RouterLink, TranslocoDirective, Icon, DayPipe, DataView, PageHeader, Stat],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ng-container *transloco="let t">
      <app-page-header eyebrowKey="shell.space.provider" titleKey="reviews.title" subtitleKey="reviews.sub" />
      <app-data-view [status]="data.status()" [errorKey]="data.error()?.messageKey" (retry)="data.reload()" skeleton="row" [count]="4">
        <div class="stats-row">
          <app-stat icon="star" [value]="(data.data() ?? []).length" labelKey="reviews.givenCount" />
          <app-stat icon="trending-up" [value]="average()" labelKey="reviews.givenAverage" />
        </div>
        <div class="dash-grid two">
          <section class="card card-pad">
            <h2 class="card-title">{{ t('reviews.given') }}</h2>
            @if ((data.data() ?? []).length) {
              <ul class="plain">
                @for (r of data.data(); track r.id) {
                  <li class="line">
                    <div class="grow">
                      <span class="stars" role="img" [attr.aria-label]="t('mission.scoreAria', { score: r.score })">@for (s of [1,2,3,4,5]; track s) { <app-icon name="star" [size]="16" [fill]="s <= r.score" /> }</span>
                      @if (r.comment) { <p class="small">{{ r.comment }}</p> }
                      <small class="muted">{{ r.createdAt | day }}</small>
                    </div>
                  </li>
                }
              </ul>
            } @else { <p class="muted">{{ t('reviews.givenEmpty') }}</p> }
          </section>
          <aside class="stack">
            <section class="card card-pad">
              <h2 class="card-title">{{ t('reviews.received') }}</h2>
              <p class="muted small">{{ t('reviews.receivedText') }}</p>
              <a routerLink="/dashboard/provider/missions" class="btn btn-outline btn-block">{{ t('pmissions.title') }}</a>
            </section>
            <section class="card card-pad">
              <h2 class="card-title">{{ t('reviews.howTitle') }}</h2>
              <p class="muted small">{{ t('reviews.howText') }}</p>
            </section>
          </aside>
        </div>
      </app-data-view>
    </ng-container>
  `,
  styleUrl: '../customer/customer.css',
  styles: `.stars { display: inline-flex; gap: 2px; color: var(--yellow-500); }`,
})
export class ProviderReviews {
  private readonly api = inject(MissionsApi);
  protected readonly data = loadState(() => this.api.myRatings());
  protected readonly average = computed(() => {
    const l = this.data.data() ?? [];
    return l.length ? (l.reduce((s, r) => s + r.score, 0) / l.length).toFixed(1) : '—';
  });
}
