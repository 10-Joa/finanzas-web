import { Component, inject } from '@angular/core';
import { ResendEmail } from '../auth/resend-email';
import { Session } from '../auth/session';

/** Franja sobre las páginas mientras falte confirmar el correo. */
@Component({
  selector: 'app-email-notice',
  imports: [ResendEmail],
  template: `
    @if (session.user()?.emailVerified === false) {
      <aside class="notice" aria-label="Confirma tu correo">
        <p>Confirma tu correo para invitar y aceptar invitaciones. Te enviamos un enlace.</p>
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
  protected readonly session = inject(Session);
}
