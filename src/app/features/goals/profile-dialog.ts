import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { Component, inject } from '@angular/core';
import { FormField, FormRoot, maxLength } from '@angular/forms/signals';
import { firstValueFrom } from 'rxjs';
import { apiForm } from '../../core/forms/api-form';
import { Transactions } from '../../core/transactions/transactions';
import { Api } from '../../shared/api/api';
import { updateGoalProfile } from '../../shared/api/functions';
import { Goal } from '../../shared/api/models';
import { DialogFrame } from '../../shared/ui/dialog-frame';
import { ErrorMessage } from '../../shared/ui/error-message';
import { Control, Field } from '../../shared/ui/field';
import { SubmitButton } from '../../shared/ui/submit-button';
import { Toaster } from '../../shared/ui/toast';

/** Lo que hace tuya a la meta: a dónde, cuánto dura y por qué. Todo es opcional. */
@Component({
  selector: 'app-profile-dialog',
  imports: [Control, DialogFrame, ErrorMessage, Field, FormField, FormRoot, SubmitButton],
  template: `
    <app-dialog-frame [heading]="'Ficha · ' + goal.name" [busy]="form.busy()">
      <form class="form" [formRoot]="form.fields">
        <div class="pair">
          <app-field label="Destino o lugar">
            <input
              appControl
              autocomplete="off"
              placeholder="Ej.: Cusco, Perú"
              [formField]="form.fields.destination"
            />
          </app-field>
          <app-field label="Duración">
            <input
              appControl
              autocomplete="off"
              placeholder="Ej.: 6 días"
              [formField]="form.fields.durationLabel"
            />
          </app-field>
        </div>
        <app-field label="Frase que te motiva">
          <input
            appControl
            autocomplete="off"
            placeholder="Ej.: Quiero ver el amanecer en Machu Picchu."
            [formField]="form.fields.motivationQuote"
          />
        </app-field>
        <app-field label="Notas">
          <textarea appControl rows="4" [formField]="form.fields.notes"></textarea>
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
          <app-submit-button label="Guardar ficha" [busy]="form.busy()" [wait]="form.wait()" />
        </div>
      </form>
    </app-dialog-frame>
  `,
  styles: `
    textarea {
      padding-block: var(--space-2);
      resize: vertical;
    }
  `,
})
export class ProfileDialog {
  private readonly api = inject(Api);
  private readonly toaster = inject(Toaster);
  private readonly transactions = inject(Transactions);
  private readonly dialog = inject<DialogRef>(DialogRef);
  protected readonly goal = inject<Goal>(DIALOG_DATA);

  protected readonly form = apiForm({
    initial: {
      destination: this.goal.destination ?? '',
      durationLabel: this.goal.durationLabel ?? '',
      motivationQuote: this.goal.motivationQuote ?? '',
      notes: this.goal.notes ?? '',
    },
    rules: (path) => {
      maxLength(path.destination, 120, { message: 'Usa hasta 120 caracteres.' });
      maxLength(path.durationLabel, 120, { message: 'Usa hasta 120 caracteres.' });
      maxLength(path.motivationQuote, 300, { message: 'Usa hasta 300 caracteres.' });
      maxLength(path.notes, 2000, { message: 'Usa hasta 2,000 caracteres.' });
    },
    send: async (value) => {
      const text = (field: string) => field.trim() || undefined;
      const body = {
        destination: text(value.destination),
        durationLabel: text(value.durationLabel),
        motivationQuote: text(value.motivationQuote),
        notes: text(value.notes),
      };
      await firstValueFrom(this.api.invoke(updateGoalProfile, { goalId: this.goal.id, body }));
      this.toaster.show('Ficha guardada.');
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
