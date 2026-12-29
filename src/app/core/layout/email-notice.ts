import { Component, inject } from '@angular/core';
import { ResendEmail } from '../auth/resend-email';
import { Session } from '../auth/session';
import { texts } from '../../shared/i18n/language';

const TEXT = texts({
  es: {
    confirmYourEmail: 'Confirma tu correo',
    confirmYourEmailToSend:
      'Confirma tu correo para invitar, aceptar invitaciones y subir o descargar archivos. Te enviamos un enlace.',
  },
  en: {
    confirmYourEmail: 'Confirm your email',
    confirmYourEmailToSend:
      'Confirm your email to send and accept invitations, and to upload or download files. We sent you a link.',
  },
});

/** Franja sobre las páginas mientras falte confirmar el correo. */
@Component({
  selector: 'app-email-notice',
  imports: [ResendEmail],
  template: `
    @if (session.user()?.emailVerified === false) {
      <aside class="notice" [attr.aria-label]="t.confirmYourEmail">
        <p>{{ t.confirmYourEmailToSend }}</p>
        <app-resend-email />
      </aside>
    }
  `,
  styles: `
    aside {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-2) var(--space-4);
      margin-block-end: var(--space-4);
    }
    p {
      flex: 1 1 14rem;
    }
  `,
})
export class EmailNotice {
  protected readonly t = TEXT;
  protected readonly session = inject(Session);
}
