import { DOCUMENT } from '@angular/common';
import { Injectable, inject, signal } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';

export type AppLang = 'fr' | 'en';
export const SUPPORTED_LANGS: readonly AppLang[] = ['fr', 'en'];
/** French is the default, as required by the requirements document (§05 Langue). */
export const DEFAULT_LANG: AppLang = 'fr';
const STORAGE_KEY = 'jfm.lang';

@Injectable({ providedIn: 'root' })
export class LanguageService {
  private readonly transloco = inject(TranslocoService);
  private readonly document = inject(DOCUMENT);

  readonly current = signal<AppLang>(DEFAULT_LANG);

  /** Locale used by Intl formatting (amounts, dates, relative time). */
  locale(): string {
    return this.current() === 'fr' ? 'fr-CM' : 'en-CM';
  }

  /** The stored choice, or French. Never throws, even when storage is blocked. */
  initialLang(): AppLang {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored === 'fr' || stored === 'en') return stored;
    } catch {
      /* storage unavailable: fall back to the default */
    }
    return DEFAULT_LANG;
  }

  use(lang: AppLang): void {
    this.current.set(lang);
    this.transloco.setActiveLang(lang);
    this.document.documentElement.lang = lang;
    try {
      localStorage.setItem(STORAGE_KEY, lang);
    } catch {
      /* the choice still applies for this visit */
    }
  }

  toggle(): void {
    this.use(this.current() === 'fr' ? 'en' : 'fr');
  }
}
