import { Injectable, computed, inject, signal } from '@angular/core';
import { Observable, map, tap } from 'rxjs';
import { AccountApi } from '../api/api';
import { AuthenticationResponse, RoleName, UserResponse } from '../models/api.models';

interface Session {
  token: string;
  expiresAt: number;
  userId: number;
  fullName: string;
  phoneNumber: string;
  email: string | null;
  profilePhoto: string | null;
  roles: RoleName[];
}

const STORAGE_KEY = 'jfm.session';

/**
 * Signed-in user's session.
 *
 * Storage: sessionStorage, cleared when the tab closes and not shared between tabs. The backend
 * returns the JWT in the response body only; contract A3 proposes an HttpOnly cookie, after which
 * the token no longer needs to be stored in the browser.
 *
 * Roles are refreshed from GET /api/users/me after actions that change them (provider activation),
 * because the JWT keeps the roles it was issued with.
 */
@Injectable({ providedIn: 'root' })
export class AuthStore {
  private readonly accountApi = inject(AccountApi);
  private readonly session = signal<Session | null>(this.restore());

  readonly isAuthenticated = computed(() => {
    const s = this.session();
    return !!s && s.expiresAt > Date.now();
  });
  readonly user = computed(() => this.session());
  readonly roles = computed(() => this.session()?.roles ?? []);
  readonly token = computed(() => this.session()?.token ?? null);
  readonly isCustomer = computed(() => this.roles().includes('CUSTOMER'));
  readonly isProvider = computed(() => this.roles().includes('SERVICE_PROVIDER'));
  readonly isAdmin = computed(() => this.roles().includes('ADMIN'));

  /** Where to land after signing in. */
  readonly homeUrl = computed(() =>
    this.isAdmin() ? '/admin' : this.isProvider() ? '/dashboard/provider' : '/dashboard/client');

  hasRole(role: RoleName): boolean {
    return this.roles().includes(role);
  }

  signIn(res: AuthenticationResponse): void {
    this.save({
      token: res.accessToken,
      expiresAt: Date.now() + Number(res.expiresIn),
      userId: res.userId,
      fullName: res.fullName,
      phoneNumber: res.phoneNumber,
      email: res.email,
      profilePhoto: null,
      roles: [...res.roles],
    });
  }

  /** Reloads the profile and roles from the backend. */
  refresh(): Observable<UserResponse> {
    return this.accountApi.me().pipe(tap((u) => this.applyUser(u)));
  }

  /** Same as refresh() but only emits the roles. */
  refreshRoles(): Observable<RoleName[]> {
    return this.refresh().pipe(map((u) => u.roles));
  }

  applyUser(u: UserResponse): void {
    const s = this.session();
    if (!s) return;
    this.save({ ...s, fullName: u.fullName, phoneNumber: u.phoneNumber, email: u.email, profilePhoto: u.profilePhoto, roles: [...u.roles] });
  }

  signOut(): void {
    this.session.set(null);
    try {
      sessionStorage.removeItem(STORAGE_KEY);
    } catch {
      /* nothing stored */
    }
  }

  private save(s: Session): void {
    this.session.set(s);
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(s));
    } catch {
      /* the session still works in memory for this page */
    }
  }

  private restore(): Session | null {
    try {
      const raw = sessionStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const s = JSON.parse(raw) as Session;
      return s.expiresAt > Date.now() ? s : null;
    } catch {
      return null;
    }
  }
}
