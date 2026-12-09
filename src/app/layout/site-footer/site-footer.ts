import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoDirective } from '@jsverse/transloco';
import { CATEGORIES } from '../../core/models/categories';
import { Icon } from '../../shared/icon/icon';
import { LangSwitch } from '../../shared/overlays/overlays';

@Component({
  selector: 'app-site-footer',
  imports: [RouterLink, TranslocoDirective, Icon, LangSwitch],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <footer class="ftr" *transloco="let t">
      <div class="container grid4">
        <div class="about">
          <img src="/images/brand/jobforme-logo-white.png" alt="JobForMe" width="200" height="56" />
          <p>{{ t('footer.tagline') }}</p>
          <app-lang-switch dark />
        </div>
        <nav [attr.aria-label]="t('footer.platform')">
          <h2>{{ t('footer.platform') }}</h2>
          <a routerLink="/jobs">{{ t('nav.jobs') }}</a>
          <a routerLink="/services">{{ t('nav.services') }}</a>
          <a routerLink="/freelancers">{{ t('nav.freelancers') }}</a>
          <a routerLink="/how-it-works">{{ t('footer.howItWorks') }}</a>
        </nav>
        <nav [attr.aria-label]="t('footer.popular')">
          <h2>{{ t('footer.popular') }}</h2>
          @for (c of popular; track c.code) {
            <a routerLink="/jobs" [queryParams]="{ category: c.code }">{{ t('category.' + c.code) }}</a>
          }
        </nav>
        <nav [attr.aria-label]="t('footer.company')">
          <h2>{{ t('footer.company') }}</h2>
          <a routerLink="/about">{{ t('nav.about') }}</a>
          <a routerLink="/contact">{{ t('nav.contact') }}</a>
          <a routerLink="/login">{{ t('nav.login') }}</a>
          <a routerLink="/register">{{ t('footer.createAccount') }}</a>
        </nav>
      </div>
      <div class="container legal">
        <span>© 2026 Mbemnova. {{ t('footer.product') }}</span>
        <span class="pay"><app-icon name="smartphone" [size]="16" /> {{ t('footer.payments') }}</span>
      </div>
    </footer>
  `,
  styles: `
    .ftr { background: linear-gradient(180deg, var(--navy-800), var(--navy-950)); color: rgba(255,255,255,.82); padding-top: 48px; }
    .grid4 { display: grid; gap: 32px; grid-template-columns: 1fr; }
    @media (min-width: 640px) { .grid4 { grid-template-columns: 1fr 1fr; } }
    @media (min-width: 992px) { .grid4 { grid-template-columns: 1.6fr 1fr 1fr 1fr; } }
    .about { display: grid; gap: 14px; justify-items: start; }
    .about img { width: 190px; height: auto; }
    .about p { max-width: 36ch; font-size: 14px; }
    nav { display: grid; gap: 2px; align-content: start; }
    h2 { color: #fff; font-size: 14px; text-transform: uppercase; letter-spacing: .06em; margin-bottom: 6px; }
    /* Vertical padding gives each link a finger-sized target without changing the look. */
    nav a { color: rgba(255,255,255,.82); font-size: 14px; width: fit-content; padding-block: 5px; }
    nav a:hover { color: var(--yellow-500); }
    .legal { display: flex; flex-wrap: wrap; gap: 12px; justify-content: space-between; border-top: 1px solid rgba(255,255,255,.12); margin-top: 40px; padding-block: 18px; font-size: 13px; }
    .pay { display: inline-flex; align-items: center; gap: 6px; }
  `,
})
export class SiteFooter {
  protected readonly popular = CATEGORIES.slice(0, 6);
}
