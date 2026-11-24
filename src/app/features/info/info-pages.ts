import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco';
import { APP_CONFIG } from '../../core/config/app-config';
import { AuthStore } from '../../core/auth/auth.store';
import { Icon } from '../../shared/icon/icon';
import { FieldError } from '../../shared/ui/ui';

/** Page 6 — How JobForMe works: the customer journey, the provider journey and the credit rules. */
@Component({
  selector: 'app-how-it-works',
  imports: [RouterLink, TranslocoDirective, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ng-container *transloco="let t">
      <section class="page-hero">
        <div class="container">
          <nav class="breadcrumb" [attr.aria-label]="t('a11y.breadcrumb')"><a routerLink="/">{{ t('nav.home') }}</a> / <span>{{ t('how.title') }}</span></nav>
          <h1>{{ t('how.heroTitle') }} <em>{{ t('how.heroAccent') }}</em></h1>
          <p>{{ t('how.lead') }}</p>
        </div>
      </section>

      <section class="container section">
        <div class="two">
          <article class="journey card">
            <img src="/images/categories/cleaning.jpg" alt="" width="800" height="600" loading="lazy" />
            <div class="jb">
              <span class="badge badge-info"><app-icon name="briefcase" [size]="14" /> {{ t('role.CUSTOMER') }}</span>
              <h2>{{ t('how.clientTitle') }}</h2>
              <ol class="steps">@for (s of clientSteps; track s; let i = $index) { <li><span class="n">{{ i + 1 }}</span><span>{{ t(s) }}</span></li> }</ol>
              <p class="tag-ok"><app-icon name="check-circle" [size]="18" /> {{ t('how.clientFree') }}</p>
              <a routerLink="/register" class="btn btn-primary">{{ t('how.clientCta') }}</a>
            </div>
          </article>
          <article class="journey card">
            <img src="/images/categories/electricity.jpg" alt="" width="800" height="600" loading="lazy" />
            <div class="jb">
              <span class="badge badge-yellow"><app-icon name="wrench" [size]="14" /> {{ t('role.SERVICE_PROVIDER') }}</span>
              <h2>{{ t('how.providerTitle') }}</h2>
              <ol class="steps">@for (s of providerSteps; track s; let i = $index) { <li><span class="n">{{ i + 1 }}</span><span>{{ t(s) }}</span></li> }</ol>
              <p class="tag-ok"><app-icon name="coins" [size]="18" /> {{ t('how.providerCredits') }}</p>
              <a routerLink="/register" class="btn btn-yellow">{{ t('how.providerCta') }}</a>
            </div>
          </article>
        </div>
      </section>

      <section class="rules">
        <div class="container">
          <h2 class="section-title light">{{ t('how.rulesTitle') }}</h2>
          <p class="section-lead light">{{ t('how.rulesLead') }}</p>
          <ul class="rule-grid">
            @for (r of rules; track r.key) {
              <li><app-icon [name]="r.icon" [size]="26" /><strong>{{ t(r.key + 'T') }}</strong><span>{{ t(r.key + 'D') }}</span></li>
            }
          </ul>
        </div>
      </section>

      <section class="container section">
        <h2 class="section-title">{{ t('how.trustTitle') }}</h2>
        <ul class="trust-grid">
          @for (r of trust; track r.key) {
            <li class="card card-pad"><app-icon [name]="r.icon" [size]="26" /><h3>{{ t(r.key + 'T') }}</h3><p>{{ t(r.key + 'D') }}</p></li>
          }
        </ul>
        <div class="cta-row">
          <a routerLink="/jobs" class="btn btn-primary btn-lg">{{ t('how.ctaJobs') }}</a>
          <a routerLink="/contact" class="btn btn-outline btn-lg">{{ t('how.ctaHelp') }}</a>
        </div>
      </section>
    </ng-container>
  `,
  styleUrl: './info-pages.css',
})
export class HowItWorks {
  protected readonly clientSteps = ['how.c1', 'how.c2', 'how.c3', 'how.c4'];
  protected readonly providerSteps = ['how.p1', 'how.p2', 'how.p3', 'how.p4'];
  protected readonly rules = [
    { icon: 'eye', key: 'how.r1' }, { icon: 'coins', key: 'how.r2' }, { icon: 'smartphone', key: 'how.r3' },
    { icon: 'shield-check', key: 'how.r4' }, { icon: 'message', key: 'how.r5' }, { icon: 'refresh', key: 'how.r6' },
  ];
  protected readonly trust = [
    { icon: 'badge-check', key: 'how.t1' }, { icon: 'star', key: 'how.t2' }, { icon: 'file-text', key: 'how.t3' },
  ];
}

/** Page 7 — About JobForMe. */
@Component({
  selector: 'app-about',
  imports: [RouterLink, TranslocoDirective, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ng-container *transloco="let t">
      <section class="page-hero">
        <div class="container">
          <nav class="breadcrumb" [attr.aria-label]="t('a11y.breadcrumb')"><a routerLink="/">{{ t('nav.home') }}</a> / <span>{{ t('nav.about') }}</span></nav>
          <h1>{{ t('about.title') }} <em>{{ t('about.titleAccent') }}</em></h1>
          <p>{{ t('about.lead') }}</p>
        </div>
      </section>

      <section class="container section story">
        <div>
          <p class="eyebrow">{{ t('about.storyEyebrow') }}</p>
          <h2 class="section-title">{{ t('about.storyTitle') }}</h2>
          <p class="body-txt">{{ t('about.story1') }}</p>
          <p class="body-txt">{{ t('about.story2') }}</p>
        </div>
        <img src="/images/categories/sewing.jpg" alt="" width="800" height="600" loading="lazy" />
      </section>

      <section class="values-band">
        <div class="container">
          <h2 class="section-title light">{{ t('about.valuesTitle') }}</h2>
          <ul class="rule-grid">
            @for (v of values; track v.key) {
              <li><app-icon [name]="v.icon" [size]="26" /><strong>{{ t(v.key + 'T') }}</strong><span>{{ t(v.key + 'D') }}</span></li>
            }
          </ul>
        </div>
      </section>

      <section class="container section">
        <h2 class="section-title">{{ t('about.forWhoTitle') }}</h2>
        <div class="two">
          <div class="card card-pad who"><app-icon name="home" [size]="28" /><h3>{{ t('about.forClientsT') }}</h3><p>{{ t('about.forClientsD') }}</p></div>
          <div class="card card-pad who"><app-icon name="wrench" [size]="28" /><h3>{{ t('about.forProvidersT') }}</h3><p>{{ t('about.forProvidersD') }}</p></div>
        </div>
        <div class="card card-pad company">
          <img src="/images/brand/jobforme-logo.png" alt="JobForMe" width="200" height="56" />
          <p>{{ t('about.company') }}</p>
        </div>
        <div class="cta-row">
          <a routerLink="/register" class="btn btn-primary btn-lg">{{ t('footer.createAccount') }}</a>
          <a routerLink="/how-it-works" class="btn btn-outline btn-lg">{{ t('how.title') }}</a>
        </div>
      </section>
    </ng-container>
  `,
  styleUrl: './info-pages.css',
})
export class About {
  protected readonly values = [
    { icon: 'map-pin', key: 'about.v1' }, { icon: 'shield-check', key: 'about.v2' },
    { icon: 'handshake', key: 'about.v3' }, { icon: 'star', key: 'about.v4' },
  ];
}

/** Page 8 — Contact and help: questions answered from the platform rules, plus a message form. */
@Component({
  selector: 'app-contact',
  imports: [RouterLink, TranslocoDirective, Icon, ReactiveFormsModule, FieldError],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ng-container *transloco="let t">
      <section class="page-hero">
        <div class="container">
          <nav class="breadcrumb" [attr.aria-label]="t('a11y.breadcrumb')"><a routerLink="/">{{ t('nav.home') }}</a> / <span>{{ t('nav.contact') }}</span></nav>
          <h1>{{ t('contact.title') }} <em>{{ t('contact.titleAccent') }}</em></h1>
          <p>{{ t('contact.lead') }}</p>
        </div>
      </section>

      <section class="container section contact">
        <div>
          <h2 class="section-title">{{ t('contact.faqTitle') }}</h2>
          <div class="faq">
            @for (q of faq; track q) {
              <details class="card">
                <summary>{{ t(q + 'Q') }} <app-icon name="chevron-down" [size]="18" /></summary>
                <p>{{ t(q + 'A') }}</p>
              </details>
            }
          </div>
        </div>

        <aside class="stack">
          <div class="card card-pad quick">
            <h2 class="card-title">{{ t('contact.quickTitle') }}</h2>
            <ul>
              @if (auth.isAuthenticated()) {
                <li><a [routerLink]="auth.homeUrl()"><app-icon name="home" [size]="18" /> {{ t('contact.qSpace') }}</a></li>
                <li><a routerLink="/account/settings"><app-icon name="settings" [size]="18" /> {{ t('contact.qAccount') }}</a></li>
                <li><a routerLink="/account/notifications"><app-icon name="bell" [size]="18" /> {{ t('contact.qNotifications') }}</a></li>
              } @else {
                <li><a routerLink="/login"><app-icon name="user" [size]="18" /> {{ t('nav.login') }}</a></li>
                <li><a routerLink="/register"><app-icon name="plus" [size]="18" /> {{ t('footer.createAccount') }}</a></li>
              }
              <li><a routerLink="/how-it-works"><app-icon name="info" [size]="18" /> {{ t('how.title') }}</a></li>
            </ul>
          </div>

          @if (supportEmail) {
            <form class="card card-pad" [formGroup]="form" (ngSubmit)="send()" novalidate>
              <h2 class="card-title">{{ t('contact.formTitle') }}</h2>
              <p class="muted small">{{ t('contact.formLead') }}</p>
              <div class="field"><label class="label" for="info-pages-name">{{ t('contact.name') }}</label>
                <input id="info-pages-name" class="input" formControlName="name" autocomplete="name" aria-describedby="err-name" />
                <app-field-error id="err-name" [control]="form.controls.name" [submitted]="submitted()" />
              </div>
              <label class="field"><span class="label">{{ t('contact.subject') }}</span>
                <select class="select" formControlName="subject">
                  @for (s of subjects; track s) { <option [value]="s">{{ t('contact.subjects.' + s) }}</option> }
                </select>
              </label>
              <div class="field"><label class="label" for="info-pages-message">{{ t('contact.message') }}</label>
                <textarea id="info-pages-message" class="textarea" rows="5" formControlName="message" maxlength="1000" aria-describedby="err-msg"></textarea>
                <app-field-error id="err-msg" [control]="form.controls.message" [submitted]="submitted()" />
              </div>
              <button type="submit" class="btn btn-primary btn-block"><app-icon name="send" [size]="18" /> {{ t('contact.send') }}</button>
              <p class="hint">{{ t('contact.mailHint') }}</p>
            </form>
          } @else {
            <div class="card card-pad">
              <h2 class="card-title">{{ t('contact.accountHelpTitle') }}</h2>
              <p class="muted">{{ t('contact.accountHelpText') }}</p>
            </div>
          }
        </aside>
      </section>
    </ng-container>
  `,
  styleUrl: './info-pages.css',
})
export class Contact {
  private readonly fb = inject(FormBuilder);
  private readonly transloco = inject(TranslocoService);
  protected readonly auth = inject(AuthStore);
  protected readonly supportEmail = inject(APP_CONFIG).supportEmail;
  protected readonly faq = ['contact.f1', 'contact.f2', 'contact.f3', 'contact.f4', 'contact.f5', 'contact.f6', 'contact.f7', 'contact.f8'];
  protected readonly subjects = ['account', 'jobs', 'credits', 'other'];
  protected readonly submitted = signal(false);
  protected readonly form = this.fb.nonNullable.group({
    name: [this.auth.user()?.fullName ?? '', [Validators.required, Validators.maxLength(100)]],
    subject: ['account'],
    message: ['', [Validators.required, Validators.minLength(10), Validators.maxLength(1000)]],
  });
  protected readonly mailto = computed(() => '');

  /** Opens the visitor's email application with the message filled in. */
  protected send() {
    this.submitted.set(true);
    if (this.form.invalid) return;
    const v = this.form.getRawValue();
    const subject = `JobForMe – ${this.transloco.translate('contact.subjects.' + v.subject)}`;
    const body = `${v.message}\n\n— ${v.name}`;
    window.location.href = `mailto:${this.supportEmail}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  }
}
