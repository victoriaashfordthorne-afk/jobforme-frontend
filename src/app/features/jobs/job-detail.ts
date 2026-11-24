import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { TranslocoDirective } from '@jsverse/transloco';
import { catchError, forkJoin, map, of } from 'rxjs';
import { ApplicationsApi, JobsApi, ProvidersApi } from '../../core/api/api';
import { AuthStore } from '../../core/auth/auth.store';
import { SessionData } from '../../core/auth/session-data';
import { loadState } from '../../core/data/load-state';
import { AppError } from '../../core/http/error.interceptor';
import { JobApplicationResponse, JobResponse, ProviderProfileResponse } from '../../core/models/api.models';
import { categoryMeta, jobImage } from '../../core/models/categories';
import { ConfirmService } from '../../core/ui/confirm.service';
import { AgoPipe, DayPipe, FcfaPipe, toDate } from '../../core/ui/format.pipes';
import { ToastService } from '../../core/ui/toast.service';
import { Avatar, JobCard, StatusBadge } from '../../shared/cards/cards';
import { Icon } from '../../shared/icon/icon';
import { EmptyState, ErrorState, LoadingAnnouncer, Skeleton } from '../../shared/states/states';

/** Cost of one application (RG-C02). Mirrors APPLICATION_CREDIT_COST in JobApplicationService. */
const APPLICATION_COST = 1;
const MESSAGE_MAX = 200; // JobApplicationRequestDto.message @Size(max = 200)

interface Context {
  job: JobResponse;
  similar: JobResponse[];
  myApplication: JobApplicationResponse | null;
  profile: ProviderProfileResponse | null;
}

/**
 * Page 3 — job details (F-306) with the provider's apply panel (F-401/F-402, RG-C04).
 * Also used inside the provider space. The backend decides every rule; the panel only
 * explains in advance what the backend will check.
 */
@Component({
  selector: 'app-job-detail',
  imports: [RouterLink, TranslocoDirective, Icon, Avatar, JobCard, StatusBadge, FcfaPipe, DayPipe, AgoPipe, Skeleton, EmptyState, ErrorState, LoadingAnnouncer],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './job-detail.html',
  styleUrl: './job-detail.css',
})
export class JobDetail {
  private readonly jobsApi = inject(JobsApi);
  private readonly appsApi = inject(ApplicationsApi);
  private readonly providersApi = inject(ProvidersApi);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  protected readonly auth = inject(AuthStore);
  protected readonly session = inject(SessionData);

  /** Bound from the :id route parameter. */
  readonly id = input.required<string>();
  /** Set by the provider-space route. */
  readonly inDashboard = input(false);

  protected readonly ctx = loadState<Context>(() => {
    const id = Number(this.id());
    if (!this.auth.isAuthenticated()) return of(null as unknown as Context);
    return forkJoin({
      job: this.jobsApi.get(id),
      all: this.jobsApi.active().pipe(catchError(() => of([] as JobResponse[]))),
      apps: this.auth.isProvider() ? this.appsApi.mine().pipe(catchError(() => of([] as JobApplicationResponse[]))) : of([] as JobApplicationResponse[]),
      profile: this.auth.isProvider() ? this.providersApi.mine().pipe(catchError(() => of(null))) : of(null),
    }).pipe(map(({ job, all, apps, profile }) => ({
      job,
      similar: all.filter((j) => j.id !== job.id && (j.category === job.category || j.neighborhood === job.neighborhood)).slice(0, 3),
      myApplication: apps.find((a) => a.job.id === job.id && a.status !== 'WITHDRAWN') ?? null,
      profile,
    })));
  }, { immediate: false });

  protected readonly cost = APPLICATION_COST;
  protected readonly messageMax = MESSAGE_MAX;
  protected readonly message = signal('');
  protected readonly applying = signal(false);
  protected readonly applyError = signal<string | null>(null);

  protected readonly job = computed(() => this.ctx.data()?.job ?? null);
  protected readonly meta = computed(() => (this.job() ? categoryMeta(this.job()!.category) : null));
  protected readonly image = computed(() => (this.job() ? jobImage(this.job()!) : ''));
  protected readonly isOwner = computed(() => !!this.job() && this.job()!.customer.id === this.auth.user()?.userId);
  protected readonly myApplication = computed(() => this.ctx.data()?.myApplication ?? null);
  protected readonly profileReady = computed(() => this.ctx.data()?.profile?.providerStatus === 'ACTIVE');
  protected readonly balance = computed(() => this.session.creditBalance() ?? 0);
  protected readonly isExpired = computed(() => {
    const e = toDate(this.job()?.expiresAt);
    return !!e && e.getTime() < Date.now();
  });
  protected readonly checks = computed(() => [
    { key: 'detail.check.active', ok: this.job()?.status === 'ACTIVE' && !this.isExpired() },
    { key: 'detail.check.profile', ok: this.profileReady() },
    { key: 'detail.check.notApplied', ok: !this.myApplication() },
    { key: 'detail.check.credits', ok: this.balance() >= this.cost || !!this.myApplication() },
  ]);
  protected readonly canApply = computed(() => this.checks().every((c) => c.ok) && !this.isOwner());

  constructor() {
    effect(() => {
      this.id();
      this.message.set('');
      this.applyError.set(null);
      this.ctx.reload();
    });
  }

  protected async apply() {
    const j = this.job();
    if (!j || !this.canApply() || this.applying()) return;
    const answer = await this.confirm.ask({
      titleKey: 'detail.confirmTitle',
      messageKey: 'detail.confirmText',
      params: { title: j.title, cost: this.cost, balance: this.balance() - this.cost },
      confirmKey: 'detail.confirmApply',
    });
    if (!answer.confirmed) return;
    this.applying.set(true);
    this.applyError.set(null);
    this.appsApi.apply(j.id, this.message().trim() || null).subscribe({
      next: (application) => {
        this.applying.set(false);
        const d = this.ctx.data();
        if (d) this.ctx.data.set({ ...d, myApplication: application });
        this.session.refreshCredits();
        this.toast.success('detail.appliedToast', { title: j.title });
      },
      error: (e: AppError) => {
        this.applying.set(false);
        this.applyError.set(e.messageKey);
        this.session.refreshCredits();
      },
    });
  }

  protected loginUrl() {
    return { returnUrl: this.router.url };
  }
}
