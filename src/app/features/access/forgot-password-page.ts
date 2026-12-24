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
        <app-page-header
          heading="Revisa tu correo"
          subtitle="Si tu correo está registrado, te llegó un enlace para crear una contraseña nueva."
        />
      </div>
    } @else {
      <app-page-header
        heading="Recuperar contraseña"
        subtitle="Te enviamos un enlace a tu correo"
      />
    }
    <form class="form" [formRoot]="form.fields">
      @if (!sent()) {
        <app-field label="Correo">
          <input
            appControl
            type="email"
            autocomplete="username"
            placeholder="tu@correo.com"
            [formField]="form.fields.email"
          />
        </app-field>
      }
      <app-error-message [error]="form.error()" />
      <app-submit-button
        [label]="sent() ? 'Reenviar enlace' : 'Enviar enlace'"
        [secondary]="sent()"
        [busy]="form.busy()"
        [wait]="form.wait()"
      />
    </form>
    <p class="hint">
      @if (sent()) {
        Caduca en 15 minutos y sirve una sola vez. Si no lo ves, mira en el correo no deseado.
      } @else {
        Si el correo existe, te llegará un enlace. Caduca en 15 minutos y sirve una sola vez.
      }
    </p>
    <a class="link" routerLink="/login" queryParamsHandling="preserve">Volver a entrar</a>
  `,
})
export class ForgotPasswordPage {
  private readonly api = inject(Api);
  private readonly toaster = inject(Toaster);
  protected readonly sent = signal(false);
  protected readonly form = apiForm({
    initial: { email: '' },
    rules: (path) => {
      required(path.email, { message: 'Escribe tu correo.' });
      email(path.email, { message: 'Ese correo no parece válido.' });
    },
    send: async (value) => {
      await firstValueFrom(
        this.api.invoke(forgotPassword, { body: { email: value.email.trim() } }),
      );
      if (this.sent()) {
        this.toaster.show('Listo. Pedimos otro enlace para tu correo.');
      }
      this.sent.set(true);
    },
  });
}
