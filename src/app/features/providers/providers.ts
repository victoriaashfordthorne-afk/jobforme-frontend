import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslocoDirective } from '@jsverse/transloco';
import { of } from 'rxjs';
import { ProvidersApi } from '../../core/api/api';
import { AuthStore } from '../../core/auth/auth.store';
import { loadState } from '../../core/data/load-state';
import { ProviderSummary } from '../../core/models/api.models';
import { CATEGORIES, NEIGHBOURHOODS } from '../../core/models/categories';
import { ProviderCard } from '../../shared/cards/cards';
import { Icon } from '../../shared/icon/icon';
import { EmptyState } from '../../shared/states/states';
import { DataView, Pager, pageCount, pageSlice } from '../../shared/ui/ui';

const PAGE_SIZE = 12;

/** Page 5 — discover providers. Data: GET /api/provider-profiles (ProviderSummaryDto, phone never included). */
@Component({
  selector: 'app-providers',
  imports: [RouterLink, TranslocoDirective, Icon, ProviderCard, EmptyState, DataView, Pager],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './providers.html',
  styleUrl: './providers.css',
})
export class Providers {
  private readonly api = inject(ProvidersApi);
  private readonly router = inject(Router);
  protected readonly auth = inject(AuthStore);
  protected readonly list = loadState<ProviderSummary[]>(() => (this.auth.isAuthenticated() ? this.api.list() : of([])));
  protected readonly categories = CATEGORIES;
  protected readonly neighbourhoods = NEIGHBOURHOODS;

  protected readonly q = signal('');
  protected readonly skill = signal('');
  protected readonly area = signal('');
  protected readonly sort = signal<'name' | 'area'>('name');
  protected readonly page = signal(1);

  protected readonly filtered = computed(() => {
    const q = this.q().trim().toLowerCase();
    const out = (this.list.data() ?? []).filter((p) =>
      (!q || p.fullName.toLowerCase().includes(q)) &&
      (!this.skill() || p.skills.includes(this.skill())) &&
      (!this.area() || p.neighborhood.toLowerCase() === this.area().toLowerCase()));
    return [...out].sort((a, b) => this.sort() === 'area'
      ? a.neighborhood.localeCompare(b.neighborhood) || a.fullName.localeCompare(b.fullName)
      : a.fullName.localeCompare(b.fullName));
  });
  protected readonly pages = computed(() => pageCount(this.filtered().length, PAGE_SIZE));
  protected readonly visible = computed(() => pageSlice(this.filtered(), this.page(), PAGE_SIZE));
  protected readonly hasFilters = computed(() => !!(this.q() || this.skill() || this.area()));

  constructor() {
    inject(ActivatedRoute).queryParamMap.pipe(takeUntilDestroyed()).subscribe((p) => this.skill.set(p.get('skill') ?? ''));
  }

  protected set(field: 'q' | 'skill' | 'area', value: string) {
    this[field].set(value);
    this.page.set(1);
  }
  protected reset() {
    this.q.set(''); this.skill.set(''); this.area.set(''); this.page.set(1);
  }
  protected open(p: ProviderSummary) {
    void this.router.navigate(['/freelancers', p.id]);
  }
}
