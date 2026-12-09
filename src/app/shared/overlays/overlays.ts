import {
  ChangeDetectionStrategy, Component, ElementRef, booleanAttribute, effect, inject, input, signal, viewChild,
} from '@angular/core';
import { TranslocoDirective } from '@jsverse/transloco';
import { LanguageService } from '../../core/i18n/language.service';
import { ConfirmService } from '../../core/ui/confirm.service';
import { ToastService } from '../../core/ui/toast.service';
import { Icon } from '../icon/icon';

/** Toast stack in an aria-live region, so screen readers announce success and error messages. */
@Component({
  selector: 'app-toasts',
  imports: [TranslocoDirective, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="toasts" aria-live="polite" aria-atomic="false" *transloco="let t">
      @for (toast of service.toasts(); track toast.id) {
        <div class="toast" [class]="'toast ' + toast.kind" [attr.role]="toast.kind === 'error' ? 'alert' : 'status'">
          <app-icon [name]="toast.kind === 'success' ? 'check-circle' : toast.kind === 'error' ? 'alert' : 'info'" [size]="20" />
          <span>{{ t(toast.key, toast.params ?? {}) }}</span>
          <button type="button" class="close" (click)="service.dismiss(toast.id)" [attr.aria-label]="t('actions.close')">
            <app-icon name="x" [size]="16" />
          </button>
        </div>
      }
    </div>
  `,
  styles: `
    .toasts { position: fixed; z-index: 900; right: 16px; bottom: 16px; left: 16px; display: grid; gap: 10px; justify-items: end; pointer-events: none; }
    .toast {
      pointer-events: auto; display: flex; align-items: center; gap: 10px; max-width: 420px; width: 100%;
      padding: 12px 12px 12px 16px; border-radius: 12px; background: var(--navy-700); color: #fff;
      box-shadow: var(--shadow-lg); font-size: 14px; animation: in .25s ease;
      border-left: 5px solid var(--sky-400);
    }
    .toast.success { border-left-color: #3DDC97; }
    .toast.error { border-left-color: #FF6B78; }
    .toast span { flex: 1; min-width: 0; overflow-wrap: anywhere; }
    .toast app-icon { flex: none; }
    .close { flex: none; border: 0; background: transparent; color: #fff; opacity: .8; cursor: pointer; padding: 10px; margin: -4px 0; border-radius: 8px; display: grid; }
    .close:hover { opacity: 1; background: rgba(255,255,255,.1); }
    @keyframes in { from { transform: translateY(10px); opacity: 0; } }
  `,
})
export class Toasts {
  protected readonly service = inject(ToastService);
}

/**
 * Confirmation dialog built on the native <dialog> element: focus moves into it and is
 * trapped while it's open, Escape cancels, and focus goes back to the trigger on close.
 */
@Component({
  selector: 'app-confirm-dialog',
  imports: [TranslocoDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <dialog #dlg class="modal" (cancel)="onCancel($event)" aria-labelledby="confirm-title" aria-describedby="confirm-msg" *transloco="let t">
      @if (req(); as r) {
        <form method="dialog" class="box" (submit)="$event.preventDefault(); answer(true)">
          <h2 id="confirm-title">{{ t(r.titleKey) }}</h2>
          <p id="confirm-msg">{{ t(r.messageKey, r.params ?? {}) }}</p>
          @if (r.inputLabelKey) {
            <div class="field">
              <label class="label" for="overlays-field">{{ t(r.inputLabelKey) }}</label>
              <textarea id="overlays-field" class="textarea" rows="3" [attr.maxlength]="r.inputMaxLength ?? 500" [value]="text()" (input)="text.set($any($event.target).value)"></textarea>
              <span class="hint">{{ text().length }} / {{ r.inputMaxLength ?? 500 }}</span>
            </div>
          }
          <div class="btns">
            <button type="button" class="btn btn-ghost" (click)="answer(false)">{{ t(r.cancelKey ?? 'actions.cancel') }}</button>
            <button type="submit" class="btn" [class.btn-danger]="r.tone === 'danger'" [class.btn-primary]="r.tone !== 'danger'">
              {{ t(r.confirmKey ?? 'actions.confirm') }}
            </button>
          </div>
        </form>
      }
    </dialog>
  `,
  styles: `
    .box { padding: 24px; display: grid; gap: 14px; }
    @media (max-width: 479px) {
      .box { padding: 20px 18px; }
      /* Phones: full-width buttons, the main action on top. */
      .btns { flex-direction: column-reverse; }
      .btns .btn { width: 100%; }
    }
    h2 { font-size: 20px; font-weight: 800; }
    p { color: var(--ink-soft); }
    .btns { display: flex; justify-content: flex-end; gap: 10px; flex-wrap: wrap; margin-top: 6px; }
  `,
})
export class ConfirmDialog {
  private readonly service = inject(ConfirmService);
  private readonly dlg = viewChild<ElementRef<HTMLDialogElement>>('dlg');
  protected readonly req = this.service.current;
  protected readonly text = signal('');

  constructor() {
    effect(() => {
      const el = this.dlg()?.nativeElement;
      if (!el) return;
      if (this.req() && !el.open) {
        this.text.set('');
        el.showModal();
      } else if (!this.req() && el.open) {
        el.close();
      }
    });
  }

  protected onCancel(e: Event) {
    e.preventDefault();
    this.answer(false);
  }

  protected answer(confirmed: boolean) {
    this.service.close({ confirmed, text: this.text().trim() });
  }
}

/** FR / EN switch. Changes the interface language straight away and remembers the choice. */
@Component({
  selector: 'app-lang-switch',
  imports: [TranslocoDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="ls" role="group" [attr.aria-label]="t('lang.label')" [class.dark]="dark()" *transloco="let t">
      <button type="button" [attr.aria-pressed]="lang.current() === 'fr'" (click)="lang.use('fr')" lang="fr" [attr.aria-label]="t('lang.fr')">FR</button>
      <button type="button" [attr.aria-pressed]="lang.current() === 'en'" (click)="lang.use('en')" lang="en" [attr.aria-label]="t('lang.en')">EN</button>
    </div>
  `,
  styles: `
    .ls { display: inline-flex; padding: 3px; border-radius: 999px; background: rgba(11,44,110,.08); }
    button { border: 0; background: transparent; font-family: var(--font-display); font-weight: 700; font-size: 12px;
      padding: 5px 10px; border-radius: 999px; cursor: pointer; color: var(--navy-700); min-width: 36px; min-height: 30px; }
    /* Touch screens: a comfortable finger target (the desktop size stays compact). */
    @media (pointer: coarse) { button { min-width: 44px; min-height: 40px; font-size: 13px; } }
    button[aria-pressed='true'] { background: var(--navy-700); color: #fff; }
    .dark { background: rgba(255,255,255,.12); }
    .dark button { color: #fff; }
    .dark button[aria-pressed='true'] { background: var(--yellow-500); color: var(--navy-700); }
  `,
})
export class LangSwitch {
  protected readonly lang = inject(LanguageService);
  readonly dark = input(false, { transform: booleanAttribute });
}
