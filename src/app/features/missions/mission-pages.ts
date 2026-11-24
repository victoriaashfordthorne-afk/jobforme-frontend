import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { TranslocoDirective } from '@jsverse/transloco';
import { catchError, forkJoin, of } from 'rxjs';
import { ApplicationsApi, MissionsApi } from '../../core/api/api';
import { AuthStore } from '../../core/auth/auth.store';
import { loadState } from '../../core/data/load-state';
import { MissionRegistry } from '../../core/data/mission-registry';
import { AppError } from '../../core/http/error.interceptor';
import { MissionFull, MissionStatus, RatingResponse } from '../../core/models/api.models';
import { ConfirmService } from '../../core/ui/confirm.service';
import { AgoPipe, DayPipe } from '../../core/ui/format.pipes';
import { ToastService } from '../../core/ui/toast.service';
import { Avatar, StatusBadge } from '../../shared/cards/cards';
import { Icon } from '../../shared/icon/icon';
import { DataView, PageHeader } from '../../shared/ui/ui';

type Perspective = 'customer' | 'provider';
const STEPS: MissionStatus[] = ['AGREED', 'IN_PROGRESS', 'COMPLETION_PENDING', 'COMPLETED'];

/**
 * Pages 19 (customer) and 28 (provider) — mission details.
 * GET /api/missions/{id}, PATCH start / cancellation / cancellation/review / confirm-completion,
 * GET + POST /api/ratings/missions/{id}. The backend checks that the user is a participant.
 */
@Component({
  selector: 'app-mission-detail',
  imports: [RouterLink, TranslocoDirective, Icon, Avatar, StatusBadge, DayPipe, AgoPipe, DataView, PageHeader],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './mission-detail.html',
  styleUrl: './missions.css',
})
export class MissionDetail {
  private readonly api = inject(MissionsApi);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);
  private readonly registry = inject(MissionRegistry);
  private readonly auth = inject(AuthStore);

  readonly id = input.required<string>();
  readonly perspective = input<Perspective>('customer');

  protected readonly data = loadState(() => forkJoin({
    mission: this.api.get(Number(this.id())),
    ratings: this.api.ratings(Number(this.id())).pipe(catchError(() => of([] as RatingResponse[]))),
  }), { immediate: false });

  protected readonly mission = computed(() => this.data.data()?.mission ?? null);
  protected readonly ratings = computed(() => this.data.data()?.ratings ?? []);
  protected readonly link = computed(() => this.registry.byMission(Number(this.id())));
  protected readonly me = computed(() => this.auth.user()?.userId);
  protected readonly steps = STEPS;
  protected readonly stepIndex = computed(() => {
    const s = this.mission()?.missionStatus;
    if (s === 'CANCELLATION_PENDING') return this.mission()?.startedAt ? 1 : 0;
    return Math.max(0, STEPS.indexOf(s as MissionStatus));
  });
  protected readonly base = computed(() => (this.perspective() === 'provider' ? '/dashboard/provider' : '/dashboard/client'));

  protected readonly canStart = computed(() => this.mission()?.missionStatus === 'AGREED');
  protected readonly myConfirmation = computed(() => {
    const m = this.mission();
    if (!m) return false;
    return this.perspective() === 'customer' ? m.customerConfirmedCompletion : m.providerConfirmedCompletion;
  });
  protected readonly otherConfirmation = computed(() => {
    const m = this.mission();
    if (!m) return false;
    return this.perspective() === 'customer' ? m.providerConfirmedCompletion : m.customerConfirmedCompletion;
  });
  protected readonly canConfirm = computed(() => {
    const s = this.mission()?.missionStatus;
    return (s === 'IN_PROGRESS' || s === 'COMPLETION_PENDING') && !this.myConfirmation();
  });
  protected readonly canCancel = computed(() => {
    const s = this.mission()?.missionStatus;
    return s === 'AGREED' || s === 'IN_PROGRESS';
  });
  protected readonly cancellationByMe = computed(() => this.mission()?.cancellationRequestedById === this.me());
  protected readonly canReviewCancellation = computed(() => this.mission()?.missionStatus === 'CANCELLATION_PENDING' && !this.cancellationByMe());
  protected readonly myRating = computed(() => this.ratings().find((r) => r.reviewer.id === this.me()) ?? null);
  protected readonly canRate = computed(() => this.mission()?.missionStatus === 'COMPLETED' && !this.myRating());

  protected readonly busy = signal(false);
  protected readonly score = signal(0);
  protected readonly comment = signal('');
  protected readonly rateError = signal<string | null>(null);

  constructor() {
    effect(() => {
      this.id();
      this.data.reload();
    });
    effect(() => {
      // Remember a mission opened by number so it shows up in the Missions list next time.
      const m = this.mission();
      if (m && !this.link()) {
        this.registry.remember({ missionId: m.id, applicationId: m.applicationId, jobId: 0, jobTitle: '', counterpart: '' });
      }
    });
  }

  private run(req: () => ReturnType<MissionsApi['start']>, okKey: string) {
    this.busy.set(true);
    req().subscribe({
      next: (m) => {
        this.busy.set(false);
        const d = this.data.data();
        if (d) this.data.data.set({ ...d, mission: m });
        this.toast.success(okKey);
      },
      error: (e: AppError) => { this.busy.set(false); this.toast.error(e.messageKey); },
    });
  }

  protected async start() {
    const r = await this.confirm.ask({ titleKey: 'mission.startTitle', messageKey: 'mission.startText', confirmKey: 'mission.start' });
    if (r.confirmed) this.run(() => this.api.start(this.mission()!.id), 'mission.startedToast');
  }

  protected async confirmDone() {
    const r = await this.confirm.ask({ titleKey: 'mission.doneTitle', messageKey: 'mission.doneText', confirmKey: 'mission.confirmDone' });
    if (r.confirmed) this.run(() => this.api.confirmCompletion(this.mission()!.id), 'mission.doneToast');
  }

  protected async requestCancel() {
    const r = await this.confirm.ask({
      titleKey: 'mission.cancelTitle', messageKey: 'mission.cancelText', confirmKey: 'mission.requestCancel', tone: 'danger',
      inputLabelKey: 'mission.cancelReason', inputMaxLength: 500,
    });
    if (!r.confirmed) return;
    if (!r.text) { this.toast.error('mission.reasonRequired'); return; }
    this.run(() => this.api.requestCancellation(this.mission()!.id, r.text), 'mission.cancelRequestedToast');
  }

  protected async reviewCancel(approved: boolean) {
    const r = await this.confirm.ask({
      titleKey: approved ? 'mission.approveCancelTitle' : 'mission.refuseCancelTitle',
      messageKey: approved ? 'mission.approveCancelText' : 'mission.refuseCancelText',
      confirmKey: approved ? 'mission.approveCancel' : 'mission.refuseCancel', tone: approved ? 'danger' : 'primary',
      inputLabelKey: 'mission.cancelResponse', inputMaxLength: 500,
    });
    if (r.confirmed) this.run(() => this.api.reviewCancellation(this.mission()!.id, approved, r.text || null), approved ? 'mission.cancelledToast' : 'mission.cancelRefusedToast');
  }

  protected submitRating() {
    if (this.score() < 1) { this.rateError.set('mission.pickScore'); return; }
    this.busy.set(true);
    this.rateError.set(null);
    this.api.rate(this.mission()!.id, { score: this.score(), comment: this.comment().trim() || null }).subscribe({
      next: (rating) => {
        this.busy.set(false);
        const d = this.data.data();
        if (d) this.data.data.set({ ...d, ratings: [...d.ratings, rating] });
        this.toast.success('mission.ratedToast');
      },
      error: (e: AppError) => { this.busy.set(false); this.rateError.set(e.messageKey); },
    });
  }
}

