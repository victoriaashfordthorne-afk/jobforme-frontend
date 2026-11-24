import { Pipe, PipeTransform, inject } from '@angular/core';
import { LanguageService } from '../i18n/language.service';

export type ApiDate = string | number[] | null | undefined;

/**
 * Backend dates are normally ISO strings ("2026-11-23T14:05:00"), but some error responses
 * serialise LocalDateTime as an array ([2026, 11, 23, 14, 5, 0, nanos]). Accept both.
 */
export function toDate(value: ApiDate): Date | null {
  if (value == null || value === '') return null;
  if (Array.isArray(value)) {
    const [y, mo = 1, d = 1, h = 0, mi = 0, s = 0] = value;
    return new Date(y, mo - 1, d, h, mi, s);
  }
  const d = new Date(value);
  return isNaN(d.getTime()) ? null : d;
}

/** 25000 → "25 000 FCFA" in French, "25,000 FCFA" in English. Impure so it follows language changes. */
@Pipe({ name: 'fcfa', pure: false })
export class FcfaPipe implements PipeTransform {
  private readonly lang = inject(LanguageService);
  transform(value: number | null | undefined): string {
    if (value == null) return '—';
    return `${new Intl.NumberFormat(this.lang.locale(), { maximumFractionDigits: 0 }).format(value)} FCFA`;
  }
}

/** Plain number formatted for the active language. */
@Pipe({ name: 'num', pure: false })
export class NumPipe implements PipeTransform {
  private readonly lang = inject(LanguageService);
  transform(value: number | null | undefined, digits = 0): string {
    if (value == null) return '—';
    return new Intl.NumberFormat(this.lang.locale(), { maximumFractionDigits: digits, minimumFractionDigits: digits }).format(value);
  }
}

/** API date → localised date ("23 nov. 2026" / "Nov 23, 2026"). */
@Pipe({ name: 'day', pure: false })
export class DayPipe implements PipeTransform {
  private readonly lang = inject(LanguageService);
  transform(value: ApiDate, withTime = false): string {
    const d = toDate(value);
    if (!d) return '—';
    const opts: Intl.DateTimeFormatOptions = withTime
      ? { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }
      : { day: 'numeric', month: 'short', year: 'numeric' };
    return new Intl.DateTimeFormat(this.lang.locale(), opts).format(d);
  }
}

/** API date → "il y a 3 heures" / "3 hours ago". */
@Pipe({ name: 'ago', pure: false })
export class AgoPipe implements PipeTransform {
  private readonly lang = inject(LanguageService);
  transform(value: ApiDate): string {
    const d = toDate(value);
    if (!d) return '—';
    const diffSec = Math.round((d.getTime() - Date.now()) / 1000);
    const rtf = new Intl.RelativeTimeFormat(this.lang.current(), { numeric: 'auto' });
    const abs = Math.abs(diffSec);
    if (abs < 60) return rtf.format(diffSec, 'second');
    if (abs < 3600) return rtf.format(Math.round(diffSec / 60), 'minute');
    if (abs < 86400) return rtf.format(Math.round(diffSec / 3600), 'hour');
    if (abs < 86400 * 30) return rtf.format(Math.round(diffSec / 86400), 'day');
    if (abs < 86400 * 365) return rtf.format(Math.round(diffSec / (86400 * 30)), 'month');
    return rtf.format(Math.round(diffSec / (86400 * 365)), 'year');
  }
}

export const FORMAT_PIPES = [FcfaPipe, NumPipe, DayPipe, AgoPipe] as const;
