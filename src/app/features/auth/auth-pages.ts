import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslocoDirective } from '@jsverse/transloco';
import { AuthApi } from '../../core/api/api';
import { AuthStore } from '../../core/auth/auth.store';
import { APP_CONFIG } from '../../core/config/app-config';
import { environment } from '../../../environments/environment';
import { normalisePhone, otpValidator, phoneValidator } from '../../core/forms/validators';
import { AppError } from '../../core/http/error.interceptor';
import { AuthenticationResponse } from '../../core/models/api.models';
import { toDate } from '../../core/ui/format.pipes';
import { ToastService } from '../../core/ui/toast.service';
import { Icon } from '../../shared/icon/icon';
import { FieldError } from '../../shared/ui/ui';
import { RegistrationDraft } from './registration-draft';

/**
 * Starts Spring Security's Google OAuth2 login on the backend: through the dev proxy locally,
 * directly on the Render backend in the production build.
 */
export const GOOGLE_SIGN_IN_URL = `${environment.backendOrigin}/oauth2/authorization/google`;

/** Where every successful Google sign-in lands, whatever the account's roles: the homepage. */
export const GOOGLE_SIGN_IN_LANDING = '/';

/** Safe in-app return URL only (never an external address). */
function safeReturn(url: string | null, fallback: string): string {
  return url && url.startsWith('/') && !url.startsWith('//') && !url.startsWith('/login') ? url : fallback;
}

/** Shared split layout for the four authentication pages: photo panel + form panel. */
const AUTH_STYLES = `
  .auth { min-height: calc(100vh - var(--header-h)); display: grid; background: var(--surface-alt); }
  @media (min-width: 1000px) { .auth { grid-template-columns: 1fr 1fr; } }
  .visual { display: none; position: relative; color: #fff; padding: 48px; align-content: end;
    background: linear-gradient(180deg, rgba(1,30,66,.15), rgba(1,30,66,.92)), var(--img) center / cover no-repeat; }
  @media (min-width: 1000px) { .visual { display: grid; } }
  .visual h2 { color: #fff; font-size: 30px; font-weight: 800; max-width: 18ch; }
  .visual h2 em { color: var(--yellow-300); }
  .visual ul { list-style: none; padding: 0; margin: 18px 0 0; display: grid; gap: 10px; }
  .visual li { display: flex; gap: 10px; align-items: center; color: rgba(255,255,255,.92); }
  .visual li app-icon { color: var(--yellow-500); }
  .panel { display: grid; place-items: center; padding: 36px 16px 56px; }
  .box { width: 100%; max-width: 460px; display: grid; gap: 18px; }
  .box h1 { font-size: clamp(26px, 3vw, 32px); font-weight: 800; }
  .lead { color: var(--ink-soft); }
  .stepper { display: flex; gap: 8px; align-items: center; font-size: 13px; color: var(--muted); }
  .stepper span { display: inline-flex; align-items: center; gap: 6px; }
  .stepper b { width: 24px; height: 24px; border-radius: 50%; display: grid; place-items: center; background: #E3EAF6; color: var(--navy-700); font-size: 12px; }
  .stepper .on b { background: var(--navy-700); color: #fff; }
  .stepper .done b { background: var(--success); color: #fff; }
  .stepper i { flex: 1; height: 2px; background: #E3EAF6; }
  form { display: grid; gap: 14px; }
  .pw { position: relative; }
  .pw .input { padding-right: 46px; }
  .pw button { position: absolute; right: 4px; top: 50%; transform: translateY(-50%); }
  .tabs { display: grid; grid-template-columns: 1fr 1fr; padding: 4px; background: #E8EEF8; border-radius: 12px; }
  .tabs button { border: 0; background: transparent; padding: 10px; border-radius: 9px; font-weight: 600; color: var(--ink-soft); cursor: pointer; }
  .tabs button[aria-selected='true'] { background: #fff; color: var(--navy-700); box-shadow: var(--shadow-sm); }
  .alt { text-align: center; color: var(--ink-soft); font-size: 14px; }
  .divider { display: flex; align-items: center; gap: 12px; color: var(--muted); font-size: 13px; }
  .divider::before, .divider::after { content: ''; flex: 1; height: 1px; background: var(--border); }
  .google { background: #fff; border: 1.5px solid var(--border); color: var(--ink); display: inline-flex; align-items: center; justify-content: center; gap: 10px; }
  .google .g { width: 20px; height: 20px; flex: none; }
  .otp { display: grid; grid-template-columns: repeat(6, 1fr); gap: 8px; }
  .otp input { text-align: center; font-family: var(--font-display); font-size: 22px; font-weight: 800; min-height: 54px; padding: 0; }
  .meta { display: flex; justify-content: space-between; flex-wrap: wrap; gap: 8px; font-size: 13px; color: var(--muted); }
  .linkish { border: 0; background: none; color: var(--blue-600); font-weight: 600; cursor: pointer; padding: 0; }
  .linkish[disabled] { color: var(--muted); cursor: default; }
  .phone-pill { display: inline-flex; align-items: center; gap: 6px; font-weight: 700; color: var(--navy-700); background: var(--sky-50); padding: 4px 12px; border-radius: 999px; }
`;

