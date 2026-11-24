import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { TranslocoDirective } from '@jsverse/transloco';
import { map } from 'rxjs';
import { Icon } from '../../shared/icon/icon';

/** 404 page. */
@Component({
  selector: 'app-not-found',
  imports: [RouterLink, TranslocoDirective, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="sys" *transloco="let t">
      <div class="container inner">
        <div class="txt">
          <p class="code">404</p>
          <h1>{{ t('system.notFoundTitle') }}</h1>
          <p>{{ t('system.notFoundText') }}</p>
          <div class="btns">
            <a routerLink="/" class="btn btn-primary"><app-icon name="home" [size]="18" /> {{ t('system.backHome') }}</a>
            <a routerLink="/jobs" class="btn btn-outline">{{ t('nav.jobs') }}</a>
          </div>
        </div>
        <img src="/images/states/not-found.jpg" alt="" width="640" height="480" />
      </div>
    </section>
  `,
  styleUrl: './system-pages.css',
})
export class NotFound {}

/** Shown when the API answers 401 to an authenticated call (see errorInterceptor). */
@Component({
  selector: 'app-session-expired',
  imports: [RouterLink, TranslocoDirective, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="sys" *transloco="let t">
      <div class="container inner">
        <div class="txt">
          <p class="code small"><app-icon name="clock" [size]="18" /> {{ t('system.sessionTag') }}</p>
          <h1>{{ t('system.sessionTitle') }}</h1>
          <p>{{ t('system.sessionText') }}</p>
          <div class="btns">
            <a routerLink="/login" [queryParams]="{ returnUrl: returnUrl() }" class="btn btn-primary">{{ t('system.signInAgain') }}</a>
            <a routerLink="/" class="btn btn-outline">{{ t('system.backHome') }}</a>
          </div>
        </div>
        <img src="/images/states/session-expired.jpg" alt="" width="640" height="480" />
      </div>
    </section>
  `,
  styleUrl: './system-pages.css',
})
export class SessionExpired {
  protected readonly returnUrl = toSignal(inject(ActivatedRoute).queryParamMap.pipe(map((p) => p.get('returnUrl') ?? '/')), { initialValue: '/' });
}
