import { DialogRef } from '@angular/cdk/dialog';
import { Component, inject } from '@angular/core';
import { FormField, FormRoot, maxLength, validate } from '@angular/forms/signals';
import { Account } from '../../core/auth/account';
import { Session } from '../../core/auth/session';
import { apiForm } from '../../core/forms/api-form';
import { DialogFrame } from '../../shared/ui/dialog-frame';
import { ErrorMessage } from '../../shared/ui/error-message';
import { Control, Field } from '../../shared/ui/field';
import { SubmitButton } from '../../shared/ui/submit-button';
import { Toaster } from '../../shared/ui/toast';

@Component({
  selector: 'app-rename-dialog',
  imports: [Control, DialogFrame, ErrorMessage, Field, FormField, FormRoot, SubmitButton],
  template: `
    <app-dialog-frame heading="Cambiar nombre" [busy]="form.busy()">
      <form class="form" [formRoot]="form.fields">
        <app-field label="Tu nombre">
          <input
            appControl
            autocomplete="name"
            placeholder="Ej.: Ana Torres"
            [formField]="form.fields.name"
          />
        </app-field>
        <p class="hint">
          Así te ven los demás y así sales en el historial de cambios, también en lo que hiciste
          antes.
        </p>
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
export class RenameDialog {
  private readonly account = inject(Account);
  private readonly dialog = inject<DialogRef>(DialogRef);
  private readonly toaster = inject(Toaster);

  protected readonly form = apiForm({
    initial: { name: inject(Session).user()?.name ?? '' },
    rules: (path) => {
      validate(path.name, ({ value }) =>
        value().trim() ? undefined : { kind: 'required', message: 'Escribe tu nombre.' },
      );
      maxLength(path.name, 120, { message: 'Usa hasta 120 caracteres.' });
    },
    send: async ({ name }) => {
      await this.account.rename(name.trim());
      this.toaster.show('Nombre cambiado.');
      this.dialog.close();
    },
  });

  protected cancel(): void {
    if (!this.form.busy()) {
      this.dialog.close();
    }
  }
}
