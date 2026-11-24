import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { FormControl } from '@angular/forms';
import { Router, UrlTree, provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { Observable, firstValueFrom } from 'rxjs';
import { authGuard, guestGuard, providerOnly } from './auth/role.guard';
import { AuthStore } from './auth/auth.store';
import { APP_CONFIG, appConfigValue } from './config/app-config';
import { normalisePhone, notPastDate, otpValidator, phoneValidator, requiredText } from './forms/validators';
import { keyForApiMessage } from './http/api-messages';
import { authInterceptor } from './http/auth.interceptor';
import { AppError, errorInterceptor } from './http/error.interceptor';
import { LanguageService } from './i18n/language.service';
import { AuthenticationResponse, RoleName } from './models/api.models';
import { CATEGORIES, categoryMeta, jobImage } from './models/categories';
import { ConfirmService } from './ui/confirm.service';
import { FcfaPipe, toDate } from './ui/format.pipes';

function setup() {
  TestBed.configureTestingModule({
    imports: [TranslocoTestingModule.forRoot({ langs: { fr: {}, en: {} }, translocoConfig: { availableLangs: ['fr', 'en'], defaultLang: 'fr' } })],
    providers: [
      // Catch-all so navigations triggered by the interceptor (e.g. /session-expired) resolve.
      provideRouter([{ path: '**', children: [] }]),
      { provide: APP_CONFIG, useValue: appConfigValue },
      provideHttpClient(withInterceptors([authInterceptor, errorInterceptor])),
      provideHttpClientTesting(),
    ],
  });
}

function session(roles: RoleName[], expiresIn = 60_000): AuthenticationResponse {
  return { accessToken: 'jwt-token', tokenType: 'Bearer', expiresIn, userId: 7, fullName: 'Aïcha Ngono', phoneNumber: '+237690000101', email: 'a@b.cm', roles };
}

describe('categories', () => {
  it('covers the 12 backend JobCategory values', () => {
    expect(CATEGORIES.map((c) => c.code)).toEqual([
      'CLEANING', 'PLUMBING', 'ELECTRICITY', 'PAINTING', 'MASONRY', 'DELIVERY',
      'BABYSITTING', 'GARDENING', 'MECHANICS', 'IT_SERVICES', 'SEWING', 'OTHER',
    ]);
  });
  it('uses the uploaded job photo first, then the category default', () => {
    expect(jobImage({ category: 'PLUMBING', photoUrls: ['https://cdn/x.webp'] })).toBe('https://cdn/x.webp');
    expect(jobImage({ category: 'PLUMBING', photoUrls: [] })).toBe('/images/categories/plumbing.jpg');
    expect(categoryMeta('IT_SERVICES').image).toBe('/images/categories/it-services.jpg');
  });
});

describe('backend message translation', () => {
  it('maps known backend messages to translation keys', () => {
    expect(keyForApiMessage('Invalid email or password.')).toBe('apiErr.badCredentials');
    expect(keyForApiMessage('Insufficient credits to apply for this job.')).toBe('apiErr.noCredits');
    expect(keyForApiMessage('Mission not found with ID: 42')).toBe('apiErr.missionNotFound');
  });
  it('returns null for unknown or empty messages', () => {
    expect(keyForApiMessage('Something new')).toBeNull();
    expect(keyForApiMessage(undefined)).toBeNull();
  });
});

describe('validators and parsing', () => {
  it('normalises Cameroonian numbers to E.164', () => {
    expect(normalisePhone('6 90 12 34 56')).toBe('+237690123456');
    expect(normalisePhone('237690123456')).toBe('+237690123456');
    expect(normalisePhone('00237690123456')).toBe('+237690123456');
    expect(normalisePhone('+237 690 12 34 56')).toBe('+237690123456');
  });
  it('validates phone numbers and OTP codes like the backend DTOs', () => {
    expect(phoneValidator(new FormControl('+237 690 12 34 56'))).toBeNull();
    expect(phoneValidator(new FormControl('12'))).toEqual({ phone: true });
    expect(otpValidator(new FormControl('123456'))).toBeNull();
    expect(otpValidator(new FormControl('12345a'))).toEqual({ otp: true });
  });
  it('treats blank text as missing', () => {
    expect(requiredText(new FormControl('   '))).toEqual({ required: true });
    expect(requiredText(new FormControl(null))).toEqual({ required: true });
    expect(requiredText(new FormControl('Dix crédits'))).toBeNull();
  });
  it('rejects dates in the past', () => {
    expect(notPastDate(new FormControl('2000-01-01'))).toEqual({ future: true });
    expect(notPastDate(new FormControl('2999-01-01'))).toBeNull();
  });
  it('reads backend dates as ISO strings or number arrays', () => {
    expect(toDate('2026-11-23T17:31:08.603665')?.getFullYear()).toBe(2026);
    const d = toDate([2026, 11, 23, 17, 19, 37, 194873600]);
    expect(d?.getMonth()).toBe(10);
    expect(d?.getHours()).toBe(17);
    expect(toDate(null)).toBeNull();
  });
});

describe('FcfaPipe and LanguageService', () => {
  beforeEach(setup);
  it('formats whole FCFA amounts for the active language', () => {
    TestBed.runInInjectionContext(() => {
      const lang = TestBed.inject(LanguageService);
      const pipe = new FcfaPipe();
      lang.current.set('en');
      expect(pipe.transform(25000)).toBe('25,000 FCFA');
      lang.current.set('fr');
      expect(pipe.transform(25000).replace(/\s/g, ' ')).toBe('25 000 FCFA');
    });
  });
  it('defaults to French and remembers the choice', () => {
    localStorage.removeItem('jfm.lang');
    const lang = TestBed.inject(LanguageService);
    expect(lang.initialLang()).toBe('fr');
    lang.use('en');
    expect(document.documentElement.lang).toBe('en');
    expect(lang.initialLang()).toBe('en');
    lang.use('fr');
  });
});

describe('AuthStore and guards', () => {
  beforeEach(() => { setup(); sessionStorage.clear(); });

  it('routes each role to its own dashboard', () => {
    const store = TestBed.inject(AuthStore);
    store.signIn(session(['CUSTOMER']));
    expect(store.homeUrl()).toBe('/dashboard/client');
    store.signIn(session(['CUSTOMER', 'SERVICE_PROVIDER']));
    expect(store.homeUrl()).toBe('/dashboard/provider');
    store.signIn(session(['CUSTOMER', 'ADMIN']));
    expect(store.homeUrl()).toBe('/admin');
    store.signOut();
    expect(store.isAuthenticated()).toBe(false);
  });

  it('treats an expired session as signed out', () => {
    const store = TestBed.inject(AuthStore);
    store.signIn(session(['CUSTOMER'], -1));
    expect(store.isAuthenticated()).toBe(false);
  });

  it('sends signed-out users to the login page with a return URL', () => {
    const result = TestBed.runInInjectionContext(() => authGuard('ADMIN')({} as never, [{ path: 'admin' } as never]));
    expect(TestBed.inject(Router).serializeUrl(result as UrlTree)).toBe('/login?returnUrl=%2Fadmin');
  });

  it('keeps customers out of the admin space and lets admins in', () => {
    const store = TestBed.inject(AuthStore);
    store.signIn(session(['CUSTOMER']));
    const denied = TestBed.runInInjectionContext(() => authGuard('ADMIN')({} as never, []));
    expect(TestBed.inject(Router).serializeUrl(denied as UrlTree)).toBe('/dashboard/client');
    store.signIn(session(['ADMIN']));
    expect(TestBed.runInInjectionContext(() => authGuard('ADMIN')({} as never, []))).toBe(true);
  });

  it('redirects signed-in users away from login and registration', () => {
    TestBed.inject(AuthStore).signIn(session(['CUSTOMER']));
    const r = TestBed.runInInjectionContext(() => guestGuard({} as never, []));
    expect(TestBed.inject(Router).serializeUrl(r as UrlTree)).toBe('/dashboard/client');
  });

  it('re-checks stale roles with the backend before refusing provider pages', async () => {
    const store = TestBed.inject(AuthStore);
    const ctrl = TestBed.inject(HttpTestingController);
    store.signIn(session(['CUSTOMER'])); // stored before the provider profile was activated
    const result = TestBed.runInInjectionContext(() => providerOnly({} as never, [])) as Observable<boolean | UrlTree>;
    const pending = firstValueFrom(result);
    ctrl.expectOne('/api/users/me').flush({ id: 1, fullName: 'A', phoneNumber: '+237690000000', email: 'a@b.cm', roles: ['CUSTOMER', 'SERVICE_PROVIDER'] });
    expect(await pending).toBe(true);
    expect(store.isProvider()).toBe(true);

    store.signIn(session(['CUSTOMER']));
    const refused = firstValueFrom(TestBed.runInInjectionContext(() => providerOnly({} as never, [])) as Observable<boolean | UrlTree>);
    ctrl.expectOne('/api/users/me').flush({ id: 1, fullName: 'A', phoneNumber: '+237690000000', email: 'a@b.cm', roles: ['CUSTOMER'] });
    expect(TestBed.inject(Router).serializeUrl((await refused) as UrlTree)).toBe('/dashboard/provider/profile');
  });
});

describe('HTTP interceptors', () => {
  beforeEach(() => { setup(); sessionStorage.clear(); });

  it('adds the Bearer token to API calls only', () => {
    TestBed.inject(AuthStore).signIn(session(['CUSTOMER']));
    const http = TestBed.inject(HttpClient);
    const ctrl = TestBed.inject(HttpTestingController);
    http.get('/api/users/me').subscribe();
    http.get('https://example.com/x').subscribe();
    expect(ctrl.expectOne('/api/users/me').request.headers.get('Authorization')).toBe('Bearer jwt-token');
    expect(ctrl.expectOne('https://example.com/x').request.headers.has('Authorization')).toBe(false);
  });

  it('translates backend errors and keeps validation details', async () => {
    const http = TestBed.inject(HttpClient);
    const ctrl = TestBed.inject(HttpTestingController);
    const p = firstValueFrom(http.post('/api/auth/login', {}));
    ctrl.expectOne('/api/auth/login').flush(
      { status: 400, message: 'Invalid email or password.', validationErrors: { email: 'bad' } },
      { status: 400, statusText: 'Bad Request' },
    );
    const err = (await p.catch((e) => e)) as AppError;
    expect(err).toBeInstanceOf(AppError);
    expect(err.messageKey).toBe('apiErr.badCredentials');
    expect(err.validationErrors).toEqual({ email: 'bad' });
  });

  it('falls back to a status-based message and ends the session on 401', async () => {
    const store = TestBed.inject(AuthStore);
    store.signIn(session(['CUSTOMER']));
    const http = TestBed.inject(HttpClient);
    const ctrl = TestBed.inject(HttpTestingController);
    const p = firstValueFrom(http.get('/api/jobs'));
    ctrl.expectOne('/api/jobs').flush({ message: 'Authentication is required to access this resource.' }, { status: 401, statusText: 'Unauthorized' });
    const err = (await p.catch((e) => e)) as AppError;
    expect(err.messageKey).toBe('errors.unauthorized');
    expect(store.isAuthenticated()).toBe(false);
  });
});

describe('ConfirmService', () => {
  it('resolves with the answer and the optional text', async () => {
    const svc = new ConfirmService();
    const answer = svc.ask({ titleKey: 't', messageKey: 'm' });
    svc.close({ confirmed: true, text: 'motif' });
    await expect(answer).resolves.toEqual({ confirmed: true, text: 'motif' });
    expect(svc.current()).toBeNull();
  });
});