function authError(e: unknown): string {
  return e instanceof AppError ? e.messageKey : 'errors.server';
}

/** Page 9 — Sign in. */
@Component({
  selector: 'app-login',
  imports: [RouterLink, ReactiveFormsModule, TranslocoDirective, Icon, FieldError],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="auth" *transloco="let t">
      <div class="visual" style="--img: url('/images/categories/it-services.jpg')">
        <h2>{{ t('auth.visualTitle') }} <em>{{ t('auth.visualAccent') }}</em></h2>
        <ul>
          <li><app-icon name="shield-check" [size]="20" /> {{ t('auth.visual1') }}</li>
          <li><app-icon name="coins" [size]="20" /> {{ t('auth.visual2') }}</li>
          <li><app-icon name="message" [size]="20" /> {{ t('auth.visual3') }}</li>
        </ul>
      </div>
      <div class="panel">
        <div class="box">
          <div>
            <h1>{{ t('auth.loginTitle') }}</h1>
            <p class="lead">{{ t('auth.loginLead') }}</p>
          </div>

          @if (config.features.phoneOtpLogin) {
            <div class="tabs" role="tablist">
              <button type="button" role="tab" [attr.aria-selected]="method() === 'phone'" (click)="method.set('phone')">{{ t('auth.byPhone') }}</button>
              <button type="button" role="tab" [attr.aria-selected]="method() === 'email'" (click)="method.set('email')">{{ t('auth.byEmail') }}</button>
            </div>
          }

          <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
            <div class="field">
              <label class="label" for="auth-pages-email">{{ t('auth.email') }}</label>
              <input id="auth-pages-email" class="input" type="email" formControlName="email" autocomplete="email" inputmode="email" aria-describedby="e-email" />
              <app-field-error id="e-email" [control]="form.controls.email" [submitted]="submitted()" />
            </div>
            <div class="field">
              <label class="label" for="login-pw">{{ t('auth.password') }}</label>
              <span class="pw">
                <input id="login-pw" class="input" [type]="showPw() ? 'text' : 'password'" formControlName="password" autocomplete="current-password" aria-describedby="e-pw" />
                <button type="button" class="icon-btn" (click)="showPw.set(!showPw())" [attr.aria-pressed]="showPw()" [attr.aria-label]="t(showPw() ? 'auth.hidePw' : 'auth.showPw')"><app-icon name="eye" [size]="18" /></button>
              </span>
              <app-field-error id="e-pw" [control]="form.controls.password" [submitted]="submitted()" />
            </div>
            @if (error()) { <p class="form-error" role="alert"><app-icon name="alert" [size]="16" /> {{ t(error()!) }}</p> }
            <button type="submit" class="btn btn-primary btn-lg btn-block" [disabled]="busy()" [attr.aria-busy]="busy()">
              @if (busy()) { <span class="spinner" aria-hidden="true"></span> } {{ t('auth.loginCta') }}
            </button>
          </form>

          @if (config.features.googleSignIn) {
            <div class="divider">{{ t('auth.or') }}</div>
            <a [href]="googleUrl" class="btn btn-block google"><svg class="g" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.6 5.4 2.6 13.2l7.9 6.1C12.4 13.4 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M46.1 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.4c-.5 2.9-2.2 5.3-4.6 6.9l7.4 5.7c4.3-4 6.9-9.9 6.9-17.1z"/><path fill="#FBBC05" d="M10.5 28.7A14.5 14.5 0 0 1 9.5 24c0-1.6.3-3.2.8-4.7l-7.9-6.1A24 24 0 0 0 0 24c0 3.9.9 7.5 2.6 10.8l7.9-6.1z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.4-5.7c-2.1 1.4-4.8 2.3-8.5 2.3-6.3 0-11.6-3.9-13.5-9.8l-7.9 6.1C6.6 42.6 14.6 48 24 48z"/></svg> {{ t('auth.google') }}</a>
          }
          <p class="alt">{{ t('auth.noAccount') }} <a routerLink="/register">{{ t('auth.createOne') }}</a></p>
        </div>
      </div>
    </section>
  `,
  styles: AUTH_STYLES,
})
export class Login {
  private readonly fb = inject(FormBuilder);
  private readonly api = inject(AuthApi);
  private readonly auth = inject(AuthStore);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly toast = inject(ToastService);
  protected readonly config = inject(APP_CONFIG);
  protected readonly googleUrl = GOOGLE_SIGN_IN_URL;
  protected readonly method = signal<'phone' | 'email'>('email');
  protected readonly showPw = signal(false);
  protected readonly busy = signal(false);
  protected readonly submitted = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly form = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email, Validators.maxLength(150)]],
    password: ['', [Validators.required, Validators.maxLength(72)]],
  });

  protected submit() {
    this.submitted.set(true);
    this.error.set(null);
    if (this.form.invalid || this.busy()) return;
    this.busy.set(true);
    const { email, password } = this.form.getRawValue();
    this.api.login(email.trim(), password).subscribe({
      next: (res) => this.finish(res),
      error: (e) => {
        this.busy.set(false);
        this.error.set(authError(e));
      },
    });
  }

  private finish(res: AuthenticationResponse) {
    this.auth.signIn(res);
    this.auth.refresh().subscribe({ error: () => undefined });
    this.toast.success('auth.welcomeBack', { name: res.fullName.split(' ')[0] });
    void this.router.navigateByUrl(safeReturn(this.route.snapshot.queryParamMap.get('returnUrl'), this.auth.homeUrl()));
  }
}

/** Page 10 — Create an account (step 1: details and phone number). */
@Component({
  selector: 'app-register',
  imports: [RouterLink, ReactiveFormsModule, TranslocoDirective, Icon, FieldError],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="auth" *transloco="let t">
      <div class="visual" style="--img: url('/images/categories/painting.jpg')">
        <h2>{{ t('auth.regVisualTitle') }} <em>{{ t('auth.regVisualAccent') }}</em></h2>
        <ul>
          <li><app-icon name="check-circle" [size]="20" /> {{ t('auth.regVisual1') }}</li>
          <li><app-icon name="check-circle" [size]="20" /> {{ t('auth.regVisual2') }}</li>
          <li><app-icon name="check-circle" [size]="20" /> {{ t('auth.regVisual3') }}</li>
        </ul>
      </div>
      <div class="panel">
        <div class="box">
          <div class="stepper" aria-hidden="true"><span class="on"><b>1</b>{{ t('auth.step1') }}</span><i></i><span><b>2</b>{{ t('auth.step2') }}</span></div>
          <div>
            <h1>{{ t('auth.registerTitle') }}</h1>
            <p class="lead">{{ t('auth.registerLead') }}</p>
          </div>
          <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
            <div class="field">
              <label class="label" for="auth-pages-fullname">{{ t('auth.fullName') }}</label>
              <input id="auth-pages-fullname" class="input" formControlName="fullName" autocomplete="name" aria-describedby="e-name" />
              <app-field-error id="e-name" [control]="form.controls.fullName" [submitted]="submitted()" />
            </div>
            <div class="field">
              <label class="label" for="reg-phone">{{ t('auth.phone') }}</label>
              <input id="reg-phone" class="input" type="tel" formControlName="phone" autocomplete="tel" inputmode="tel" placeholder="+237 6XX XX XX XX" aria-describedby="e-phone h-phone" />
              <span class="hint" id="h-phone">{{ t('auth.phoneHint') }}</span>
              <app-field-error id="e-phone" [control]="form.controls.phone" [submitted]="submitted()" />
            </div>
            <div class="field">
              <label class="label" for="auth-pages-email-2">{{ t('auth.email') }}</label>
              <input id="auth-pages-email-2" class="input" type="email" formControlName="email" autocomplete="email" inputmode="email" aria-describedby="e-email" />
              <app-field-error id="e-email" [control]="form.controls.email" [submitted]="submitted()" />
            </div>
            <div class="field">
              <label class="label" for="reg-pw">{{ t('auth.password') }}</label>
              <span class="pw">
                <input id="reg-pw" class="input" [type]="showPw() ? 'text' : 'password'" formControlName="password" autocomplete="new-password" aria-describedby="e-pw h-pw" />
                <button type="button" class="icon-btn" (click)="showPw.set(!showPw())" [attr.aria-pressed]="showPw()" [attr.aria-label]="t(showPw() ? 'auth.hidePw' : 'auth.showPw')"><app-icon name="eye" [size]="18" /></button>
              </span>
              <span class="hint" id="h-pw">{{ t('auth.pwHint') }}</span>
              <app-field-error id="e-pw" [control]="form.controls.password" [submitted]="submitted()" />
            </div>
            @if (error()) { <p class="form-error" role="alert"><app-icon name="alert" [size]="16" /> {{ t(error()!) }}</p> }
            <button type="submit" class="btn btn-primary btn-lg btn-block" [disabled]="busy()" [attr.aria-busy]="busy()">
              @if (busy()) { <span class="spinner" aria-hidden="true"></span> } {{ t('auth.sendCode') }}
            </button>
            @if (error() === 'apiErr.phoneTaken') {
              <p class="alt">{{ t('auth.phoneTakenHelp') }} <a routerLink="/login">{{ t('nav.login') }}</a></p>
            }
          </form>
          @if (config.features.googleSignIn) {
            <div class="divider">{{ t('auth.or') }}</div>
            <a [href]="googleUrl" class="btn btn-block google"><svg class="g" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.6 5.4 2.6 13.2l7.9 6.1C12.4 13.4 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M46.1 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.4c-.5 2.9-2.2 5.3-4.6 6.9l7.4 5.7c4.3-4 6.9-9.9 6.9-17.1z"/><path fill="#FBBC05" d="M10.5 28.7A14.5 14.5 0 0 1 9.5 24c0-1.6.3-3.2.8-4.7l-7.9-6.1A24 24 0 0 0 0 24c0 3.9.9 7.5 2.6 10.8l7.9-6.1z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.4-5.7c-2.1 1.4-4.8 2.3-8.5 2.3-6.3 0-11.6-3.9-13.5-9.8l-7.9 6.1C6.6 42.6 14.6 48 24 48z"/></svg> {{ t('auth.googleRegister') }}</a>
          }
          @if (error() !== 'apiErr.phoneTaken') {
            <p class="alt">{{ t('auth.haveAccount') }} <a routerLink="/login">{{ t('nav.login') }}</a></p>
          }
        </div>
      </div>
    </section>
  `,
  styles: AUTH_STYLES,
})
export class Register {
  protected readonly config = inject(APP_CONFIG);
  protected readonly googleUrl = GOOGLE_SIGN_IN_URL;
  private readonly fb = inject(FormBuilder);
  private readonly api = inject(AuthApi);
  private readonly draft = inject(RegistrationDraft);
  private readonly router = inject(Router);
  protected readonly showPw = signal(false);
  protected readonly busy = signal(false);
  protected readonly submitted = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly form = this.fb.nonNullable.group({
    fullName: [this.draft.draft()?.fullName ?? '', [Validators.required, Validators.maxLength(100)]],
    phone: [this.draft.draft()?.phoneNumber ?? '+237 ', [Validators.required, phoneValidator]],
    email: [this.draft.draft()?.email ?? '', [Validators.required, Validators.email, Validators.maxLength(150)]],
    password: ['', [Validators.required, Validators.minLength(8), Validators.maxLength(72)]],
  });

