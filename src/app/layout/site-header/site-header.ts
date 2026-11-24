import { ChangeDetectionStrategy, Component, HostListener, inject, signal } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { TranslocoDirective } from '@jsverse/transloco';
import { filter } from 'rxjs';
import { AuthStore } from '../../core/auth/auth.store';
import { SessionData } from '../../core/auth/session-data';
import { Icon } from '../../shared/icon/icon';
import { LangSwitch } from '../../shared/overlays/overlays';

/** Public site header, a faithful copy of the reference image's top bar. */
@Component({
  selector: 'app-site-header',
  imports: [RouterLink, RouterLinkActive, TranslocoDirective, Icon, LangSwitch],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './site-header.html',
  styleUrl: './site-header.css',
})
export class SiteHeader {
  protected readonly auth = inject(AuthStore);
  protected readonly session = inject(SessionData);
  protected readonly menuOpen = signal(false);
  protected readonly nav = [
    { path: '/', key: 'nav.home', exact: true },
    { path: '/jobs', key: 'nav.jobs', exact: false },
    { path: '/services', key: 'nav.services', exact: false },
    { path: '/freelancers', key: 'nav.freelancers', exact: false },
    { path: '/about', key: 'nav.about', exact: false },
    { path: '/contact', key: 'nav.contact', exact: false },
  ];

  constructor() {
    inject(Router).events.pipe(filter((e) => e instanceof NavigationEnd)).subscribe(() => this.menuOpen.set(false));
  }

  @HostListener('document:keydown.escape')
  protected closeMenu() {
    this.menuOpen.set(false);
  }
}
