import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoDirective } from '@jsverse/transloco';
import { JobResponse, ProviderSummary } from '../../core/models/api.models';
import { CategoryMeta, categoryMeta, jobImage } from '../../core/models/categories';
import { AgoPipe, FcfaPipe, NumPipe } from '../../core/ui/format.pipes';
import { Icon } from '../icon/icon';

export function initials(name: string): string {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]!.toUpperCase()).join('');
}

/** Avatar: the uploaded photo, or initials on the brand gradient. */
@Component({
  selector: 'app-avatar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (photo()) {
      <img class="avatar" [src]="photo()" [alt]="name()" [style.--size.px]="size()" style="object-fit:cover" />
    } @else {
      <span class="avatar" [style.--size.px]="size()" [style.background]="bg()" aria-hidden="true">{{ letters() }}</span>
    }
  `,
  styles: `:host { display: inline-flex; }`,
})
export class Avatar {
  readonly name = input.required<string>();
  readonly photo = input<string | null>(null);
  readonly size = input(40);
  protected readonly letters = computed(() => initials(this.name()));
  protected readonly bg = computed(() => {
    const palettes = [
      'linear-gradient(135deg,#1450C8,#0C9EFD)', 'linear-gradient(135deg,#0B2C6E,#2F6BF2)',
      'linear-gradient(135deg,#05336F,#38B6FF)', 'linear-gradient(135deg,#1878B9,#0C9EFD)',
    ];
    let h = 0;
    for (const ch of this.name()) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    return palettes[h % palettes.length];
  });
}

/** Read-only star rating, with an accessible text equivalent. */
@Component({
  selector: 'app-rating',
  imports: [Icon, NumPipe, TranslocoDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ng-container *transloco="let t">
      @if (value() != null) {
        <span class="r" [attr.aria-label]="t('rating.aria', { value: value(), count: count() })" role="img">
          <app-icon name="star" [size]="15" [fill]="true" class="star" />
          <strong>{{ value() | num: 1 }}</strong>
          @if (count() != null) { <span class="c">({{ count() }})</span> }
        </span>
      } @else {
        <span class="r new">{{ t('rating.new') }}</span>
      }
    </ng-container>
  `,
  styles: `
    .r { display: inline-flex; align-items: center; gap: 4px; font-size: 13px; color: var(--ink); }
    .star { color: var(--yellow-500); }
    strong { font-family: var(--font-display); font-weight: 800; }
    .c { color: var(--muted); }
    .new { color: var(--blue-600); font-weight: 600; }
  `,
})
export class Rating {
  readonly value = input<number | null | undefined>(null);
  readonly count = input<number | null | undefined>(null);
}

const STATUS_TONE: Record<string, string> = {
  ACTIVE: 'badge-success', FILLED: 'badge-info', EXPIRED: 'badge-muted', SUSPENDED: 'badge-danger', DELETED: 'badge-muted',
  PENDING: 'badge-warning', ACCEPTED: 'badge-success', REJECTED: 'badge-danger', WITHDRAWN: 'badge-muted', CLOSED: 'badge-muted',
  AGREED: 'badge-info', IN_PROGRESS: 'badge-info', COMPLETION_PENDING: 'badge-warning', COMPLETED: 'badge-success',
  CANCELLATION_PENDING: 'badge-warning', CANCELLED: 'badge-muted', SUCCESSFUL: 'badge-success', FAILED: 'badge-danger',
  REFUNDED: 'badge-muted', APPROVED: 'badge-success', INCOMPLETE: 'badge-warning',
};

