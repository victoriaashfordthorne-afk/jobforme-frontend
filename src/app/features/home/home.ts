import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { TranslocoDirective } from '@jsverse/transloco';
import { CATEGORIES, NEIGHBOURHOODS, categoryMeta } from '../../core/models/categories';
import { CategoryCard } from '../../shared/cards/cards';
import { Icon } from '../../shared/icon/icon';

/** Homepage: a faithful build of design-reference/image(8).png. */
@Component({
  selector: 'app-home',
  imports: [RouterLink, TranslocoDirective, Icon, CategoryCard],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './home.html',
  styleUrl: './home.css',
})
export class Home {
  private readonly router = inject(Router);
  protected readonly neighbourhoods = NEIGHBOURHOODS;
  protected readonly categoryCount = CATEGORIES.length;
  /** Five real categories plus "And more", matching the reference's six-card row. */
  protected readonly featured = (['IT_SERVICES', 'PAINTING', 'PLUMBING', 'CLEANING', 'MASONRY'] as const).map(categoryMeta);
  protected readonly q = signal('');
  protected readonly location = signal('');

  /** True facts about how the platform works (requirements §03), in place of the reference's invented figures. */
  protected readonly facts = [
    { icon: 'briefcase', valueKey: 'home.why.f1Value', labelKey: 'home.why.f1Label' },
    { icon: 'coins', valueKey: 'home.why.f2Value', labelKey: 'home.why.f2Label' },
    { icon: 'star', valueKey: 'home.why.f3Value', labelKey: 'home.why.f3Label' },
    { icon: 'message', valueKey: 'home.why.f4Value', labelKey: 'home.why.f4Label' },
  ];

  protected readonly features = [
    { icon: 'shield-check', titleKey: 'home.strip.t1', subKey: 'home.strip.s1' },
    { icon: 'users', titleKey: 'home.strip.t2', subKey: 'home.strip.s2' },
    { icon: 'zap', titleKey: 'home.strip.t3', subKey: 'home.strip.s3' },
    { icon: 'smartphone', titleKey: 'home.strip.t4', subKey: 'home.strip.s4' },
  ];

  protected search(event: Event) {
    event.preventDefault();
    const queryParams: Record<string, string> = {};
    if (this.q().trim()) queryParams['q'] = this.q().trim();
    if (this.location()) queryParams['location'] = this.location();
    void this.router.navigate(['/jobs'], { queryParams });
  }
}
