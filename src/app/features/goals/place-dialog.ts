import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { Component, inject } from '@angular/core';
import { FormField, FormRoot, maxLength, required } from '@angular/forms/signals';
import { firstValueFrom } from 'rxjs';
import { optionalAmount } from '../../core/forms/amount-rules';
import { apiForm } from '../../core/forms/api-form';
import { Once } from '../../core/http/once';
import { Transactions } from '../../core/transactions/transactions';
import { Api } from '../../shared/api/api';
import { createPlace, listPlaces, updatePlace } from '../../shared/api/functions';
import { Goal, GoalPlace } from '../../shared/api/models';
import { amountText, parseAmount } from '../../shared/format/amounts';
import { DialogFrame } from '../../shared/ui/dialog-frame';
import { ErrorMessage } from '../../shared/ui/error-message';
import { Control, Field } from '../../shared/ui/field';
import { SubmitButton } from '../../shared/ui/submit-button';
import { Toaster } from '../../shared/ui/toast';
import { texts } from '../../shared/i18n/language';

const TEXT = texts({
  es: {
    editPlace: 'Editar lugar',
    addPlace: 'Agregar lugar',
    place: 'Lugar',
    eGMachuPicchu: 'Ej.: Machu Picchu',
    approximateCost: 'Costo aproximado (',
    optional: ') (opcional)',
    noteOptional: 'Nota (opcional)',
    eG1Day: 'Ej.: 1 día',
    theCostIsOnlyFor: 'El costo es solo para tenerlo en cuenta: no cambia el monto de tu meta.',
    cancel: 'Cancelar',
    saveChanges: 'Guardar cambios',
    add: 'Agregar',
    enterThePlace: 'Escribe el lugar.',
    useUpTo120Characters: 'Usa hasta 120 caracteres.',
    useUpTo500Characters: 'Usa hasta 500 caracteres.',
    changesSaved: 'Cambios guardados.',
    placeAdded: 'Lugar agregado.',
  },
  en: {
    editPlace: 'Edit place',
    addPlace: 'Add place',
    place: 'Place',
    eGMachuPicchu: 'e.g., Machu Picchu',
    approximateCost: 'Approximate cost (',
    optional: ') (optional)',
    noteOptional: 'Note (optional)',
    eG1Day: 'e.g., 1 day',
    theCostIsOnlyFor: 'The cost is just for reference and doesn’t change your goal amount.',
    cancel: 'Cancel',
    saveChanges: 'Save changes',
    add: 'Add',
    enterThePlace: 'Enter a place.',
    useUpTo120Characters: 'Use up to 120 characters.',
    useUpTo500Characters: 'Use up to 500 characters.',
    changesSaved: 'Changes saved.',
    placeAdded: 'Place added.',
  },
});

export interface PlaceDialogData {
  goal: Goal;
  places: readonly GoalPlace[];
  /** El que se edita. Sin él se agrega uno. */
  place?: GoalPlace;
}

/** Un lugar por visitar. Su costo es solo una idea: no cambia el monto de la meta. */
@Component({
  selector: 'app-place-dialog',
  imports: [Control, DialogFrame, ErrorMessage, Field, FormField, FormRoot, SubmitButton],
  template: `
    <app-dialog-frame [heading]="place ? t.editPlace : t.addPlace" [busy]="form.busy()">
      <form class="form" [formRoot]="form.fields">
        <div class="pair">
          <app-field [label]="t.place">
            <input
              appControl
              autocomplete="off"
              [placeholder]="t.eGMachuPicchu"
              [formField]="form.fields.name"
            />
          </app-field>
          <app-field [label]="t.approximateCost + goal.currency + t.optional">
            <input
              appControl
              inputmode="decimal"
              autocomplete="off"
              placeholder="0.00"
              [formField]="form.fields.estimatedCost"
            />
          </app-field>
        </div>
        <app-field [label]="t.noteOptional">
          <input
            appControl
            autocomplete="off"
            [placeholder]="t.eG1Day"
            [formField]="form.fields.note"
          />
        </app-field>
        <p class="notice">
          {{ t.theCostIsOnlyFor }}
        </p>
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
          <app-submit-button
            [label]="place ? t.saveChanges : t.add"
            [busy]="form.busy()"
            [wait]="form.wait()"
          />
        </div>
      </form>
    </app-dialog-frame>
  `,
  styles: `
    .notice {
      margin: 0;
    }
  `,
})
export class PlaceDialog {
  protected readonly t = TEXT;
  private readonly api = inject(Api);
  private readonly toaster = inject(Toaster);
  private readonly transactions = inject(Transactions);
  private readonly dialog = inject<DialogRef>(DialogRef);
  private readonly data = inject<PlaceDialogData>(DIALOG_DATA);
  protected readonly goal = this.data.goal;
  protected readonly place = this.data.place;
  private readonly once = new Once(this.data.places, () =>
    firstValueFrom(this.api.invoke(listPlaces, { goalId: this.goal.id })),
  );

  protected readonly form = apiForm({
    initial: {
      name: this.place?.name ?? '',
      estimatedCost: amountText(this.place?.estimatedCost, this.goal.currency),
      note: this.place?.note ?? '',
    },
    rules: (path) => {
      required(path.name, { message: TEXT.enterThePlace });
      maxLength(path.name, 120, { message: TEXT.useUpTo120Characters });
      optionalAmount(path.estimatedCost, () => this.goal.currency);
      maxLength(path.note, 500, { message: TEXT.useUpTo500Characters });
    },
    send: () => this.save(),
  });

  private async save(): Promise<void> {
    const { goal, place } = this;
    const goalId = goal.id;
    const value = this.form.model();
    const body = {
      name: value.name.trim(),
      estimatedCost: parseAmount(value.estimatedCost) ?? undefined,
      note: value.note.trim() || undefined,
    };
    if (place) {
      await firstValueFrom(this.api.invoke(updatePlace, { goalId, placeId: place.id, body }));
    } else {
      await this.once.create(
        () => firstValueFrom(this.api.invoke(createPlace, { goalId, body })),
        (one) => one.name === body.name,
      );
    }
    this.toaster.show(place ? TEXT.changesSaved : TEXT.placeAdded);
    this.transactions.notify();
    this.dialog.close();
  }

  protected cancel(): void {
    if (!this.form.busy()) {
      this.dialog.close();
    }
  }
}
