import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoDirective } from '@jsverse/transloco';
import { JobsBrowser } from './jobs-browser';

/** Page 2 — public "Jobs" page. */
@Component({
  selector: 'app-jobs-list',
  imports: [RouterLink, TranslocoDirective, JobsBrowser],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ng-container *transloco="let t">
      <section class="page-hero">
        <div class="container">
          <nav class="breadcrumb" [attr.aria-label]="t('a11y.breadcrumb')"><a routerLink="/">{{ t('nav.home') }}</a> / <span>{{ t('nav.jobs') }}</span></nav>
          <h1>{{ t('jobs.title') }} <em>{{ t('jobs.titleAccent') }}</em></h1>
          <p>{{ t('jobs.lead') }}</p>
        </div>
      </section>
      <div class="container page-pad"><app-jobs-browser context="public" /></div>
    </ng-container>
  `,
  styles: `.page-pad { padding-bottom: 64px; }`,
})
export class JobsList {}

/** Page 24 — provider space "Find jobs". */
@Component({
  selector: 'app-provider-jobs',
  imports: [TranslocoDirective, JobsBrowser],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ng-container *transloco="let t">
      <header class="ph">
        <p class="eyebrow">{{ t('shell.space.provider') }}</p>
        <h1>{{ t('pjobs.title') }}</h1>
        <p class="muted">{{ t('pjobs.sub') }}</p>
      </header>
      <app-jobs-browser context="provider" />
    </ng-container>
  `,
  styles: `.ph { margin-bottom: 18px; } h1 { font-size: clamp(22px, 3vw, 30px); font-weight: 800; margin-top: 4px; } .muted { margin-top: 6px; }`,
})
export class ProviderJobs {}