  protected submit() {
    this.submitted.set(true);
    this.error.set(null);
    if (this.form.invalid || this.busy()) return;
    const v = this.form.getRawValue();
    const phoneNumber = normalisePhone(v.phone);
    this.busy.set(true);
    this.api.sendRegistrationOtp(phoneNumber).subscribe({
      next: (res) => {
        this.busy.set(false);
        this.draft.draft.set({
          fullName: v.fullName.trim(), email: v.email.trim(), password: v.password, phoneNumber,
          resendAvailableAt: res.resendAvailableAt, expiresAt: res.expiresAt,
        });
        void this.router.navigate(['/register/verify']);
      },
      error: (e) => {
        this.busy.set(false);
        this.error.set(authError(e));
      },
    });
  }
}

/** Page 11 — OTP verification: enter the 6-digit code, then the account is created. */
@Component({
  selector: 'app-verify-otp',
  imports: [RouterLink, TranslocoDirective, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="auth" *transloco="let t">
      <div class="visual" style="--img: url('/images/categories/delivery.jpg')">
        <h2>{{ t('auth.otpVisualTitle') }} <em>{{ t('auth.otpVisualAccent') }}</em></h2>
        <ul>
          <li><app-icon name="clock" [size]="20" /> {{ t('auth.otpRule1') }}</li>
          <li><app-icon name="shield-check" [size]="20" /> {{ t('auth.otpRule2') }}</li>
          <li><app-icon name="refresh" [size]="20" /> {{ t('auth.otpRule3') }}</li>
        </ul>
      </div>
      <div class="panel">
        <div class="box">
          <div class="stepper" aria-hidden="true"><span class="done"><b>✓</b>{{ t('auth.step1') }}</span><i></i><span class="on"><b>2</b>{{ t('auth.step2') }}</span></div>
          @if (draft(); as d) {
            <div>
              <h1>{{ t('auth.otpTitle') }}</h1>
              <p class="lead">{{ t('auth.otpLead') }} <span class="phone-pill"><app-icon name="smartphone" [size]="15" /> {{ d.phoneNumber }}</span></p>
            </div>
            <form (submit)="$event.preventDefault(); submit()" novalidate>
              <fieldset class="otp" [attr.aria-label]="t('auth.otpLabel')">
                @for (i of slots; track i) {
                  <input class="input" inputmode="numeric" autocomplete="one-time-code" maxlength="1" [attr.aria-label]="t('auth.otpDigit', { n: i + 1 })"
                         [value]="digits()[i]" (input)="onDigit(i, $event)" (keydown)="onKey(i, $event)" (paste)="onPaste($event)" [id]="'otp-' + i" />
                }
              </fieldset>
              <div class="meta">
                <span>@if (secondsLeft() > 0) { {{ t('auth.otpExpiresIn', { time: fmt(secondsLeft()) }) }} } @else { {{ t('auth.otpExpired') }} }</span>
                <button type="button" class="linkish" [disabled]="resendIn() > 0 || resending()" (click)="resend()">
                  @if (resendIn() > 0) { {{ t('auth.resendIn', { s: resendIn() }) }} } @else { {{ t('auth.resend') }} }
                </button>
              </div>
              @if (error()) { <p class="form-error" role="alert"><app-icon name="alert" [size]="16" /> {{ t(error()!) }}</p> }
              <button type="submit" class="btn btn-primary btn-lg btn-block" [disabled]="busy() || code().length !== 6" [attr.aria-busy]="busy()">
                @if (busy()) { <span class="spinner" aria-hidden="true"></span> } {{ t('auth.verifyCta') }}
              </button>
            </form>
            <p class="alt"><a routerLink="/register">{{ t('auth.changeDetails') }}</a></p>
          } @else {
            <h1>{{ t('auth.otpTitle') }}</h1>
            <p class="lead">{{ t('auth.otpNoDraft') }}</p>
            <a routerLink="/register" class="btn btn-primary btn-block">{{ t('auth.backToRegister') }}</a>
          }
        </div>
      </div>
    </section>
  `,
  styles: AUTH_STYLES,
})
export class VerifyOtp implements OnInit {
  private readonly store = inject(RegistrationDraft);
  private readonly api = inject(AuthApi);
  private readonly auth = inject(AuthStore);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  protected readonly draft = this.store.draft;
  protected readonly slots = [0, 1, 2, 3, 4, 5];
  protected readonly digits = signal<string[]>(['', '', '', '', '', '']);
  protected readonly code = computed(() => this.digits().join(''));
  protected readonly busy = signal(false);
  protected readonly resending = signal(false);
  protected readonly error = signal<string | null>(null);
  private readonly now = signal(Date.now());
  protected readonly secondsLeft = computed(() => this.until(this.draft()?.expiresAt));
  protected readonly resendIn = computed(() => this.until(this.draft()?.resendAvailableAt));

  constructor() {
    const timer = setInterval(() => this.now.set(Date.now()), 1000);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  ngOnInit() {
    setTimeout(() => document.getElementById('otp-0')?.focus());
  }

  private until(iso: string | null | undefined): number {
    const d = toDate(iso);
    return d ? Math.max(0, Math.round((d.getTime() - this.now()) / 1000)) : 0;
  }
  protected fmt(s: number) {
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  }

  protected onDigit(i: number, e: Event) {
    const el = e.target as HTMLInputElement;
    const v = el.value.replace(/\D/g, '').slice(-1);
    el.value = v;
    const next = [...this.digits()];
    next[i] = v;
    this.digits.set(next);
    if (v && i < 5) document.getElementById(`otp-${i + 1}`)?.focus();
    if (this.code().length === 6) this.submit();
  }
  protected onKey(i: number, e: KeyboardEvent) {
    if (e.key === 'Backspace' && !this.digits()[i] && i > 0) document.getElementById(`otp-${i - 1}`)?.focus();
  }
  protected onPaste(e: ClipboardEvent) {
    const text = (e.clipboardData?.getData('text') ?? '').replace(/\D/g, '').slice(0, 6);
    if (!text) return;
    e.preventDefault();
    this.digits.set([...text.padEnd(6, ' ')].map((c) => c.trim()));
    if (text.length === 6) this.submit();
  }

  protected submit() {
    const d = this.draft();
    if (!d || this.code().length !== 6 || this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    this.api.register({ fullName: d.fullName, email: d.email, password: d.password, phoneNumber: d.phoneNumber, otpCode: this.code() }).subscribe({
      next: (res) => {
        this.store.clear();
        this.auth.signIn(res);
        this.toast.success('auth.accountCreated', { name: res.fullName.split(' ')[0] });
        void this.router.navigateByUrl('/dashboard/client');
      },
      error: (e) => {
        this.busy.set(false);
        this.error.set(authError(e));
        this.digits.set(['', '', '', '', '', '']);
        setTimeout(() => document.getElementById('otp-0')?.focus());
      },
    });
  }

  protected resend() {
    const d = this.draft();
    if (!d || this.resendIn() > 0) return;
    this.resending.set(true);
    this.error.set(null);
    this.api.sendRegistrationOtp(d.phoneNumber).subscribe({
      next: (res) => {
        this.resending.set(false);
        this.store.draft.set({ ...d, resendAvailableAt: res.resendAvailableAt, expiresAt: res.expiresAt });
        this.toast.success('auth.codeResent');
      },
      error: (e) => {
        this.resending.set(false);
        this.error.set(authError(e));
      },
    });
  }
}

/**
 * Page 12 — Google sign-in completion. After Google confirms the identity, a new user verifies
 * a phone number (send OTP, then POST /api/auth/google/complete-registration, which reads the
 * pending Google identity from the server session).
 */
@Component({
  selector: 'app-google-complete',
  imports: [RouterLink, ReactiveFormsModule, TranslocoDirective, Icon, FieldError],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="auth" *transloco="let t">
      <div class="visual" style="--img: url('/images/categories/gardening.jpg')">
        <h2>{{ t('auth.googleVisualTitle') }} <em>{{ t('auth.googleVisualAccent') }}</em></h2>
        <ul><li><app-icon name="shield-check" [size]="20" /> {{ t('auth.googleWhy') }}</li></ul>
      </div>
      <div class="panel">
        <div class="box">
          <div>
            <h1>{{ t('auth.googleTitle') }}</h1>
            <p class="lead">{{ t('auth.googleLead') }}</p>
          </div>
          @if (step() === 'phone') {
            <form [formGroup]="phoneForm" (ngSubmit)="sendCode()" novalidate>
              <div class="field">
                <label class="label" for="auth-pages-phone">{{ t('auth.phone') }}</label>
                <input id="auth-pages-phone" class="input" type="tel" formControlName="phone" autocomplete="tel" inputmode="tel" aria-describedby="g-phone" />
                <app-field-error id="g-phone" [control]="phoneForm.controls.phone" [submitted]="submitted()" />
              </div>
              @if (error()) { <p class="form-error" role="alert"><app-icon name="alert" [size]="16" /> {{ t(error()!) }}</p> }
              <button type="submit" class="btn btn-primary btn-lg btn-block" [disabled]="busy()">@if (busy()) { <span class="spinner" aria-hidden="true"></span> } {{ t('auth.sendCode') }}</button>
            </form>
          } @else {
            <form [formGroup]="codeForm" (ngSubmit)="complete()" novalidate>
              <div class="field">
                <label class="label" for="auth-pages-code">{{ t('auth.otpLabel') }}</label>
                <input id="auth-pages-code" class="input" inputmode="numeric" autocomplete="one-time-code" maxlength="6" formControlName="code" aria-describedby="g-code" />
                <app-field-error id="g-code" [control]="codeForm.controls.code" [submitted]="submitted()" />
              </div>
              @if (error()) { <p class="form-error" role="alert"><app-icon name="alert" [size]="16" /> {{ t(error()!) }}</p> }
              <button type="submit" class="btn btn-primary btn-lg btn-block" [disabled]="busy()">@if (busy()) { <span class="spinner" aria-hidden="true"></span> } {{ t('auth.verifyCta') }}</button>
              <button type="button" class="btn btn-ghost btn-block" (click)="step.set('phone')">{{ t('auth.changePhone') }}</button>
            </form>
          }
          @if (error() === 'apiErr.googleSession') {
            <a routerLink="/login" class="btn btn-outline btn-block">{{ t('auth.backToLogin') }}</a>
          }
        </div>
      </div>
    </section>
  `,
  styles: AUTH_STYLES,
})
export class GoogleComplete {
  private readonly fb = inject(FormBuilder);
  private readonly api = inject(AuthApi);
  private readonly auth = inject(AuthStore);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  protected readonly step = signal<'phone' | 'code'>('phone');
  protected readonly busy = signal(false);
  protected readonly submitted = signal(false);
  protected readonly error = signal<string | null>(null);
  private phone = '';
  protected readonly phoneForm = this.fb.nonNullable.group({ phone: ['+237 ', [Validators.required, phoneValidator]] });
  protected readonly codeForm = this.fb.nonNullable.group({ code: ['', [Validators.required, otpValidator]] });

  protected sendCode() {
    this.submitted.set(true);
    this.error.set(null);
    if (this.phoneForm.invalid || this.busy()) return;
    this.phone = normalisePhone(this.phoneForm.getRawValue().phone);
    this.busy.set(true);
    this.api.sendRegistrationOtp(this.phone).subscribe({
      next: () => { this.busy.set(false); this.submitted.set(false); this.step.set('code'); },
      error: (e) => { this.busy.set(false); this.error.set(authError(e)); },
    });
  }

  protected complete() {
    this.submitted.set(true);
    this.error.set(null);
    if (this.codeForm.invalid || this.busy()) return;
    this.busy.set(true);
    this.api.completeGoogleRegistration(this.phone, this.codeForm.getRawValue().code).subscribe({
      next: (res) => {
        this.auth.signIn(res);
        this.toast.success('auth.accountCreated', { name: res.fullName.split(' ')[0] });
        void this.router.navigateByUrl(this.auth.homeUrl());
      },
      error: (e) => { this.busy.set(false); this.error.set(authError(e)); },
    });
  }
}

/**
 * Page that receives the result of a Google sign-in from the backend
 * (OAuth2AuthenticationSuccessHandler / FailureHandler):
 *   ?code=…                 → exchanged once for the JWT, then the dashboard of the account's real role
 *   ?status=phone_required  → new Google user: verify a phone number (/auth/google)
 *   ?error=cancelled|failed|suspended|unverified → explained, with a way back
 */
@Component({
  selector: 'app-google-callback',
  imports: [RouterLink, TranslocoDirective, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="auth" *transloco="let t">
      <div class="panel">
        <div class="box">
          @if (error(); as e) {
            <h1>{{ t('auth.googleFailedTitle') }}</h1>
            <p class="form-error" role="alert"><app-icon name="alert" [size]="16" /> {{ t(e) }}</p>
            <a routerLink="/login" class="btn btn-primary btn-block">{{ t('auth.backToLogin') }}</a>
          } @else {
            <h1>{{ t('auth.googleSigningIn') }}</h1>
            <p class="lead" role="status"><span class="spinner" aria-hidden="true"></span> {{ t('states.loading') }}</p>
          }
        </div>
      </div>
    </section>
  `,
  styles: AUTH_STYLES,
})
export class GoogleCallback implements OnInit {
  private readonly api = inject(AuthApi);
  private readonly auth = inject(AuthStore);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly toast = inject(ToastService);
  protected readonly error = signal<string | null>(null);

  ngOnInit(): void {
    const q = this.route.snapshot.queryParamMap;
    const code = q.get('code');
    const status = q.get('status');
    const err = q.get('error');

    if (status === 'phone_required') { void this.router.navigateByUrl('/auth/google', { replaceUrl: true }); return; }
    if (status === 'link_required') { void this.router.navigateByUrl('/auth/google/link', { replaceUrl: true }); return; }
    if (err) { this.error.set(GOOGLE_ERRORS[err] ?? 'auth.googleError.failed'); return; }
    if (!code) { this.error.set('auth.googleError.failed'); return; }

    // The code is single-use: drop it from the address bar before exchanging it.
    void this.router.navigate([], { queryParams: {}, replaceUrl: true });
    this.api.exchangeGoogleCode(code).subscribe({
      next: (res: AuthenticationResponse) => {
        this.auth.signIn(res);
        this.auth.refresh().subscribe({ error: () => undefined });
        this.toast.success('auth.welcomeBack', { name: res.fullName.split(' ')[0] });
        // Google sign-in always lands on the homepage; each user's own space stays reachable
        // from the header according to their roles (route guards are unchanged).
        void this.router.navigateByUrl(GOOGLE_SIGN_IN_LANDING, { replaceUrl: true });
      },
      error: () => this.error.set('auth.googleError.expired'),
    });
  }
}

const GOOGLE_ERRORS: Record<string, string> = {
  cancelled: 'auth.googleError.cancelled',
  failed: 'auth.googleError.failed',
  suspended: 'apiErr.accountSuspended',
  unverified: 'auth.googleError.unverified',
};

/**
 * An existing JobForMe account already uses the Google email but isn't linked to Google.
 * The email alone doesn't prove the account is yours, so its password is required once;
 * after that, "Continue with Google" signs straight in. (Status link_required from the backend.)
 */
@Component({
  selector: 'app-google-link',
  imports: [RouterLink, ReactiveFormsModule, TranslocoDirective, Icon, FieldError],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="auth" *transloco="let t">
      <div class="panel">
        <div class="box">
          <div>
            <h1>{{ t('auth.googleLinkTitle') }}</h1>
            <p class="lead">{{ t('auth.googleLinkLead') }}</p>
          </div>
          @if (!ended()) {
            <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
              <div class="field">
                <label class="label" for="link-pw">{{ t('auth.password') }}</label>
                <input id="link-pw" class="input" type="password" formControlName="password" autocomplete="current-password" aria-describedby="e-link-pw" />
                <app-field-error id="e-link-pw" [control]="form.controls.password" [submitted]="submitted()" />
              </div>
              @if (error()) { <p class="form-error" role="alert"><app-icon name="alert" [size]="16" /> {{ t(error()!) }}</p> }
              <button type="submit" class="btn btn-primary btn-lg btn-block" [disabled]="busy()" [attr.aria-busy]="busy()">
                @if (busy()) { <span class="spinner" aria-hidden="true"></span> } {{ t('auth.googleLinkCta') }}
              </button>
            </form>
            <p class="alt">{{ t('auth.googleLinkNotYou') }}</p>
          } @else {
            <p class="form-error" role="alert"><app-icon name="alert" [size]="16" /> {{ t(error() ?? 'apiErr.googleSession') }}</p>
          }
          <a routerLink="/login" class="btn btn-outline btn-block">{{ t('auth.backToLogin') }}</a>
        </div>
      </div>
    </section>
  `,
  styles: AUTH_STYLES,
})
export class GoogleLink {
  private readonly fb = inject(FormBuilder);
  private readonly api = inject(AuthApi);
  private readonly auth = inject(AuthStore);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  protected readonly busy = signal(false);
  protected readonly submitted = signal(false);
  protected readonly error = signal<string | null>(null);
  /** The pending Google sign-in is over (expired, too many attempts or not linkable): start again. */
  protected readonly ended = signal(false);
  protected readonly form = this.fb.nonNullable.group({ password: ['', [Validators.required, Validators.maxLength(72)]] });

  protected submit() {
    this.submitted.set(true);
    this.error.set(null);
    if (this.form.invalid || this.busy()) return;
    this.busy.set(true);
    this.api.linkGoogleAccount(this.form.getRawValue().password).subscribe({
      next: (res) => {
        this.auth.signIn(res);
        this.toast.success('auth.googleLinked', { name: res.fullName.split(' ')[0] });
        void this.router.navigateByUrl(GOOGLE_SIGN_IN_LANDING, { replaceUrl: true });
      },
      error: (e) => {
        this.busy.set(false);
        this.form.controls.password.reset('');
        this.error.set(authError(e));
        // Only a wrong password (400) lets the user try again; anything else ends this sign-in.
        if (!(e instanceof AppError) || e.status !== 400) this.ended.set(true);
      },
    });
  }
}
