import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { Component, inject } from '@angular/core';
import { FormField, FormRoot, maxLength, required } from '@angular/forms/signals';
import { firstValueFrom } from 'rxjs';
import { apiForm } from '../../core/forms/api-form';
import { Api } from '../../shared/api/api';
import { updateAccountType } from '../../shared/api/functions';
import { CustomAccountType } from '../../shared/api/models';
import { DialogFrame } from '../../shared/ui/dialog-frame';
import { ErrorMessage } from '../../shared/ui/error-message';
import { Control, Field } from '../../shared/ui/field';
import { SubmitButton } from '../../shared/ui/submit-button';
import { Toaster } from '../../shared/ui/toast';
import { texts } from '../../shared/i18n/language';

const TEXT = texts({
  es: {
    renameType: 'Cambiar nombre del tipo',
    nameIt: 'Nombre',
    itChangesInEveryAccount: 'Cambia en todas las cuentas de este tipo.',
    cancel: 'Cancelar',
    save: 'Guardar',
    enterTheTypeName: 'Escribe el nombre del tipo.',
    useUpTo40Characters: 'Usa hasta 40 caracteres.',
    changesSaved: 'Cambios guardados.',
  },
  en: {
    renameType: 'Rename type',
    nameIt: 'Name',
    itChangesInEveryAccount: 'It changes in every account of this type.',
    cancel: 'Cancel',
    save: 'Save',
    enterTheTypeName: 'Enter a name for the type.',
    useUpTo40Characters: 'Use up to 40 characters.',
    changesSaved: 'Changes saved.',
  },
});

/** Cambiar el nombre de un tipo de cuenta propio. Se crean desde el formulario de la cuenta. */
@Component({
  selector: 'app-account-type-dialog',
  imports: [Control, DialogFrame, ErrorMessage, Field, FormField, FormRoot, SubmitButton],
  template: `
    <app-dialog-frame [heading]="t.renameType" [busy]="form.busy()">
      <form class="form" [formRoot]="form.fields">
        <app-field [label]="t.nameIt">
          <input appControl autocomplete="off" [formField]="form.fields.name" />
        </app-field>
        <p class="hint">{{ t.itChangesInEveryAccount }}</p>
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
export class AccountTypeDialog {
  protected readonly t = TEXT;
  private readonly api = inject(Api);
  private readonly dialog = inject<DialogRef>(DialogRef);
  private readonly toaster = inject(Toaster);
  private readonly type = inject<CustomAccountType>(DIALOG_DATA);

  protected readonly form = apiForm({
    initial: { name: this.type.name },
    rules: (path) => {
      required(path.name, { message: TEXT.enterTheTypeName });
      maxLength(path.name, 40, { message: TEXT.useUpTo40Characters });
    },
    fieldOfCode: { ACCOUNT_TYPE_NAME_TAKEN: 'name' },
    send: async ({ name }) => {
      const body = { name: name.trim() };
      await firstValueFrom(this.api.invoke(updateAccountType, { typeId: this.type.id, body }));
      this.toaster.show(TEXT.changesSaved);
      this.dialog.close();
    },
  });

  protected cancel(): void {
    if (!this.form.busy()) {
      this.dialog.close();
    }
  }
}
