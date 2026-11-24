import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';
import { TranslocoDirective } from '@jsverse/transloco';
import { Icon } from '../shared/icon/icon';
import { SiteFooter } from './site-footer/site-footer';
import { SiteHeader } from './site-header/site-header';

/** Shell for public pages: header, content, footer and the "Need help?" shortcut. */
@Component({
  selector: 'app-public-layout',
  imports: [RouterOutlet, RouterLink, TranslocoDirective, SiteHeader, SiteFooter, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ng-container *transloco="let t">
      <a class="skip-link" href="#main">{{ t('a11y.skip') }}</a>
      <app-site-header />
      <main id="main" tabindex="-1"><router-outlet /></main>
      <app-site-footer />
      <a routerLink="/contact" class="help" [attr.aria-label]="t('help.aria')">
        <span class="bubble"><app-icon name="message" [size]="22" /></span>
        <span class="txt"><strong>{{ t('help.title') }}</strong><small>{{ t('help.sub') }}</small></span>
      </a>
    </ng-container>
  `,
  styles: `
    main:focus { outline: none; }
    /* Phones: a floating button would always cover some content, and Contact is in the menu and footer. */
    .help { display: none; }
    @media (min-width: 640px) { .help { display: flex; } }
    .help {
      position: fixed; right: 16px; bottom: 16px; z-index: 50; align-items: center; gap: 10px;
      background: #fff; border-radius: 999px; padding: 6px 16px 6px 6px; box-shadow: var(--shadow-lg); color: var(--navy-700);
    }
    .help:hover { text-decoration: none; transform: translateY(-2px); }
    .bubble { width: 44px; height: 44px; border-radius: 50%; display: grid; place-items: center; color: #fff; background: linear-gradient(135deg, #3764F2, #001AF4); }
    .txt { display: none; line-height: 1.15; }
    .txt strong { display: block; font-family: var(--font-display); font-size: 14px; }
    .txt small { font-size: 11.5px; color: var(--muted); }
    @media (min-width: 640px) { .txt { display: block; } }
  `,
})
export class PublicLayout {}
