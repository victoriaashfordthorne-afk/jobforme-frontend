import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { TranslocoDirective } from '@jsverse/transloco';
import { Icon } from '../icon/icon';

/** Photographic empty state: photo, title, explanation and an optional action (projected). */
@Component({
  selector: 'app-empty-state',
  imports: [TranslocoDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="state" *transloco="let t">
      <img [src]="image()" alt="" width="240" height="180" loading="lazy" />
      <h3>{{ t(titleKey()) }}</h3>
      @if (messageKey()) { <p>{{ t(messageKey()!) }}</p> }
      <div class="actions"><ng-content /></div>
    </div>
  `,
  styleUrl: './states.css',
})
export class EmptyState {
  readonly titleKey = input.required<string>();
  readonly messageKey = input<string | null>(null);
  readonly image = input('/images/states/empty-search.jpg');
}

/** Error state with a retry button. */
@Component({
  selector: 'app-error-state',
  imports: [TranslocoDirective, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="state" role="alert" *transloco="let t">
      <img src="/images/states/error.jpg" alt="" width="240" height="180" loading="lazy" />
      <h3>{{ t('states.errorTitle') }}</h3>
      <p>{{ t(messageKey()) }}</p>
      <div class="actions">
        <button type="button" class="btn btn-primary" (click)="retry.emit()">
          <app-icon name="refresh" [size]="18" /> {{ t('actions.retry') }}
        </button>
      </div>
    </div>
  `,
  styleUrl: './states.css',
})
export class ErrorState {
  readonly messageKey = input('errors.network');
  readonly retry = output<void>();
}

/** Skeleton placeholders shaped like the content that will load. */
@Component({
  selector: 'app-skeleton',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'aria-hidden': 'true' },
  template: `
    @switch (variant()) {
      @case ('card') {
        @for (i of items(); track i) {
          <div class="sk-card">
            <div class="skeleton sk-img"></div>
            <div class="sk-body">
              <div class="skeleton sk-line w60"></div>
              <div class="skeleton sk-line w90"></div>
              <div class="skeleton sk-line w40"></div>
            </div>
          </div>
        }
      }
      @case ('row') {
        @for (i of items(); track i) {
          <div class="sk-row">
            <div class="skeleton sk-dot"></div>
            <div class="sk-body grow">
              <div class="skeleton sk-line w60"></div>
              <div class="skeleton sk-line w40"></div>
            </div>
          </div>
        }
      }
      @case ('stat') {
        @for (i of items(); track i) { <div class="skeleton sk-stat"></div> }
      }
      @default {
        <div class="skeleton sk-block"></div>
      }
    }
  `,
  styleUrl: './states.css',
})
export class Skeleton {
  readonly variant = input<'card' | 'row' | 'stat' | 'block'>('card');
  readonly count = input(3);
  protected items() {
    return Array.from({ length: this.count() }, (_, i) => i);
  }
}

/** Live region announcing loading to assistive technology while skeletons are shown. */
@Component({
  selector: 'app-loading-announcer',
  imports: [TranslocoDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span class="sr-only" role="status" *transloco="let t">{{ t('states.loading') }}</span>`,
})
export class LoadingAnnouncer {}
