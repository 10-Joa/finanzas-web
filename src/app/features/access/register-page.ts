import { Component, inject } from '@angular/core';
import { FormField, FormRoot, email, required } from '@angular/forms/signals';
import { RouterLink } from '@angular/router';
import { Account } from '../../core/auth/account';
import { apiForm } from '../../core/forms/api-form';
import { newPassword, repeatedPassword } from '../../core/forms/password-rules';
import { ErrorMessage } from '../../shared/ui/error-message';
import { Control, Field } from '../../shared/ui/field';
import { PageHeader } from '../../shared/ui/page-header';
import { SubmitButton } from '../../shared/ui/submit-button';
import { texts } from '../../shared/i18n/language';

const TEXT = texts({
  es: {
    createAccount: 'Crear cuenta',
    startTrackingYourFinances: 'Empieza a llevar tus finanzas',
    yourName: 'Tu nombre',
    forExampleAna: 'Ej.: Ana Torres',
    email: 'Correo',
    passwordAtLeast8Characters: 'Contraseña (mínimo 8 caracteres)',
    repeatPassword: 'Repetir contraseña',
    nextYoullCreateYourFirst:
      'Después creas tu primer espacio, con el nombre y las secciones que quieras. Tu nombre sale en el historial de cambios; lo puedes cambiar en Ajustes.',
    alreadyHaveAnAccount: '¿Ya tienes cuenta?',
    signIn: 'Entrar',
    enterYourName: 'Escribe tu nombre.',
    enterYourEmail: 'Escribe tu correo.',
    thatEmailDoesntLookValid: 'Ese correo no parece válido.',
    emailExample: 'tu@correo.com',
  },
  en: {
    createAccount: 'Create account',
    startTrackingYourFinances: 'Start tracking your finances',
    yourName: 'Your name',
    forExampleAna: 'E.g. Ana Torres',
    email: 'Email',
    passwordAtLeast8Characters: 'Password (at least 8 characters)',
    repeatPassword: 'Repeat password',
    nextYoullCreateYourFirst:
      'Next you’ll create your first space, with the name and sections you want. Your name appears in the change history; you can change it in Settings.',
    alreadyHaveAnAccount: 'Already have an account?',
    signIn: 'Sign in',
    enterYourName: 'Enter your name.',
    enterYourEmail: 'Enter your email.',
    thatEmailDoesntLookValid: 'That email doesn’t look valid.',
    emailExample: 'you@example.com',
  },
});

@Component({
  selector: 'app-register-page',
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
    <app-page-header [heading]="t.createAccount" [subtitle]="t.startTrackingYourFinances" />
    <form class="form" [formRoot]="form.fields">
      <app-field [label]="t.yourName">
        <input
          appControl
          autocomplete="name"
          [placeholder]="t.forExampleAna"
          [formField]="form.fields.name"
        />
      </app-field>
      <app-field [label]="t.email">
        <input
          appControl
          type="email"
          autocomplete="username"
          [placeholder]="t.emailExample"
          [formField]="form.fields.email"
        />
      </app-field>
      <app-field [label]="t.passwordAtLeast8Characters">
        <input
          appControl
          type="password"
          autocomplete="new-password"
          [formField]="form.fields.password"
        />
      </app-field>
      <app-field [label]="t.repeatPassword">
        <input
          appControl
          type="password"
          autocomplete="new-password"
          [formField]="form.fields.repeated"
        />
      </app-field>
      <app-error-message [error]="form.error()" />
      <app-submit-button [label]="t.createAccount" [busy]="form.busy()" [wait]="form.wait()" />
    </form>
    <p class="hint">
      {{ t.nextYoullCreateYourFirst }}
    </p>
    <p class="links">
      {{ t.alreadyHaveAnAccount }}
      <a class="link" routerLink="/login" queryParamsHandling="preserve">{{ t.signIn }}</a>
    </p>
  `,
})
export class RegisterPage {
  protected readonly t = TEXT;
  private readonly account = inject(Account);
  protected readonly form = apiForm({
    initial: { name: '', email: '', password: '', repeated: '' },
    rules: (path) => {
      required(path.name, { message: TEXT.enterYourName });
      required(path.email, { message: TEXT.enterYourEmail });
      email(path.email, { message: TEXT.thatEmailDoesntLookValid });
      newPassword(path.password);
      repeatedPassword(path.repeated, path.password);
    },
    fieldOfCode: { AUTH_EMAIL_TAKEN: 'email' },
    send: (person) =>
      this.account.register({
        name: person.name.trim(),
        email: person.email.trim(),
        password: person.password,
      }),
  });
}
