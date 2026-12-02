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
import { AdminApi, AuthApi, CreditsApi } from './api/api';
import {
  normaliseOperatorTransactionId, normalisePhone, notPastDate, operatorTransactionIdValidator, otpValidator, phoneValidator, requiredText,
} from './forms/validators';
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

  it('keeps customers out of the admin space and lets admins in', async () => {
    const store = TestBed.inject(AuthStore);
    const ctrl = TestBed.inject(HttpTestingController);
    store.signIn(session(['CUSTOMER']));
    const denied = firstValueFrom(TestBed.runInInjectionContext(() => authGuard('ADMIN')({} as never, [])) as Observable<boolean | UrlTree>);
    // The guard checks the current roles with the backend before refusing.
    ctrl.expectOne('/api/users/me').flush({ id: 7, fullName: 'A', phoneNumber: '+237690000101', email: 'a@b.cm', roles: ['CUSTOMER'] });
    expect(TestBed.inject(Router).serializeUrl((await denied) as UrlTree)).toBe('/dashboard/client');
    store.signIn(session(['ADMIN']));
    expect(TestBed.runInInjectionContext(() => authGuard('ADMIN')({} as never, []))).toBe(true);
  });

  it('lets in an account made administrator after signing in (roles re-read from the backend)', async () => {
    const store = TestBed.inject(AuthStore);
    const ctrl = TestBed.inject(HttpTestingController);
    store.signIn(session(['CUSTOMER'])); // saved before the account became ADMIN
    const result = firstValueFrom(TestBed.runInInjectionContext(() => authGuard('ADMIN')({} as never, [])) as Observable<boolean | UrlTree>);
    ctrl.expectOne('/api/users/me').flush({ id: 7, fullName: 'A', phoneNumber: '+237690000101', email: 'a@b.cm', roles: ['CUSTOMER', 'ADMIN'] });
    expect(await result).toBe(true);
    expect(store.isAdmin()).toBe(true);
    expect(store.homeUrl()).toBe('/admin');
  });

  it('refuses the admin space when the role check fails', async () => {
    const store = TestBed.inject(AuthStore);
    const ctrl = TestBed.inject(HttpTestingController);
    store.signIn(session(['CUSTOMER']));
    const result = firstValueFrom(TestBed.runInInjectionContext(() => authGuard('ADMIN')({} as never, [])) as Observable<boolean | UrlTree>);
    ctrl.expectOne('/api/users/me').flush({ message: 'boom' }, { status: 500, statusText: 'Server Error' });
    expect(TestBed.inject(Router).serializeUrl((await result) as UrlTree)).toBe('/dashboard/client');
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

describe('API calls match the Spring Boot endpoints', () => {
  beforeEach(() => { setup(); sessionStorage.clear(); });

  it('provider payments: instructions, start, history, transaction ID', () => {
    const api = TestBed.inject(CreditsApi);
    const ctrl = TestBed.inject(HttpTestingController);
    api.paymentInstructions().subscribe();
    expect(ctrl.expectOne('/api/payments/instructions').request.method).toBe('GET');
    api.initPayment({ creditPackageId: 3, paymentMethod: 'ORANGE_MONEY', paymentPhoneNumber: '+237690000101' }).subscribe();
    const init = ctrl.expectOne('/api/payments');
    expect(init.request.method).toBe('POST');
    expect(init.request.body).toEqual({ creditPackageId: 3, paymentMethod: 'ORANGE_MONEY', paymentPhoneNumber: '+237690000101' });
    api.myPayments().subscribe();
    expect(ctrl.expectOne('/api/payments/me').request.method).toBe('GET');
    api.submitProof(9, { operatorTransactionId: 'MP240101.1234' }).subscribe();
    const proof = ctrl.expectOne('/api/payments/9/proof');
    expect(proof.request.method).toBe('PATCH');
    expect(proof.request.body).toEqual({ operatorTransactionId: 'MP240101.1234' });
    ctrl.verify();
  });

  it('admin: confirm and reject payments, refunds, job deletion', () => {
    const api = TestBed.inject(AdminApi);
    const ctrl = TestBed.inject(HttpTestingController);
    api.confirmPayment(4, { operatorTransactionId: null, amountReceived: 5000, note: null }).subscribe();
    const confirm = ctrl.expectOne('/api/admin/payments/4/confirm');
    expect(confirm.request.method).toBe('PATCH');
    expect(confirm.request.body).toEqual({ operatorTransactionId: null, amountReceived: 5000, note: null });
    api.rejectPayment(4, { reason: 'Not on the statement.' }).subscribe();
    expect(ctrl.expectOne('/api/admin/payments/4/reject').request.body).toEqual({ reason: 'Not on the statement.' });
    api.reviewRefund(2, { decision: 'APPROVED', adminResponse: 'Verified.' }).subscribe();
    expect(ctrl.expectOne('/api/admin/refunds/2/review').request.body).toEqual({ decision: 'APPROVED', adminResponse: 'Verified.' });
    api.completeRefund(2, { refundOperatorTransactionId: 'OUT-77', amountRefunded: 5000, currency: 'XAF', note: null }).subscribe();
    const complete = ctrl.expectOne('/api/refunds/2/complete');
    expect(complete.request.method).toBe('PATCH');
    expect(complete.request.body).toEqual({ refundOperatorTransactionId: 'OUT-77', amountRefunded: 5000, currency: 'XAF', note: null });
    api.cancelRefund(2, { reason: 'Sent by mistake.' }).subscribe();
    expect(ctrl.expectOne('/api/refunds/2/cancel').request.body).toEqual({ reason: 'Sent by mistake.' });
    api.deleteJob(8, { reason: 'Fraud.' }).subscribe();
    const del = ctrl.expectOne('/api/admin/jobs/8');
    expect(del.request.method).toBe('DELETE');
    expect(del.request.body).toEqual({ reason: 'Fraud.' });
    ctrl.verify();
  });

  it('Google sign-in: one-time code exchange', () => {
    const api = TestBed.inject(AuthApi);
    const ctrl = TestBed.inject(HttpTestingController);
    api.exchangeGoogleCode('abc').subscribe();
    const req = ctrl.expectOne('/api/auth/google/exchange');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ code: 'abc' });
  });

  it('Google account linking sends the password with the Google session cookie', () => {
    const api = TestBed.inject(AuthApi);
    const ctrl = TestBed.inject(HttpTestingController);
    api.linkGoogleAccount('secret-pass').subscribe();
    const req = ctrl.expectOne('/api/auth/google/link');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ password: 'secret-pass' });
    expect(req.request.withCredentials).toBe(true);
  });

  it('translates the Google linking errors', () => {
    expect(keyForApiMessage('Incorrect password.')).toBe('apiErr.linkWrongPassword');
    expect(keyForApiMessage('Too many incorrect passwords. Please sign in with Google again.')).toBe('apiErr.linkTooMany');
    expect(keyForApiMessage('Your Google sign-in has expired. Please sign in with Google again.')).toBe('apiErr.googleSession');
  });
});

