import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco';
import { catchError, forkJoin, map, of } from 'rxjs';
import { JobsApi, ProvidersApi } from '../../core/api/api';
import { AuthStore } from '../../core/auth/auth.store';
import { loadState } from '../../core/data/load-state';
import { CATEGORIES } from '../../core/models/categories';
import { Icon } from '../../shared/icon/icon';
import { EmptyState } from '../../shared/states/states';

type Counts = Record<string, { activeJobs: number; providers: number }>;

/**
 * Page 4 — services and the 12 categories. Live counts (active jobs and providers per
 * category) come from GET /api/jobs and GET /api/provider-profiles, which require sign-in;
 * visitors see the catalogue without figures.
 */
@Component({
  selector: 'app-services',
  imports: [RouterLink, TranslocoDirective, Icon, EmptyState],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './services.html',
  styleUrl: './services.css',
})
export class Services {
  private readonly transloco = inject(TranslocoService);
  private readonly jobsApi = inject(JobsApi);
  private readonly providersApi = inject(ProvidersApi);
  protected readonly auth = inject(AuthStore);

  protected readonly counts = loadState<Counts | null>(() => {
    if (!this.auth.isAuthenticated()) return of(null);
    return forkJoin({
      jobs: this.jobsApi.active().pipe(catchError(() => of([]))),
      providers: this.providersApi.list().pipe(catchError(() => of([]))),
    }).pipe(map(({ jobs, providers }) => {
      const out: Counts = {};
      for (const c of CATEGORIES) {
        out[c.code] = {
          activeJobs: jobs.filter((j) => j.category === c.code).length,
          providers: providers.filter((p) => p.skills.includes(c.code)).length,
        };
      }
      return out;
    }));
  });
  protected readonly query = signal('');

  protected readonly filtered = computed(() => {
    const q = this.query().trim().toLowerCase();
    if (!q) return CATEGORIES;
    return CATEGORIES.filter((c) =>
      `${this.transloco.translate('category.' + c.code)} ${this.transloco.translate('services.desc.' + c.code)}`.toLowerCase().includes(q));
  });

  protected readonly clientSteps = ['how.c1', 'how.c2', 'how.c3', 'how.c4'];
  protected readonly providerSteps = ['how.p1', 'how.p2', 'how.p3', 'how.p4'];
}
