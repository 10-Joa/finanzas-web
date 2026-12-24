import { Component, inject, input, output } from '@angular/core';
import { FormField, FormRoot, maxLength, required } from '@angular/forms/signals';
import { Account } from '../../core/auth/account';
import { apiForm } from '../../core/forms/api-form';
import { newPassword } from '../../core/forms/password-rules';
import { deviceRegion } from '../../shared/format/zone-currency';
import { ErrorMessage } from '../../shared/ui/error-message';
import { Control, Field } from '../../shared/ui/field';
import { SubmitButton } from '../../shared/ui/submit-button';

/** Crear la cuenta desde una invitación. El correo es el invitado y no se puede cambiar: con otro no podría aceptarla. */
@Component({
  selector: 'app-join-form',
  imports: [Control, ErrorMessage, Field, FormField, FormRoot, SubmitButton],
  template: `
    <form class="form" [formRoot]="form.fields">
      <div>
        <label for="invited-email">Correo de la invitación</label>
        <input
          class="control"
          id="invited-email"
          type="email"
          autocomplete="username"
          readonly
          [value]="email()"
        />
      </div>
      <app-field label="Nombre">
        <input
          appControl
          autocomplete="name"
          placeholder="Tu nombre"
          [formField]="form.fields.name"
        />
      </app-field>
      <app-field label="Contraseña (mínimo 8)">
        <input
          appControl
          type="password"
          autocomplete="new-password"
          [formField]="form.fields.password"
        />
      </app-field>
      <app-error-message [error]="form.error()" />
      <app-submit-button label="Crear cuenta y unirme" [busy]="form.busy()" [wait]="form.wait()" />
    </form>
  `,
  styles: `
    label {
      display: block;
      margin-block-end: var(--space-1);
      color: var(--color-text-muted);
      font-size: var(--text-sm);
    }
  `,
})
export class JoinForm {
  private readonly account = inject(Account);
  readonly email = input.required<string>();
  /** Justo antes de crear la cuenta: en cuanto haya sesión, la página ya sabe que quiere unirse. */
  readonly joining = output();

  protected readonly form = apiForm({
    initial: { name: '', password: '' },
    rules: (path) => {
      required(path.name, { message: 'Escribe tu nombre.' });
      maxLength(path.name, 120, { message: 'Usa hasta 120 caracteres.' });
      newPassword(path.password);
    },
    send: ({ name, password }) => {
      this.joining.emit();
      return this.account.register({
        name: name.trim(),
        email: this.email(),
        password,
        ...deviceRegion(),
      });
    },
  });
}