describe('payments: validation and messages', () => {
  it('validates operator transaction IDs like the backend (spaces removed, upper case)', () => {
    expect(normaliseOperatorTransactionId(' mp 2401.12/a-b_c ')).toBe('MP2401.12/A-B_C');
    expect(operatorTransactionIdValidator(new FormControl('mp 2401 1234'))).toBeNull();
    expect(operatorTransactionIdValidator(new FormControl('ab'))).toEqual({ txId: true });
    expect(operatorTransactionIdValidator(new FormControl('ID#1234'))).toEqual({ txId: true });
    expect(operatorTransactionIdValidator(new FormControl(''))).toBeNull();
  });
  it('translates the new backend payment, refund and job messages', () => {
    expect(keyForApiMessage('This transaction ID has already been used.')).toBe('apiErr.txIdUsed');
    expect(keyForApiMessage('Payment by Orange Money is not available yet.')).toBe('apiErr.paymentUnavailable');
    expect(keyForApiMessage('The amount received does not match the payment amount of 5000.00 XAF.')).toBe('apiErr.amountMismatch');
    expect(keyForApiMessage('This job has an accepted provider and cannot be deleted.')).toBe('apiErr.jobHasAccepted');
    expect(keyForApiMessage('A pending refund request cannot be cancelled; reject it instead.')).toBe('apiErr.refundNotCancellable');
    expect(keyForApiMessage('Your credit balance is -3 after a completed refund. Buy credits to restore it before applying.')).toBe('apiErr.negativeBalance');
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
