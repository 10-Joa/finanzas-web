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
    <app-page-header heading="Finanzas" subtitle="Entra a tu espacio" />
    @if (session.closedBy() === 'server') {
      <p class="notice" role="status">Tu sesión terminó. Vuelve a entrar.</p>
    } @else if (confirming) {
      <p class="notice" role="status">Entra para confirmar tu correo.</p>
    }
    <form class="form" [formRoot]="form.fields">
      <app-field label="Correo">
        <input
          appControl
          type="email"
          autocomplete="username"
          placeholder="tu@correo.com"
          [formField]="form.fields.email"
        />
      </app-field>
      <app-field label="Contraseña">
        <input
          appControl
          type="password"
          autocomplete="current-password"
          [formField]="form.fields.password"
        />
      </app-field>
      <app-error-message [error]="form.error()" />
      <app-submit-button label="Entrar" [busy]="form.busy()" [wait]="form.wait()" />
    </form>
    <p class="links">
      <a class="link" routerLink="/forgot-password" queryParamsHandling="preserve"
        >¿Olvidaste tu contraseña?</a
      >
      <span aria-hidden="true">·</span>
      <a class="link" routerLink="/register" queryParamsHandling="preserve">Crear cuenta</a>
    </p>
  `,
})
export class LoginPage {
  private readonly account = inject(Account);
  protected readonly session = inject(Session);
  /** Llega del enlace para confirmar el correo, que exige la sesión. */
  protected readonly confirming =
    inject(ActivatedRoute).snapshot.queryParamMap.get('returnUrl') === '/verify-email';
  protected readonly form = apiForm({
    initial: { email: '', password: '' },
    rules: (path) => {
      required(path.email, { message: 'Escribe tu correo.' });
      required(path.password, { message: 'Escribe tu contraseña.' });
    },
    send: ({ email, password }) => this.account.login({ email: email.trim(), password }),
  });
}
