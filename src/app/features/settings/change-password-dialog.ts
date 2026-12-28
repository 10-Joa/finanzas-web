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
import { texts } from '../../shared/i18n/language';

const TEXT = texts({
  es: {
    changePassword: 'Cambiar contraseña',
    currentPassword: 'Contraseña actual',
    newPasswordAtLeast8: 'Nueva contraseña (mínimo 8)',
    repeatNewPassword: 'Repetir nueva contraseña',
    youllBeSignedOutOn: 'Se cerrarán tus sesiones en otros dispositivos.',
    cancel: 'Cancelar',
    save: 'Guardar',
    enterYourCurrentPassword: 'Escribe tu contraseña actual.',
    passwordChanged: 'Contraseña cambiada.',
    passwordChangedSignInWith: 'Contraseña cambiada. Entra con la nueva.',
  },
  en: {
    changePassword: 'Change password',
    currentPassword: 'Current password',
    newPasswordAtLeast8: 'New password (8+ characters)',
    repeatNewPassword: 'Confirm new password',
    youllBeSignedOutOn: 'You’ll be signed out on your other devices.',
    cancel: 'Cancel',
    save: 'Save',
    enterYourCurrentPassword: 'Enter your current password.',
    passwordChanged: 'Password changed.',
    passwordChangedSignInWith: 'Password changed. Sign in with the new one.',
  },
});

@Component({
  selector: 'app-change-password-dialog',
  imports: [Control, DialogFrame, ErrorMessage, Field, FormField, FormRoot, SubmitButton],
  template: `
    <app-dialog-frame [heading]="t.changePassword" [busy]="form.busy()">
      <form class="form" [formRoot]="form.fields">
        <app-field [label]="t.currentPassword">
          <input
            appControl
            type="password"
            autocomplete="current-password"
            [formField]="form.fields.currentPassword"
          />
        </app-field>
        <app-field [label]="t.newPasswordAtLeast8">
          <input
            appControl
            type="password"
            autocomplete="new-password"
            [formField]="form.fields.newPassword"
          />
        </app-field>
        <app-field [label]="t.repeatNewPassword">
          <input
            appControl
            type="password"
            autocomplete="new-password"
            [formField]="form.fields.repeated"
          />
        </app-field>
        <p class="hint">{{ t.youllBeSignedOutOn }}</p>
        <app-error-message [error]="form.error()" />
        <div class="actions">
          <button
            type="button"
            class="btn"
            [attr.aria-disabled]="form.busy() || null"
            (click)="cancel()"
          >
            {{ t.cancel }}
          </button>
          <app-submit-button [label]="t.save" [busy]="form.busy()" [wait]="form.wait()" />
        </div>
      </form>
    </app-dialog-frame>
  `,
})
export class ChangePasswordDialog {
  protected readonly t = TEXT;
  private readonly account = inject(Account);
  private readonly dialog = inject<DialogRef>(DialogRef);
  private readonly toaster = inject(Toaster);

  protected readonly form = apiForm({
    initial: { currentPassword: '', newPassword: '', repeated: '' },
    rules: (path) => {
      required(path.currentPassword, { message: TEXT.enterYourCurrentPassword });
      newPassword(path.newPassword);
      repeatedPassword(path.repeated, path.newPassword);
    },
    fieldOfCode: { CURRENT_PASSWORD_INCORRECT: 'currentPassword' },
    send: async (value) => {
      const signedIn = await this.account.changePassword(value.currentPassword, value.newPassword);
      this.toaster.show(signedIn ? TEXT.passwordChanged : TEXT.passwordChangedSignInWith);
      this.dialog.close();
    },
  });

  protected cancel(): void {
    if (!this.form.busy()) {
      this.dialog.close();
    }
  }
}
