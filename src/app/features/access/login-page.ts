import { Component, inject } from '@angular/core';
import { FormField, FormRoot, required } from '@angular/forms/signals';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Account } from '../../core/auth/account';
import { Session } from '../../core/auth/session';
import { apiForm } from '../../core/forms/api-form';
import { ErrorMessage } from '../../shared/ui/error-message';
import { Control, Field } from '../../shared/ui/field';
import { PageHeader } from '../../shared/ui/page-header';
import { SubmitButton } from '../../shared/ui/submit-button';
import { texts } from '../../shared/i18n/language';

const TEXT = texts({
  es: {
    signInToYourSpace: 'Entra a tu espacio',
    yourSessionEndedSignIn: 'Tu sesión terminó. Vuelve a entrar.',
    signInToConfirmYour: 'Entra para confirmar tu correo.',
    email: 'Correo',
    password: 'Contraseña',
    signIn: 'Entrar',
    forgotYourPassword: '¿Olvidaste tu contraseña?',
    createAccount: 'Crear cuenta',
    enterYourEmail: 'Escribe tu correo.',
    enterYourPassword: 'Escribe tu contraseña.',
    emailExample: 'tu@correo.com',
  },
  en: {
    signInToYourSpace: 'Sign in to your space',
    yourSessionEndedSignIn: 'Your session expired. Sign in again.',
    signInToConfirmYour: 'Sign in to confirm your email.',
    email: 'Email',
    password: 'Password',
    signIn: 'Sign in',
    forgotYourPassword: 'Forgot your password?',
    createAccount: 'Create account',
    enterYourEmail: 'Enter your email.',
    enterYourPassword: 'Enter your password.',
    emailExample: 'you@example.com',
  },
});

@Component({
  selector: 'app-login-page',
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
    <app-page-header heading="Finanzas" [subtitle]="t.signInToYourSpace" />
    @if (session.closedBy() === 'server') {
      <p class="notice" role="status">{{ t.yourSessionEndedSignIn }}</p>
    } @else if (confirming) {
      <p class="notice" role="status">{{ t.signInToConfirmYour }}</p>
    }
    <form class="form" [formRoot]="form.fields">
      <app-field [label]="t.email">
        <input
          appControl
          type="email"
          autocomplete="username"
          [placeholder]="t.emailExample"
          [formField]="form.fields.email"
        />
      </app-field>
      <app-field [label]="t.password">
        <input
          appControl
          type="password"
          autocomplete="current-password"
          [formField]="form.fields.password"
        />
      </app-field>
      <app-error-message [error]="form.error()" />
      <app-submit-button [label]="t.signIn" [busy]="form.busy()" [wait]="form.wait()" />
    </form>
    <p class="links">
      <a class="link" routerLink="/forgot-password" queryParamsHandling="preserve">{{
        t.forgotYourPassword
      }}</a>
      <span aria-hidden="true">·</span>
      <a class="link" routerLink="/register" queryParamsHandling="preserve">{{
        t.createAccount
      }}</a>
    </p>
  `,
})
export class LoginPage {
  protected readonly t = TEXT;
  private readonly account = inject(Account);
  protected readonly session = inject(Session);
  /** Llega del enlace para confirmar el correo, que exige la sesión. */
  protected readonly confirming =
    inject(ActivatedRoute).snapshot.queryParamMap.get('returnUrl') === '/verify-email';
  protected readonly form = apiForm({
    initial: { email: '', password: '' },
    rules: (path) => {
      required(path.email, { message: TEXT.enterYourEmail });
      required(path.password, { message: TEXT.enterYourPassword });
    },
    send: ({ email, password }) => this.account.login({ email: email.trim(), password }),
  });
}
