import { Component, effect, inject, signal, untracked } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { EmailConfirmation } from '../../core/auth/email-confirmation';
import { LinkTokens } from '../../core/auth/link-tokens';
import { ResendEmail } from '../../core/auth/resend-email';
import { Session } from '../../core/auth/session';
import { ApiError } from '../../core/http/api-error';
import { ErrorMessage } from '../../shared/ui/error-message';
import { PageHeader } from '../../shared/ui/page-header';

/** Destino del enlace del correo: `/verify-email#token=…`. El servidor exige la sesión de esa misma cuenta. */
@Component({
  selector: 'app-verify-email-page',
  imports: [ErrorMessage, PageHeader, ResendEmail, RouterLink],
  template: `
    @if (session.user()?.emailVerified) {
      <div role="status">
        <app-page-header
          heading="Correo confirmado"
          subtitle="Ya puedes invitar a otras personas y aceptar invitaciones."
        />
      </div>
      <div class="form"><a class="btn btn-primary" routerLink="/">Continuar</a></div>
    } @else if (error(); as failure) {
      <app-page-header heading="Confirma tu correo" />
      <div class="form">
        <app-error-message [error]="failure" />
        <button type="button" class="btn btn-primary" (click)="confirm()">Reintentar</button>
      </div>
    } @else if (links.verification()) {
      <app-page-header heading="Confirmando tu correo…" />
    } @else {
      <div role="status">
        <app-page-header
          heading="Este enlace ya no sirve"
          subtitle="Caduca a las 24 horas, se usa una sola vez y solo con la cuenta que lo pidió."
        />
      </div>
      <p>Entraste como {{ session.user()?.email }}.</p>
      <div class="form">
        <app-resend-email />
        <a class="link" routerLink="/">Seguir sin confirmar</a>
      </div>
    }
  `,
  styles: `
    p {
      margin-block-end: var(--space-3);
      overflow-wrap: anywhere;
    }
  `,
})
export class VerifyEmailPage {
  private readonly confirmation = inject(EmailConfirmation);
  private readonly router = inject(Router);
  protected readonly links = inject(LinkTokens);
  protected readonly session = inject(Session);
  protected readonly error = signal<ApiError | null>(null);

  constructor() {
    // También si se abre otro enlace en esta misma pestaña
    effect(() => {
      if (this.links.verification()) {
        untracked(() => void this.confirm());
      }
    });
  }

  protected async confirm(): Promise<void> {
    const token = this.links.verification();
    if (!token) {
      return;
    }
    this.error.set(null);
    try {
      await this.confirmation.confirm(token);
      this.links.keepVerification(null);
      if (this.links.invitation()?.accept) {
        // Creó la cuenta para unirse a un espacio: allí se termina
        await this.router.navigateByUrl('/invitations', { state: { joining: true } });
      }
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      if (error.code === 'TOKEN_INVALID_OR_EXPIRED') {
        this.links.keepVerification(null);
      } else {
        this.error.set(error);
      }
    }
  }
}
