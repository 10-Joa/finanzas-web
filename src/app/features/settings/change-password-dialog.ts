import { DialogRef } from '@angular/cdk/dialog';
import { Component, inject } from '@angular/core';
import { FormField, FormRoot, required } from '@angular/forms/signals';
import { Account } from '../../core/auth/account';
import { apiForm } from '../../core/forms/api-form';
import { newPassword, repeatedPassword } from '../../core/forms/password-rules';
import { DialogFrame } from '../../shared/ui/dialog-frame';
import { ErrorMessage } from '../../shared/ui/error-message';
import { Control, Field } from '../../shared/ui/field';
import { SubmitButton } from '../../shared/ui/submit-button';
import { Toaster } from '../../shared/ui/toast';

@Component({
  selector: 'app-change-password-dialog',
  imports: [Control, DialogFrame, ErrorMessage, Field, FormField, FormRoot, SubmitButton],
  template: `
    <app-dialog-frame heading="Cambiar contraseña" [busy]="form.busy()">
      <form class="form" [formRoot]="form.fields">
        <app-field label="Contraseña actual">
          <input
            appControl
            type="password"
            autocomplete="current-password"
            [formField]="form.fields.currentPassword"
          />
        </app-field>
        <app-field label="Nueva contraseña (mínimo 8)">
          <input
            appControl
            type="password"
            autocomplete="new-password"
            [formField]="form.fields.newPassword"
          />
        </app-field>
        <app-field label="Repetir nueva contraseña">
          <input
            appControl
            type="password"
            autocomplete="new-password"
            [formField]="form.fields.repeated"
          />
        </app-field>
        <p class="hint">Se cerrarán tus sesiones en otros dispositivos.</p>
        <app-error-message [error]="form.error()" />
        <div class="actions">
          <button
            type="button"
            class="btn"
            [attr.aria-disabled]="form.busy() || null"
            (click)="cancel()"
          >
            Cancelar
          </button>
          <app-submit-button label="Guardar" [busy]="form.busy()" [wait]="form.wait()" />
        </div>
      </form>
    </app-dialog-frame>
  `,
})
export class ChangePasswordDialog {
  private readonly account = inject(Account);
  private readonly dialog = inject<DialogRef>(DialogRef);
  private readonly toaster = inject(Toaster);

  protected readonly form = apiForm({
    initial: { currentPassword: '', newPassword: '', repeated: '' },
    rules: (path) => {
      required(path.currentPassword, { message: 'Escribe tu contraseña actual.' });
      newPassword(path.newPassword);
      repeatedPassword(path.repeated, path.newPassword);
    },
    fieldOfCode: { CURRENT_PASSWORD_INCORRECT: 'currentPassword' },
    send: async (value) => {
      const signedIn = await this.account.changePassword(value.currentPassword, value.newPassword);
      this.toaster.show(
        signedIn ? 'Contraseña cambiada.' : 'Contraseña cambiada. Entra con la nueva.',
      );
      this.dialog.close();
    },
  });

  protected cancel(): void {
    if (!this.form.busy()) {
      this.dialog.close();
    }
  }
}
