import { Component, inject } from '@angular/core';
import { FormField, FormRoot, email, required } from '@angular/forms/signals';
import { RouterLink } from '@angular/router';
import { Account } from '../../core/auth/account';
import { apiForm } from '../../core/forms/api-form';
import { newPassword, repeatedPassword } from '../../core/forms/password-rules';
import { ErrorMessage } from '../../shared/ui/error-message';
import { Control, Field } from '../../shared/ui/field';
import { PageHeader } from '../../shared/ui/page-header';
import { deviceRegion } from '../../shared/format/zone-currency';
import { SubmitButton } from '../../shared/ui/submit-button';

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
    <app-page-header heading="Crear cuenta" subtitle="Empieza a llevar tus finanzas" />
    <form class="form" [formRoot]="form.fields">
      <app-field label="Tu nombre">
        <input
          appControl
          autocomplete="name"
          placeholder="Ej.: Ana Torres"
          [formField]="form.fields.name"
        />
      </app-field>
      <app-field label="Correo">
        <input
          appControl
          type="email"
          autocomplete="username"
          placeholder="tu@correo.com"
          [formField]="form.fields.email"
        />
      </app-field>
      <app-field label="Contraseña (mínimo 8 caracteres)">
        <input
          appControl
          type="password"
          autocomplete="new-password"
          [formField]="form.fields.password"
        />
      </app-field>
      <app-field label="Repetir contraseña">
        <input
          appControl
          type="password"
          autocomplete="new-password"
          [formField]="form.fields.repeated"
        />
      </app-field>
      <app-error-message [error]="form.error()" />
      <app-submit-button label="Crear cuenta" [busy]="form.busy()" [wait]="form.wait()" />
    </form>
    <p class="hint">
      Al crear tu cuenta se crea tu propio espacio de finanzas, solo tuyo. Tu nombre sale en el
      historial de cambios; lo puedes cambiar después en Ajustes.
    </p>
    <p class="links">
      ¿Ya tienes cuenta?
      <a class="link" routerLink="/login" queryParamsHandling="preserve">Entrar</a>
    </p>
  `,
})
export class RegisterPage {
  private readonly account = inject(Account);
  protected readonly form = apiForm({
    initial: { name: '', email: '', password: '', repeated: '' },
    rules: (path) => {
      required(path.name, { message: 'Escribe tu nombre.' });
      required(path.email, { message: 'Escribe tu correo.' });
      email(path.email, { message: 'Ese correo no parece válido.' });
      newPassword(path.password);
      repeatedPassword(path.repeated, path.password);
    },
    fieldOfCode: { AUTH_EMAIL_TAKEN: 'email' },
    send: (person) =>
      this.account.register({
        name: person.name.trim(),
        email: person.email.trim(),
        password: person.password,
        // La zona define «hoy» y los cortes de semana y mes
        ...deviceRegion(),
      }),
  });
}