/** Coloured status pill. `group` picks the translation namespace (jobStatus, applicationStatus…). */
@Component({
  selector: 'app-status',
  imports: [TranslocoDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span class="badge" [class]="'badge ' + tone()" *transloco="let t">{{ t(group() + '.' + value()) }}</span>`,
})
export class StatusBadge {
  readonly value = input.required<string>();
  readonly group = input.required<string>();
  protected readonly tone = computed(() => STATUS_TONE[this.value()] ?? 'badge-muted');
}

/** Photo card for a job listing: the uploaded photo, or the category's default photo. */
@Component({
  selector: 'app-job-card',
  imports: [RouterLink, TranslocoDirective, Icon, FcfaPipe, AgoPipe, Avatar],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <article class="job" *transloco="let t">
      <a class="media" [routerLink]="[link(), job().id]" tabindex="-1" aria-hidden="true">
        <img [src]="image()" alt="" loading="lazy" width="400" height="240" />
        <span class="cat"><app-icon [name]="meta().icon" [size]="14" /> {{ t('category.' + job().category) }}</span>
        @if (!job().photoUrls.length) { <span class="photo-note">{{ t('jobs.categoryPhoto') }}</span> }
      </a>
      <div class="body">
        <h3><a [routerLink]="[link(), job().id]">{{ job().title }}</a></h3>
        <p class="meta">
          <span><app-icon name="map-pin" [size]="15" /> {{ job().neighborhood }}</span>
          <span><app-icon name="clock" [size]="15" /> {{ job().createdAt | ago }}</span>
        </p>
        <div class="foot">
          <div>
            <span class="lbl">{{ t('jobs.budget') }}</span>
            <span class="amount">{{ job().budget | fcfa }}</span>
          </div>
          @if (job().applicationsCount != null) {
            <span class="apps" [attr.aria-label]="t('jobs.applicantsAria', { count: job().applicationsCount })">
              <app-icon name="users" [size]="15" /> {{ job().applicationsCount }}
            </span>
          }
        </div>
        <div class="client">
          <app-avatar [name]="job().customer.fullName" [size]="26" />
          <span>{{ job().customer.fullName }}</span>
        </div>
      </div>
    </article>
  `,
  styleUrl: './cards.css',
})
export class JobCard {
  readonly job = input.required<JobResponse>();
  /** Base path of the detail page ("/jobs" publicly, "/dashboard/provider/jobs" in the provider space). */
  readonly link = input('/jobs');
  protected readonly meta = computed(() => categoryMeta(this.job().category));
  protected readonly image = computed(() => jobImage(this.job()));
}

/**
 * Category photo card, in the style of the reference "Popular Categories" cards:
 * photo, dark gradient, icon and title at the bottom, "Get started" link.
 */
@Component({
  selector: 'app-category-card',
  imports: [RouterLink, TranslocoDirective, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a class="cat-card" [class.featured]="featured()" [routerLink]="link() ?? '/jobs'" [queryParams]="link() ? null : { category: category()!.code }" *transloco="let t">
      <img [src]="image() ?? category()!.image" alt="" loading="lazy" width="400" height="300" />
      <span class="shade"></span>
      <span class="txt">
        <span class="name"><app-icon [name]="icon() ?? category()!.icon" [size]="20" class="ic" /> {{ label() ?? t('category.' + category()!.code) }}</span>
        <span class="go">{{ t('home.getStarted') }} <app-icon name="arrow-right" [size]="13" /></span>
      </span>
    </a>
  `,
  styleUrl: './cards.css',
})
export class CategoryCard {
  readonly category = input<CategoryMeta | null>(null);
  readonly featured = input(false);
  /** overrides used by the "And more" card */
  readonly link = input<string | null>(null);
  readonly label = input<string | null>(null);
  readonly icon = input<string | null>(null);
  readonly image = input<string | null>(null);
}

/** Provider card for the "Discover providers" page. */
@Component({
  selector: 'app-provider-card',
  imports: [TranslocoDirective, Icon, Avatar, Rating],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <article class="prov" *transloco="let t">
      <div class="cover">
        <img [src]="cover()" alt="" loading="lazy" width="400" height="160" />
        @if (provider().available != null) {
          <span class="avail" [class.off]="!provider().available">
            <span class="dot"></span>{{ provider().available ? t('providers.available') : t('providers.unavailable') }}
          </span>
        }
      </div>
      <div class="pbody">
        <app-avatar class="pav" [name]="provider().fullName" [photo]="provider().profilePhoto" [size]="64" />
        <h3>{{ provider().fullName }}</h3>
        <p class="loc"><app-icon name="map-pin" [size]="14" /> {{ provider().neighborhood }}</p>
        @if (provider().averageRating !== undefined) { <app-rating [value]="provider().averageRating" [count]="provider().ratingsCount" /> }
        <ul class="skills" [attr.aria-label]="t('providers.skills')">
          @for (s of provider().skills; track s) { <li>{{ t('category.' + s) }}</li> }
        </ul>
        <div class="pfoot">
          @if (provider().completedMissions !== undefined) {
            <span><strong>{{ provider().completedMissions }}</strong> {{ t('providers.missionsDone') }}</span>
          } @else {
            <span>{{ t('providers.skillsCount', { count: provider().skills.length }) }}</span>
          }
          <button type="button" class="btn btn-outline btn-sm" (click)="viewProfile.emit()">{{ t('providers.viewProfile') }}</button>
        </div>
      </div>
    </article>
  `,
  styleUrl: './cards.css',
})
export class ProviderCard {
  readonly provider = input.required<ProviderSummary>();
  readonly viewProfile = output<void>();
  protected readonly cover = computed(() => categoryMeta((this.provider().skills[0] ?? 'OTHER') as never).image);
}
