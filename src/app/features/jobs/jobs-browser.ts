import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslocoDirective } from '@jsverse/transloco';
import { catchError, forkJoin, map, of } from 'rxjs';
import { ApplicationsApi, JobsApi, ProvidersApi } from '../../core/api/api';
import { AuthStore } from '../../core/auth/auth.store';
import { loadState } from '../../core/data/load-state';
import { JobCategory, JobResponse } from '../../core/models/api.models';
import { CATEGORIES, NEIGHBOURHOODS } from '../../core/models/categories';
import { toDate } from '../../core/ui/format.pipes';
import { JobCard } from '../../shared/cards/cards';
import { Icon } from '../../shared/icon/icon';
import { DataView, Pager, pageCount, pageSlice } from '../../shared/ui/ui';

const PAGE_SIZE = 9;
type Sort = 'recent' | 'budget_desc' | 'budget_asc' | 'nearby';

interface Filter { q: string; category: JobCategory | ''; neighborhood: string; min: number | null; max: number | null; sort: Sort }

/**
 * Job browser shared by the public "Jobs" page (2) and the provider's "Find jobs" page (24).
 * Data: GET /api/jobs (every ACTIVE job). The backend has no search parameters yet (contract B6),
 * so filtering, sorting and pagination happen here on the returned list.
 */
@Component({
  selector: 'app-jobs-browser',
  imports: [RouterLink, TranslocoDirective, Icon, JobCard, DataView, Pager],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './jobs-browser.html',
  styleUrl: './jobs-browser.css',
})
export class JobsBrowser {
  private readonly jobsApi = inject(JobsApi);
  private readonly appsApi = inject(ApplicationsApi);
  private readonly providersApi = inject(ProvidersApi);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  protected readonly auth = inject(AuthStore);

  /** 'public' on /jobs, 'provider' inside the provider space. */
  readonly context = input<'public' | 'provider'>('public');

  protected readonly categories = CATEGORIES;
  protected readonly neighbourhoods = NEIGHBOURHOODS;
  protected readonly filter = signal<Filter>({ q: '', category: '', neighborhood: '', min: null, max: null, sort: 'recent' });
  protected readonly qDraft = signal('');
  protected readonly page = signal(1);
  protected readonly filtersOpen = signal(false);

  protected readonly data = loadState(() => {
    const jobs$ = this.jobsApi.active();
    if (!this.auth.isProvider()) return jobs$.pipe(map((jobs) => ({ jobs, applied: new Set<number>(), area: '' })));
    return forkJoin({
      jobs: jobs$,
      apps: this.appsApi.mine().pipe(catchError(() => of([]))),
      profile: this.providersApi.mine().pipe(catchError(() => of(null))),
    }).pipe(map(({ jobs, apps, profile }) => ({
      jobs,
      applied: new Set(apps.filter((a) => a.status !== 'WITHDRAWN').map((a) => a.job.id)),
      area: profile?.neighborhood ?? '',
    })));
  }, { immediate: false });

  protected readonly results = computed<JobResponse[]>(() => {
    const d = this.data.data();
    if (!d) return [];
    const f = this.filter();
    const q = f.q.trim().toLowerCase();
    let list = d.jobs.filter((j) =>
      (!q || `${j.title} ${j.description} ${j.neighborhood}`.toLowerCase().includes(q)) &&
      (!f.category || j.category === f.category) &&
      (!f.neighborhood || j.neighborhood.toLowerCase() === f.neighborhood.toLowerCase()) &&
      (f.min == null || j.budget >= f.min) &&
      (f.max == null || j.budget <= f.max));
    const time = (j: JobResponse) => toDate(j.createdAt)?.getTime() ?? 0;
    list = [...list].sort((a, b) => {
      if (f.sort === 'budget_desc') return b.budget - a.budget;
      if (f.sort === 'budget_asc') return a.budget - b.budget;
      if (f.sort === 'nearby' && d.area) {
        const na = a.neighborhood.toLowerCase() === d.area.toLowerCase() ? 0 : 1;
        const nb = b.neighborhood.toLowerCase() === d.area.toLowerCase() ? 0 : 1;
        if (na !== nb) return na - nb;
      }
      return time(b) - time(a);
    });
    return list;
  });
  protected readonly pages = computed(() => pageCount(this.results().length, PAGE_SIZE));
  protected readonly visible = computed(() => pageSlice(this.results(), this.page(), PAGE_SIZE));
  protected readonly applied = computed(() => this.data.data()?.applied ?? new Set<number>());
  protected readonly area = computed(() => this.data.data()?.area ?? '');
  protected readonly activeCount = computed(() => {
    const f = this.filter();
    return [f.q, f.category, f.neighborhood, f.min, f.max].filter((v) => v != null && v !== '').length;
  });
  protected readonly detailBase = computed(() => (this.context() === 'provider' ? '/dashboard/provider/jobs' : '/jobs'));

  constructor() {
    this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe((p) => {
      const num = (k: string) => (p.get(k) ? Number(p.get(k)) : null);
      const defaultSort: Sort = this.context() === 'provider' ? 'nearby' : 'recent';
      this.filter.set({
        q: p.get('q') ?? '',
        category: (p.get('category') as JobCategory) ?? '',
        neighborhood: p.get('location') ?? '',
        min: num('min'),
        max: num('max'),
        sort: (p.get('sort') as Sort) ?? defaultSort,
      });
      this.qDraft.set(p.get('q') ?? '');
      this.page.set(Number(p.get('page') ?? 1) || 1);
      if (this.auth.isAuthenticated() && this.data.status() !== 'ready' && !this.started) {
        this.started = true;
        this.data.reload();
      }
    });
  }
  private started = false;

  protected update(patch: Record<string, string | number | null>) {
    const queryParams: Record<string, string | number | null> = { page: null, ...patch };
    for (const k of Object.keys(queryParams)) if (queryParams[k] === '') queryParams[k] = null;
    void this.router.navigate([], { relativeTo: this.route, queryParams, queryParamsHandling: 'merge' });
  }
  protected submitSearch(e: Event) {
    e.preventDefault();
    this.update({ q: this.qDraft().trim() });
  }
  protected budget(kind: 'min' | 'max', value: string) {
    this.update({ [kind]: value === '' ? null : Math.max(0, Number(value)) });
  }
  protected goTo(page: number) {
    void this.router.navigate([], { relativeTo: this.route, queryParams: { page: page === 1 ? null : page }, queryParamsHandling: 'merge' });
    document.getElementById('results-title')?.focus();
  }
  protected clearAll() {
    void this.router.navigate([], { relativeTo: this.route, queryParams: {} });
  }
}
