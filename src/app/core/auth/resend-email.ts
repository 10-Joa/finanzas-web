import { Component, inject, signal } from '@angular/core';
import { ApiError } from '../http/api-error';
import { EmailConfirmation } from './email-confirmation';
import { Session } from './session';
import { Value, texts } from '../../shared/i18n/language';

const TEXT = texts({
  es: {
    sending: 'Enviando…',
    resendEmail: 'Reenviar correo',
    weSentAnotherLinkTo: (email: Value) => `Te enviamos otro enlace a ${email}.`,
    yourEmail: 'tu correo',
    weCouldntSendItTry: 'No pudimos enviarlo. Inténtalo más tarde.',
  },
  en: {
    sending: 'Sending…',
    resendEmail: 'Resend email',
    weSentAnotherLinkTo: (email: Value) => `We sent another link to ${email}.`,
    yourEmail: 'your email',
    weCouldntSendItTry: 'We couldn’t send it. Try again later.',
  },
});

/** Botón para recibir otro enlace de confirmación. Al volver a la app comprueba si ya se confirmó en otro equipo. */
@Component({
  selector: 'app-resend-email',
  host: { '(document:visibilitychange)': 'check()' },
  template: `
    <button type="button" class="btn" [attr.aria-disabled]="busy() || null" (click)="resend()">
      {{ busy() ? t.sending : t.resendEmail }}
    </button>
    <p role="status">{{ message() }}</p>
  `,
  styles: `
    p {
      font-size: var(--text-sm);
    }
    p:not(:empty) {
      margin-block-start: var(--space-1);
    }
  `,
})
export class ResendEmail {
  protected readonly t = TEXT;
  private readonly confirmation = inject(EmailConfirmation);
  private readonly session = inject(Session);
  protected readonly busy = signal(false);
  protected readonly message = signal('');

  protected check(): void {
    if (document.visibilityState === 'visible' && this.session.user()?.emailVerified === false) {
      void this.confirmation.check();
    }
  }

  protected async resend(): Promise<void> {
    if (this.busy()) {
      return;
    }
    this.busy.set(true);
    this.message.set('');
    try {
      if (await this.confirmation.resend()) {
        this.message.set(TEXT.weSentAnotherLinkTo(this.session.user()?.email ?? TEXT.yourEmail));
      } else {
        this.message.set(TEXT.weCouldntSendItTry);
        await this.confirmation.check();
      }
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      this.message.set(error.message);
    } finally {
      this.busy.set(false);
    }
  }
}