/** Page 27 — the provider's missions: accepted applications and their missions. */
@Component({
  selector: 'app-provider-missions',
  imports: [RouterLink, TranslocoDirective, Icon, AgoPipe, DataView, PageHeader],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ng-container *transloco="let t">
      <app-page-header eyebrowKey="shell.space.provider" titleKey="pmissions.title" subtitleKey="pmissions.sub" />
      <section class="card card-pad open-by-id">
        <form class="row wrap" (submit)="$event.preventDefault(); openById()">
          <label class="field grow"><span class="label">{{ t('missions.openLabel') }}</span>
            <input class="input" type="number" min="1" inputmode="numeric" [value]="lookup()" (input)="lookup.set($any($event.target).value)" />
          </label>
          <button type="submit" class="btn btn-outline" [disabled]="!lookup()">{{ t('missions.open') }}</button>
        </form>
        <p class="hint">{{ t('pmissions.hint') }}</p>
      </section>
      <section class="card card-pad">
        <app-data-view [status]="data.status()" [errorKey]="data.error()?.messageKey" (retry)="data.reload()" skeleton="row" [count]="4"
                       [empty]="!accepted().length" emptyTitleKey="pmissions.emptyTitle" emptyTextKey="pmissions.emptyText" emptyImage="/images/categories/electricity.jpg">
          <div empty><a routerLink="/dashboard/provider/jobs" class="btn btn-primary">{{ t('pdash.findJobs') }}</a></div>
          <ul class="plain">
            @for (a of accepted(); track a.id) {
              <li class="m-row">
                <span class="m-ic"><app-icon name="handshake" [size]="20" /></span>
                <div class="grow">
                  <strong class="cell-strong">{{ a.job.title }}</strong>
                  <p class="small muted">{{ t('missions.for', { name: a.job.customer.fullName }) }} · {{ t('missions.acceptedAgo', { when: (a.updatedAt ?? a.appliedAt) | ago }) }}</p>
                </div>
                @if (registry.byApplication(a.id); as m) {
                  <a [routerLink]="['/dashboard/provider/missions', m.missionId]" class="btn btn-primary btn-sm">{{ t('missions.openMission', { id: m.missionId }) }}</a>
                } @else {
                  <span class="badge badge-muted">{{ t('pmissions.awaitingCustomer') }}</span>
                }
              </li>
            }
          </ul>
        </app-data-view>
      </section>
    </ng-container>
  `,
  styleUrl: './missions.css',
})
export class ProviderMissions {
  private readonly appsApi = inject(ApplicationsApi);
  private readonly router = inject(Router);
  protected readonly registry = inject(MissionRegistry);
  protected readonly data = loadState(() => this.appsApi.mine());
  protected readonly accepted = computed(() => (this.data.data() ?? []).filter((a) => a.status === 'ACCEPTED'));
  protected readonly lookup = signal('');
  protected openById() {
    const id = Number(this.lookup());
    if (id > 0) void this.router.navigate(['/dashboard/provider/missions', id]);
  }
}

export type { MissionFull };
