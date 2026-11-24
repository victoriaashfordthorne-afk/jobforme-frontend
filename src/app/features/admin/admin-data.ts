import { Injectable, inject } from '@angular/core';
import { Observable, catchError, forkJoin, map, of } from 'rxjs';
import { AdminApi } from '../../core/api/api';
import { JobResponse, JobStatus } from '../../core/models/api.models';

const JOB_STATUSES: JobStatus[] = ['ACTIVE', 'FILLED', 'SUSPENDED', 'EXPIRED', 'DELETED'];

/** Aggregates the admin list endpoints that several pages share. */
@Injectable({ providedIn: 'root' })
export class AdminData {
  private readonly api = inject(AdminApi);

  /** Every job, grouped by status (GET /api/admin/jobs/status/{status} for each status). */
  allJobs(): Observable<JobResponse[]> {
    return forkJoin(JOB_STATUSES.map((s) => this.api.jobsByStatus(s).pipe(catchError(() => of([] as JobResponse[]))))).pipe(
      map((lists) => lists.flat()),
    );
  }
}

/** CSV with a UTF-8 BOM so Excel opens accents correctly. */
export function downloadCsv(filename: string, header: string[], rows: (string | number | null | undefined)[][]) {
  const esc = (v: string | number | null | undefined) => {
    const s = v == null ? '' : String(v);
    return /[";\n,]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = '﻿' + [header, ...rows].map((r) => r.map(esc).join(';')).join('\r\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
