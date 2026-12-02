import { provideHttpClient, withFetch, withInterceptors } from '@angular/common/http';
import { ApplicationConfig, inject, isDevMode, provideAppInitializer, provideBrowserGlobalErrorListeners } from '@angular/core';
import { TitleStrategy, provideRouter, withComponentInputBinding, withInMemoryScrolling } from '@angular/router';
import { TranslocoService, provideTransloco } from '@jsverse/transloco';
import { provideTranslocoMessageformat } from '@jsverse/transloco-messageformat';
import { firstValueFrom } from 'rxjs';
import { routes } from './app.routes';
import { AuthStore } from './core/auth/auth.store';
import { APP_CONFIG, appConfigValue } from './core/config/app-config';
import { authInterceptor } from './core/http/auth.interceptor';
import { errorInterceptor } from './core/http/error.interceptor';
import { DEFAULT_LANG, LanguageService, SUPPORTED_LANGS } from './core/i18n/language.service';
import { TranslocoHttpLoader } from './core/i18n/transloco-loader';
import { TranslatedTitleStrategy } from './core/i18n/translated-title.strategy';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    { provide: APP_CONFIG, useValue: appConfigValue },
    provideRouter(
      routes,
      withComponentInputBinding(),
      withInMemoryScrolling({ scrollPositionRestoration: 'top', anchorScrolling: 'enabled' }),
    ),
    { provide: TitleStrategy, useClass: TranslatedTitleStrategy },
    provideHttpClient(withFetch(), withInterceptors([authInterceptor, errorInterceptor])),
    provideTransloco({
      config: {
        availableLangs: [...SUPPORTED_LANGS],
        defaultLang: DEFAULT_LANG,
        fallbackLang: DEFAULT_LANG,
        reRenderOnLangChange: true,
        prodMode: !isDevMode(),
        missingHandler: { useFallbackTranslation: true, logMissingKey: isDevMode() },
      },
      loader: TranslocoHttpLoader,
    }),
    // ICU MessageFormat: correct plurals in both languages ("1 crédit" / "3 crédits").
    // The plural locale follows the active language automatically (onLangChanged).
    provideTranslocoMessageformat({ locales: DEFAULT_LANG }),
    // Load the chosen language before the first render so the page never shows raw keys.
    provideAppInitializer(() => {
      const lang = inject(LanguageService);
      const transloco = inject(TranslocoService);
      const initial = lang.initialLang();
      lang.use(initial);
      return firstValueFrom(transloco.load(initial));
    }),
    // A restored session keeps the roles it was saved with. Re-read them from the backend
    // (GET /api/users/me, roles from the database) so navigation and guards use the current
    // roles, e.g. after an account was made administrator. Never blocks start-up.
    provideAppInitializer(() => {
      const auth = inject(AuthStore);
      if (auth.isAuthenticated()) auth.refresh().subscribe({ error: () => undefined });
    }),
  ],
};
