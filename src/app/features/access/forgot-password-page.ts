import { Component, inject, signal } from '@angular/core';
import { FormField, FormRoot, email, required } from '@angular/forms/signals';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { apiForm } from '../../core/forms/api-form';
import { Api } from '../../shared/api/api';
import { forgotPassword } from '../../shared/api/functions';
import { ErrorMessage } from '../../shared/ui/error-message';
import { Control, Field } from '../../shared/ui/field';
import { PageHeader } from '../../shared/ui/page-header';
import { SubmitButton } from '../../shared/ui/submit-button';
import { Toaster } from '../../shared/ui/toast';
import { texts } from '../../shared/i18n/language';

const TEXT = texts({
  es: {
    checkYourEmail: 'Revisa tu correo',
    ifYourEmailIsRegistered:
      'Si tu correo está registrado, te llegó un enlace para crear una contraseña nueva.',
    resetPassword: 'Recuperar contraseña',
    wellSendALinkTo: 'Te enviamos un enlace a tu correo',
    email: 'Correo',
    resendLink: 'Reenviar enlace',
    sendLink: 'Enviar enlace',
    itExpiresIn15Minutes:
      'Caduca en 15 minutos y sirve una sola vez. Si no lo ves, mira en el correo no deseado.',
    ifTheEmailExistsYoull:
      'Si el correo existe, te llegará un enlace. Caduca en 15 minutos y sirve una sola vez.',
    backToSignIn: 'Volver a entrar',
    enterYourEmail: 'Escribe tu correo.',
    thatEmailDoesntLookValid: 'Ese correo no parece válido.',
    doneWeRequestedAnotherLink: 'Listo. Pedimos otro enlace para tu correo.',
    emailExample: 'tu@correo.com',
  },
  en: {
    checkYourEmail: 'Check your email',
    ifYourEmailIsRegistered:
      'If there’s an account with your email, we sent you a link to create a new password.',
    resetPassword: 'Reset password',
    wellSendALinkTo: 'We’ll send a link to your email',
    email: 'Email',
    resendLink: 'Resend link',
    sendLink: 'Send link',
    itExpiresIn15Minutes:
      'It expires in 15 minutes and works only once. If you don’t see it, check your spam folder.',
    ifTheEmailExistsYoull:
      'If there’s an account with that email, you’ll get a link. It expires in 15 minutes and works only once.',
    backToSignIn: 'Back to sign in',
    enterYourEmail: 'Enter your email.',
    thatEmailDoesntLookValid: 'That email doesn’t look valid.',
    doneWeRequestedAnotherLink:
      'Done. If there’s an account with your email, you’ll get a new link.',
    emailExample: 'you@example.com',
  },
});

/** «Recuperar contraseña» y, al enviar, «Revisa tu correo». Nunca dice si el correo está registrado. */
@Component({
  selector: 'app-forgot-password-page',
  imports: [
    Control,
    ErrorMessage,
    Field,
    FormField,
    FormRoot,
    PageHeader,
    RouterLink,
    SubmitButton,
  ],
  template: `
    @if (sent()) {
      <div role="status">
        <app-page-header [heading]="t.checkYourEmail" [subtitle]="t.ifYourEmailIsRegistered" />
      </div>
    } @else {
      <app-page-header [heading]="t.resetPassword" [subtitle]="t.wellSendALinkTo" />
    }
    <form class="form" [formRoot]="form.fields">
      @if (!sent()) {
        <app-field [label]="t.email">
          <input
            appControl
            type="email"
            autocomplete="username"
            [placeholder]="t.emailExample"
            [formField]="form.fields.email"
          />
        </app-field>
      }
      <app-error-message [error]="form.error()" />
      <app-submit-button
        [label]="sent() ? t.resendLink : t.sendLink"
        [secondary]="sent()"
        [busy]="form.busy()"
        [wait]="form.wait()"
      />
    </form>
    <p class="hint">
      @if (sent()) {
        {{ t.itExpiresIn15Minutes }}
      } @else {
        {{ t.ifTheEmailExistsYoull }}
      }
    </p>
    <a class="link" routerLink="/login" queryParamsHandling="preserve">{{ t.backToSignIn }}</a>
  `,
})
export class ForgotPasswordPage {
  protected readonly t = TEXT;
  private readonly api = inject(Api);
  private readonly toaster = inject(Toaster);
  protected readonly sent = signal(false);
  protected readonly form = apiForm({
    initial: { email: '' },
    rules: (path) => {
      required(path.email, { message: TEXT.enterYourEmail });
      email(path.email, { message: TEXT.thatEmailDoesntLookValid });
    },
    send: async (value) => {
      await firstValueFrom(
        this.api.invoke(forgotPassword, { body: { email: value.email.trim() } }),
      );
      if (this.sent()) {
        this.toaster.show(TEXT.doneWeRequestedAnotherLink);
      }
      this.sent.set(true);
    },
  });
}
