import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { AuthStore } from '../../core/auth/auth.store';
import { APP_CONFIG, appConfigValue } from '../../core/config/app-config';
import { AuthenticationResponse, RoleName } from '../../core/models/api.models';
import { GOOGLE_SIGN_IN_LANDING, GoogleCallback } from './auth-pages';

function response(roles: RoleName[]): AuthenticationResponse {
  return { accessToken: 'jwt-google', tokenType: 'Bearer', expiresIn: 60_000, userId: 9, fullName: 'Ama Ngono', phoneNumber: null as unknown as string, email: 'ama@example.com', roles };
}

function setup(query: Record<string, string>) {
  TestBed.configureTestingModule({
    imports: [TranslocoTestingModule.forRoot({ langs: { fr: {}, en: {} }, translocoConfig: { availableLangs: ['fr', 'en'], defaultLang: 'fr' } })],
    providers: [
      provideRouter([{ path: '**', children: [] }]),
      provideHttpClient(),
      provideHttpClientTesting(),
      { provide: APP_CONFIG, useValue: appConfigValue },
      { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap(query) } } },
    ],
  });
  sessionStorage.clear();
  const router = TestBed.inject(Router);
  const navigated: string[] = [];
  vi.spyOn(router, 'navigateByUrl').mockImplementation((url) => { navigated.push(String(url)); return Promise.resolve(true); });
  vi.spyOn(router, 'navigate').mockResolvedValue(true);
  const fixture = TestBed.createComponent(GoogleCallback);
  fixture.detectChanges();
  return { http: TestBed.inject(HttpTestingController), auth: TestBed.inject(AuthStore), navigated };
}

describe('Google sign-in callback', () => {
  it('lands on the homepage, not a dashboard', () => {
    expect(GOOGLE_SIGN_IN_LANDING).toBe('/');
  });

  for (const roles of [['CUSTOMER'], ['CUSTOMER', 'SERVICE_PROVIDER'], ['CUSTOMER', 'ADMIN']] as RoleName[][]) {
    it(`signs in with the account's real roles (${roles.join('+')}) and opens the homepage`, () => {
      const { http, auth, navigated } = setup({ code: 'one-time-code' });

      const exchange = http.expectOne('/api/auth/google/exchange');
      expect(exchange.request.body).toEqual({ code: 'one-time-code' });
      exchange.flush(response(roles));
      http.match('/api/users/me').forEach((r) => r.flush({ id: 9, fullName: 'Ama Ngono', phoneNumber: null, email: 'ama@example.com', roles }));

      expect(auth.isAuthenticated()).toBe(true);
      expect(auth.roles()).toEqual(roles);
      expect(navigated).toEqual(['/']);
    });
  }

  it('never asks a new Google user for a phone number or an SMS code', () => {
    const { http, navigated } = setup({ code: 'new-user-code' });
    http.expectOne('/api/auth/google/exchange').flush(response(['CUSTOMER']));
    http.match('/api/users/me').forEach((r) => r.flush({ id: 9, fullName: 'Ama', phoneNumber: null, email: 'ama@example.com', roles: ['CUSTOMER'] }));

    expect(navigated).not.toContain('/auth/google');
    expect(navigated).toEqual(['/']);
  });

  it('shows an error and signs nobody in when the code is refused', () => {
    const { http, auth, navigated } = setup({ code: 'expired' });
    http.expectOne('/api/auth/google/exchange').flush({ message: 'expired' }, { status: 400, statusText: 'Bad Request' });

    expect(auth.isAuthenticated()).toBe(false);
    expect(navigated).toEqual([]);
  });
});
