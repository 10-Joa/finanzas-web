import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { Component, inject } from '@angular/core';
import { FormField, FormRoot, maxLength, required } from '@angular/forms/signals';
import { firstValueFrom } from 'rxjs';
import { apiForm } from '../../core/forms/api-form';
import { Transactions } from '../../core/transactions/transactions';
import { Api } from '../../shared/api/api';
import { updateArea } from '../../shared/api/functions';
import { ProjectArea } from '../../shared/api/models';
import { DialogFrame } from '../../shared/ui/dialog-frame';
import { ErrorMessage } from '../../shared/ui/error-message';
import { Control, Field } from '../../shared/ui/field';
import { SubmitButton } from '../../shared/ui/submit-button';
import { Toaster } from '../../shared/ui/toast';

export interface AreaDialogData {
  projectId: string;
  area: ProjectArea;
}

/** Cambiar el nombre de un área. Se crean al agregar un trabajo. */
@Component({
  selector: 'app-area-dialog',
  imports: [Control, DialogFrame, ErrorMessage, Field, FormField, FormRoot, SubmitButton],
  template: `
    <app-dialog-frame heading="Editar área" [busy]="form.busy()">
      <form class="form" [formRoot]="form.fields">
        <app-field label="Nombre del área">
          <input appControl autocomplete="off" [formField]="form.fields.name" />
        </app-field>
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
          <app-submit-button label="Guardar cambios" [busy]="form.busy()" [wait]="form.wait()" />
        </div>
      </form>
    </app-dialog-frame>
  `,
})
export class AreaDialog {
  private readonly api = inject(Api);
  private readonly toaster = inject(Toaster);
  private readonly transactions = inject(Transactions);
  private readonly dialog = inject<DialogRef>(DialogRef);
  private readonly data = inject<AreaDialogData>(DIALOG_DATA);

  protected readonly form = apiForm({
    initial: { name: this.data.area.name },
    rules: (path) => {
      required(path.name, { message: 'Escribe un nombre.' });
      maxLength(path.name, 120, { message: 'Usa hasta 120 caracteres.' });
    },
    send: async () => {
      const { projectId, area } = this.data;
      const body = { name: this.form.model().name.trim() };
      await firstValueFrom(this.api.invoke(updateArea, { projectId, areaId: area.id, body }));
      this.toaster.show('Cambios guardados.');
      this.transactions.notify();
      this.dialog.close();
    },
  });

  protected cancel(): void {
    if (!this.form.busy()) {
      this.dialog.close();
    }
  }
}
