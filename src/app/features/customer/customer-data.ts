import { Injectable, inject } from '@angular/core';
import { Observable, catchError, forkJoin, map, of, switchMap } from 'rxjs';
import { ApplicationsApi, JobsApi } from '../../core/api/api';
import { JobApplicationResponse, JobResponse } from '../../core/models/api.models';
import { toDate } from '../../core/ui/format.pipes';

export interface CustomerSnapshot {
  jobs: JobResponse[];
  applications: JobApplicationResponse[];
}

/**
 * Loads the customer's jobs (GET /api/jobs/me) and the applications received on each of them
 * (GET /api/job-applications/jobs/{id}). Deleted jobs are skipped.
 */
@Injectable({ providedIn: 'root' })
export class CustomerData {
  private readonly jobsApi = inject(JobsApi);
  private readonly appsApi = inject(ApplicationsApi);

  snapshot(): Observable<CustomerSnapshot> {
    return this.jobsApi.mine().pipe(
      map((jobs) => jobs.filter((j) => j.status !== 'DELETED').sort((a, b) => time(b.createdAt) - time(a.createdAt))),
      switchMap((jobs) => {
        if (!jobs.length) return of({ jobs, applications: [] });
        return forkJoin(jobs.map((j) => this.appsApi.forJob(j.id).pipe(catchError(() => of([] as JobApplicationResponse[]))))).pipe(
          map((lists) => ({ jobs, applications: lists.flat().sort((a, b) => time(b.appliedAt) - time(a.appliedAt)) })),
        );
      }),
    );
  }
}

export function time(v: string | null | undefined): number {
  return toDate(v)?.getTime() ?? 0;
}
