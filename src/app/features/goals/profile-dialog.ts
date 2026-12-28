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
import { texts } from '../../shared/i18n/language';

const TEXT = texts({
  es: {
    profile: 'Ficha · ',
    destinationOrPlace: 'Destino o lugar',
    eGCuscoPeru: 'Ej.: Cusco, Perú',
    duration: 'Duración',
    eG6Days: 'Ej.: 6 días',
    aQuoteThatMotivatesYou: 'Frase que te motiva',
    eGIWantTo: 'Ej.: Quiero ver el amanecer en Machu Picchu.',
    notes: 'Notas',
    cancel: 'Cancelar',
    saveProfile: 'Guardar ficha',
    useUpTo120Characters: 'Usa hasta 120 caracteres.',
    useUpTo300Characters: 'Usa hasta 300 caracteres.',
    useUpTo2000: 'Usa hasta 2,000 caracteres.',
    profileSaved: 'Ficha guardada.',
  },
  en: {
    profile: 'Details · ',
    destinationOrPlace: 'Destination or place',
    eGCuscoPeru: 'e.g., Cusco, Peru',
    duration: 'Duration',
    eG6Days: 'e.g., 6 days',
    aQuoteThatMotivatesYou: 'A quote to motivate you',
    eGIWantTo: 'e.g., I want to see the sunrise at Machu Picchu.',
    notes: 'Notes',
    cancel: 'Cancel',
    saveProfile: 'Save details',
    useUpTo120Characters: 'Use up to 120 characters.',
    useUpTo300Characters: 'Use up to 300 characters.',
    useUpTo2000: 'Use up to 2,000 characters.',
    profileSaved: 'Details saved.',
  },
});

/** Lo que hace tuya a la meta: a dónde, cuánto dura y por qué. Todo es opcional. */
@Component({
  selector: 'app-profile-dialog',
  imports: [Control, DialogFrame, ErrorMessage, Field, FormField, FormRoot, SubmitButton],
  template: `
    <app-dialog-frame [heading]="t.profile + goal.name" [busy]="form.busy()">
      <form class="form" [formRoot]="form.fields">
        <div class="pair">
          <app-field [label]="t.destinationOrPlace">
            <input
              appControl
              autocomplete="off"
              [placeholder]="t.eGCuscoPeru"
              [formField]="form.fields.destination"
            />
          </app-field>
          <app-field [label]="t.duration">
            <input
              appControl
              autocomplete="off"
              [placeholder]="t.eG6Days"
              [formField]="form.fields.durationLabel"
            />
          </app-field>
        </div>
        <app-field [label]="t.aQuoteThatMotivatesYou">
          <input
            appControl
            autocomplete="off"
            [placeholder]="t.eGIWantTo"
            [formField]="form.fields.motivationQuote"
          />
        </app-field>
        <app-field [label]="t.notes">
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
            {{ t.cancel }}
          </button>
          <app-submit-button [label]="t.saveProfile" [busy]="form.busy()" [wait]="form.wait()" />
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
  protected readonly t = TEXT;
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
      maxLength(path.destination, 120, { message: TEXT.useUpTo120Characters });
      maxLength(path.durationLabel, 120, { message: TEXT.useUpTo120Characters });
      maxLength(path.motivationQuote, 300, { message: TEXT.useUpTo300Characters });
      maxLength(path.notes, 2000, { message: TEXT.useUpTo2000 });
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
      this.toaster.show(TEXT.profileSaved);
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
