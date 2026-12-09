import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { AbstractControl } from '@angular/forms';
import { TranslocoDirective } from '@jsverse/transloco';
import { LoadStatus } from '../../core/data/load-state';
import { Icon } from '../icon/icon';
import { EmptyState, ErrorState, LoadingAnnouncer, Skeleton } from '../states/states';

/** Title block used at the top of every dashboard page. Actions are projected. */
@Component({
  selector: 'app-page-header',
  imports: [TranslocoDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="ph" *transloco="let t">
      <div class="ph-txt">
        @if (eyebrowKey()) { <p class="eyebrow">{{ t(eyebrowKey()!) }}</p> }
        <h1>{{ title() ?? t(titleKey()!, params()) }}</h1>
        @if (subtitleKey()) { <p class="sub">{{ t(subtitleKey()!, params()) }}</p> }
      </div>
      <div class="ph-act"><ng-content /></div>
    </header>
  `,
  styles: `
    .ph { display: flex; flex-wrap: wrap; gap: 16px; align-items: flex-end; justify-content: space-between; margin-bottom: 22px; }
    .ph-txt { min-width: 0; }
    h1 { font-size: clamp(22px, 3vw, 30px); font-weight: 800; margin-top: 4px; overflow-wrap: anywhere; }
    .sub { color: var(--ink-soft); margin-top: 6px; max-width: 70ch; }
    .ph-act { display: flex; gap: 10px; flex-wrap: wrap; }
    .ph-act:empty { display: none; }
  `,
})
export class PageHeader {
  readonly titleKey = input<string | null>(null);
  /** Use instead of titleKey for user content (a job title, a name). */
  readonly title = input<string | null>(null);
  readonly subtitleKey = input<string | null>(null);
  readonly eyebrowKey = input<string | null>(null);
  readonly params = input<Record<string, unknown>>({});
}

/**
 * Loading / error / empty / content switch used by every list and panel, so the four
 * states look and behave the same on all pages.
 */
@Component({
  selector: 'app-data-view',
  imports: [Skeleton, EmptyState, ErrorState, LoadingAnnouncer],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @switch (status()) {
      @case ('loading') {
        <app-loading-announcer />
        @if (skeleton() === 'card') { <div class="grid-cards"><app-skeleton variant="card" [count]="count()" /></div> }
        @else if (skeleton() === 'stat') { <div class="dv-stats"><app-skeleton variant="stat" [count]="count()" /></div> }
        @else if (skeleton() === 'row') { <app-skeleton variant="row" [count]="count()" /> }
        @else { <app-skeleton variant="block" /> }
      }
      @case ('error') { <app-error-state [messageKey]="errorKey() ?? 'errors.network'" (retry)="retry.emit()" /> }
      @default {
        @if (empty()) {
          <app-empty-state [titleKey]="emptyTitleKey()" [messageKey]="emptyTextKey()" [image]="emptyImage()"><ng-content select="[empty]" /></app-empty-state>
        } @else {
          <ng-content />
        }
      }
    }
  `,
  styles: `:host { display: block; } .dv-stats { display: grid; gap: 14px; grid-template-columns: repeat(auto-fill, minmax(min(100%, 200px), 1fr)); }`,
})
export class DataView {
  readonly status = input.required<LoadStatus>();
  readonly errorKey = input<string | null | undefined>(null);
  readonly empty = input(false);
  readonly emptyTitleKey = input('states.emptyTitle');
  readonly emptyTextKey = input<string | null>(null);
  readonly emptyImage = input('/images/states/empty-search.jpg');
  readonly skeleton = input<'card' | 'row' | 'stat' | 'block'>('row');
  readonly count = input(4);
  readonly retry = output<void>();
}

/** Key figure tile. */
@Component({
  selector: 'app-stat',
  imports: [Icon, TranslocoDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="stat card" [class.accent]="accent()" *transloco="let t">
      <span class="ic"><app-icon [name]="icon()" [size]="22" /></span>
      <strong>{{ value() }}</strong>
      <span class="lbl">{{ t(labelKey()) }}</span>
      @if (hintKey()) { <span class="hint">{{ t(hintKey()!, hintParams()) }}</span> }
    </div>
  `,
  styles: `
    :host { display: block; }
    .stat { padding: 16px 18px; display: grid; gap: 2px; height: 100%; align-content: start; }
    .ic { width: 40px; height: 40px; border-radius: 12px; display: grid; place-items: center; background: var(--sky-50); color: var(--blue-600); }
    .accent .ic { background: var(--yellow-100); color: #8A6100; }
    strong { font-family: var(--font-display); font-weight: 800; font-size: 26px; color: var(--navy-700); line-height: 1.15; margin-top: 8px; overflow-wrap: anywhere; }
    .lbl { font-size: 13px; color: var(--ink-soft); }
    .hint { font-size: 12px; color: var(--muted); }
    @media (max-width: 599px) {
      .stat { padding: 14px; }
      .ic { width: 34px; height: 34px; border-radius: 10px; }
      strong { font-size: 21px; }
    }
  `,
})
export class Stat {
  readonly icon = input('chart');
  readonly value = input<string | number>('—');
  readonly labelKey = input.required<string>();
  readonly hintKey = input<string | null>(null);
  readonly hintParams = input<Record<string, unknown>>({});
  readonly accent = input(false);
}

/** First validation error of a control, translated. Shown once the field was touched. */
@Component({
  selector: 'app-field-error',
  imports: [TranslocoDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ng-container *transloco="let t">
      @if (control() && control()!.invalid && (control()!.touched || submitted())) {
        <span class="ferr" role="alert" [id]="id()">{{ t(message().key, message().params) }}</span>
      }
    </ng-container>
  `,
  styles: `.ferr { display: block; color: var(--danger); font-size: 12.5px; font-weight: 500; margin-top: 2px; }`,
})
export class FieldError {
  readonly control = input<AbstractControl | null>(null);
  readonly submitted = input(false);
  readonly id = input<string | null>(null);
  protected readonly message = computed(() => {
    const e = this.control()?.errors ?? {};
    if (e['required']) return { key: 'form.required', params: {} };
    if (e['email']) return { key: 'form.email', params: {} };
    if (e['minlength']) return { key: 'form.minLength', params: { n: e['minlength'].requiredLength } };
    if (e['maxlength']) return { key: 'form.maxLength', params: { n: e['maxlength'].requiredLength } };
    if (e['min']) return { key: 'form.min', params: { n: e['min'].min } };
    if (e['max']) return { key: 'form.max', params: { n: e['max'].max } };
    if (e['phone']) return { key: 'form.phone', params: {} };
    if (e['otp']) return { key: 'form.otp', params: {} };
    if (e['txId']) return { key: 'form.txId', params: {} };
    if (e['pattern']) return { key: 'form.pattern', params: {} };
    if (e['mismatch']) return { key: 'form.mismatch', params: {} };
    if (e['future']) return { key: 'form.future', params: {} };
    if (e['server']) return { key: e['server'], params: {} };
    return { key: 'form.invalid', params: {} };
  });
}

/** Client-side pagination for lists the backend returns unpaginated. */
@Component({
  selector: 'app-pager',
  imports: [Icon, TranslocoDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (pages() > 1) {
      <nav class="pager" *transloco="let t" [attr.aria-label]="t('pager.label')">
        <button type="button" class="icon-btn" [disabled]="page() <= 1" (click)="go.emit(page() - 1)" [attr.aria-label]="t('pager.prev')"><app-icon name="chevron-left" /></button>
        <span class="pg-info">{{ t('pager.info', { page: page(), pages: pages() }) }}</span>
        <button type="button" class="icon-btn" [disabled]="page() >= pages()" (click)="go.emit(page() + 1)" [attr.aria-label]="t('pager.next')"><app-icon name="chevron-right" /></button>
      </nav>
    }
  `,
  styles: `
    .pager { display: flex; justify-content: center; align-items: center; gap: 10px; margin-top: 22px; }
    .pg-info { font-weight: 600; color: var(--ink-soft); font-size: 14px; }
    .icon-btn { border: 1.5px solid var(--border); background: #fff; }
    .icon-btn[disabled] { opacity: .35; cursor: default; }
  `,
})
export class Pager {
  readonly page = input(1);
  readonly pages = input(1);
  readonly go = output<number>();
}

export function pageCount(total: number, size: number): number {
  return Math.max(1, Math.ceil(total / size));
}
export function pageSlice<T>(items: readonly T[], page: number, size: number): T[] {
  return items.slice((page - 1) * size, page * size);
}

export const UI = [PageHeader, DataView, Stat, FieldError, Pager] as const;
