import { ChangeDetectionStrategy, Component, HostListener, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { TranslocoDirective } from '@jsverse/transloco';
import { filter, map } from 'rxjs';
import { AuthStore } from '../../core/auth/auth.store';
import { SessionData } from '../../core/auth/session-data';
import { ConfirmService } from '../../core/ui/confirm.service';
import { Avatar } from '../../shared/cards/cards';
import { Icon } from '../../shared/icon/icon';
import { LangSwitch } from '../../shared/overlays/overlays';

export type Space = 'customer' | 'provider' | 'admin' | 'account';
interface NavItem { path: string; key: string; icon: string; exact?: boolean }

const CUSTOMER_NAV: NavItem[] = [
  { path: '/dashboard/client', key: 'nav.c.overview', icon: 'home', exact: true },
  { path: '/dashboard/client/jobs/new', key: 'nav.c.post', icon: 'plus' },
  { path: '/dashboard/client/jobs', key: 'nav.c.jobs', icon: 'briefcase', exact: true },
  { path: '/dashboard/client/applications', key: 'nav.c.applications', icon: 'users' },
  { path: '/dashboard/client/missions', key: 'nav.c.missions', icon: 'handshake' },
  { path: '/dashboard/client/payments', key: 'nav.c.payments', icon: 'wallet' },
  { path: '/dashboard/client/profile', key: 'nav.c.profile', icon: 'user' },
];
const PROVIDER_NAV: NavItem[] = [
  { path: '/dashboard/provider', key: 'nav.p.overview', icon: 'home', exact: true },
  { path: '/dashboard/provider/jobs', key: 'nav.p.jobs', icon: 'search' },
  { path: '/dashboard/provider/applications', key: 'nav.p.applications', icon: 'send' },
  { path: '/dashboard/provider/missions', key: 'nav.p.missions', icon: 'handshake' },
  { path: '/dashboard/provider/credits', key: 'nav.p.credits', icon: 'coins' },
  { path: '/dashboard/provider/reviews', key: 'nav.p.reviews', icon: 'star' },
  { path: '/dashboard/provider/profile', key: 'nav.p.profile', icon: 'user' },
];
const PROVIDER_ONBOARDING_NAV: NavItem[] = [
  { path: '/dashboard/provider/profile', key: 'nav.p.become', icon: 'wrench' },
];
const ADMIN_NAV: NavItem[] = [
  { path: '/admin', key: 'nav.a.overview', icon: 'chart', exact: true },
  { path: '/admin/statistics', key: 'nav.a.statistics', icon: 'trending-up' },
  { path: '/admin/users', key: 'nav.a.users', icon: 'users' },
  { path: '/admin/providers', key: 'nav.a.providers', icon: 'badge-check' },
  { path: '/admin/jobs', key: 'nav.a.jobs', icon: 'briefcase' },
  { path: '/admin/missions', key: 'nav.a.missions', icon: 'handshake' },
  { path: '/admin/payments', key: 'nav.a.payments', icon: 'credit-card' },
  { path: '/admin/refunds', key: 'nav.a.refunds', icon: 'refresh' },
  { path: '/admin/packages', key: 'nav.a.packages', icon: 'coins' },
  { path: '/admin/credit-adjustments', key: 'nav.a.adjustments', icon: 'settings' },
  { path: '/admin/notifications', key: 'nav.a.notifications', icon: 'bell' },
  { path: '/admin/audit-logs', key: 'nav.a.audit', icon: 'file-text' },
  { path: '/admin/settings', key: 'nav.a.settings', icon: 'layers' },
  { path: '/admin/profile', key: 'nav.a.profile', icon: 'user' },
];

@Component({
  selector: 'app-dashboard-layout',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, TranslocoDirective, Icon, LangSwitch, Avatar],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './dashboard-layout.html',
  styleUrl: './dashboard-layout.css',
})
export class DashboardLayout {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly confirm = inject(ConfirmService);
  protected readonly auth = inject(AuthStore);
  protected readonly session = inject(SessionData);

  protected readonly space = toSignal(this.route.data.pipe(map((d) => (d['space'] as Space) ?? 'account')), { initialValue: 'account' as Space });
  protected readonly sidebarOpen = signal(false);

  /** Items of the space being viewed. */
  protected readonly nav = computed<NavItem[]>(() => {
    switch (this.space()) {
      case 'customer': return CUSTOMER_NAV;
      case 'provider': return this.auth.isProvider() ? PROVIDER_NAV : PROVIDER_ONBOARDING_NAV;
      case 'admin': return ADMIN_NAV;
      default: return [];
    }
  });

  /** Links to the user's other spaces. */
  protected readonly spaces = computed(() => {
    const out: { space: Space; path: string; icon: string }[] = [];
    if (this.auth.isCustomer()) out.push({ space: 'customer', path: '/dashboard/client', icon: 'briefcase' });
    out.push({ space: 'provider', path: '/dashboard/provider', icon: 'wrench' });
    if (this.auth.isAdmin()) out.push({ space: 'admin', path: '/admin', icon: 'chart' });
    return out.filter((s) => s.space !== this.space());
  });

  protected readonly roleKey = computed(() =>
    this.auth.isAdmin() ? 'role.ADMIN' : this.auth.isProvider() ? 'role.SERVICE_PROVIDER' : 'role.CUSTOMER');

  constructor() {
    this.router.events.pipe(filter((e) => e instanceof NavigationEnd)).subscribe(() => this.sidebarOpen.set(false));
  }

  @HostListener('document:keydown.escape')
  protected closeSidebar() {
    this.sidebarOpen.set(false);
  }

  protected async logout() {
    const r = await this.confirm.ask({ titleKey: 'shell.logoutTitle', messageKey: 'shell.logoutText', confirmKey: 'shell.logout' });
    if (!r.confirmed) return;
    this.auth.signOut();
    void this.router.navigateByUrl('/');
  }
}
