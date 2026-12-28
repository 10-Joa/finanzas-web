import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { EmailConfirmation } from '../../core/auth/email-confirmation';
import { LinkTokens } from '../../core/auth/link-tokens';
import { ResendEmail } from '../../core/auth/resend-email';
import { Session } from '../../core/auth/session';
import { ApiError } from '../../core/http/api-error';
import { ActiveWorkspace } from '../../core/workspace/active-workspace';
import { ErrorMessage } from '../../shared/ui/error-message';
import { PageHeader } from '../../shared/ui/page-header';
import { Value, texts } from '../../shared/i18n/language';

const TEXT = texts({
  es: {
    emailConfirmed: 'Correo confirmado',
    youCanNowEnterThe: 'Ya puedes entrar al espacio que comparten contigo.',
    yourAccountIsReadyYou:
      'Tu cuenta está lista. Ya puedes invitar a otras personas y aceptar invitaciones.',
    enterTheSharedSpace: 'Entrar al espacio compartido',
    goToMySummary: 'Ir a mi Resumen',
    createMyFirstSpace: 'Crear mi primer espacio',
    confirmYourEmail: 'Confirma tu correo',
    tryAgain: 'Reintentar',
    confirmingYourEmail: 'Confirmando tu correo…',
    thisLinkNoLongerWorks: 'Este enlace ya no sirve',
    itExpiresAfter24Hours:
      'Caduca a las 24 horas, se usa una sola vez y solo con la cuenta que lo pidió.',
    youreSignedInAs: (email: Value) => `Entraste como ${email}.`,
    continueWithoutConfirming: 'Seguir sin confirmar',
  },
  en: {
    emailConfirmed: 'Email confirmed',
    youCanNowEnterThe: 'You can now enter the space shared with you.',
    yourAccountIsReadyYou:
      'Your account is ready. You can now invite people and accept invitations.',
    enterTheSharedSpace: 'Enter the shared space',
    goToMySummary: 'Go to my Summary',
    createMyFirstSpace: 'Create my first space',
    confirmYourEmail: 'Confirm your email',
    tryAgain: 'Try again',
    confirmingYourEmail: 'Confirming your email…',
    thisLinkNoLongerWorks: 'This link no longer works',
    itExpiresAfter24Hours:
      'It expires after 24 hours and works only once, only with the account that requested it.',
    youreSignedInAs: (email: Value) => `You’re signed in as ${email}.`,
    continueWithoutConfirming: 'Continue without confirming',
  },
});

/** Destino del enlace del correo: `/verify-email#token=…`. El servidor exige la sesión de esa misma cuenta. */
@Component({
  selector: 'app-verify-email-page',
  imports: [ErrorMessage, PageHeader, ResendEmail, RouterLink],
  template: `
    @if (session.user()?.emailVerified) {
      <div role="status">
        <app-page-header
          [heading]="t.emailConfirmed"
          [subtitle]="joining() ? t.youCanNowEnterThe : t.yourAccountIsReadyYou"
        />
      </div>
      <div class="form">
        @if (joining()) {
          <button type="button" class="btn btn-primary" (click)="join()">
            {{ t.enterTheSharedSpace }}
          </button>
        } @else {
          <a class="btn btn-primary" routerLink="/">
            {{ active.all().length > 0 ? t.goToMySummary : t.createMyFirstSpace }}
          </a>
        }
      </div>
    } @else if (error(); as failure) {
      <app-page-header [heading]="t.confirmYourEmail" />
      <div class="form">
        <app-error-message [error]="failure" />
        <button type="button" class="btn btn-primary" (click)="confirm()">{{ t.tryAgain }}</button>
      </div>
    } @else if (links.verification()) {
      <app-page-header [heading]="t.confirmingYourEmail" />
    } @else {
      <div role="status">
        <app-page-header [heading]="t.thisLinkNoLongerWorks" [subtitle]="t.itExpiresAfter24Hours" />
      </div>
      <p>{{ t.youreSignedInAs(session.user()?.email ?? '') }}</p>
      <div class="form">
        <app-resend-email />
        <a class="link" routerLink="/">{{ t.continueWithoutConfirming }}</a>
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
  protected readonly t = TEXT;
  private readonly confirmation = inject(EmailConfirmation);
  private readonly router = inject(Router);
  protected readonly links = inject(LinkTokens);
  protected readonly session = inject(Session);
  protected readonly active = inject(ActiveWorkspace);
  protected readonly joining = computed(() => this.links.invitation()?.accept === true);
  protected readonly error = signal<ApiError | null>(null);

  constructor() {
    // También si se abre otro enlace en esta misma pestaña
    effect(() => {
      if (this.links.verification()) {
        untracked(() => void this.confirm());
      }
    });
  }

  /** Creó la cuenta para unirse a un espacio: allí se termina. */
  protected join(): void {
    void this.router.navigateByUrl('/invitations', { state: { joining: true } });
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
