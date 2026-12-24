import { Component, inject, signal } from '@angular/core';
import { ApiError } from '../http/api-error';
import { EmailConfirmation } from './email-confirmation';
import { Session } from './session';

/** Botón para recibir otro enlace de confirmación. Al volver a la app comprueba si ya se confirmó en otro equipo. */
@Component({
  selector: 'app-resend-email',
  host: { '(document:visibilitychange)': 'check()' },
  template: `
    <button type="button" class="btn" [attr.aria-disabled]="busy() || null" (click)="resend()">
      {{ busy() ? 'Enviando…' : 'Reenviar correo' }}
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
        this.message.set(`Te enviamos otro enlace a ${this.session.user()?.email ?? 'tu correo'}.`);
      } else {
        this.message.set('No pudimos enviarlo. Inténtalo más tarde.');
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
