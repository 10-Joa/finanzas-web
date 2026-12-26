import { Component, inject, input, output } from '@angular/core';
import { FormField, FormRoot, validate } from '@angular/forms/signals';
import { firstValueFrom } from 'rxjs';
import { apiForm } from '../../core/forms/api-form';
import { Api } from '../../shared/api/api';
import { setRate } from '../../shared/api/functions';
import { parseRate } from '../../shared/format/amounts';
import { ErrorMessage } from '../../shared/ui/error-message';
import { Control, Field } from '../../shared/ui/field';
import { SubmitButton } from '../../shared/ui/submit-button';
import { Toaster } from '../../shared/ui/toast';

/** Guarda el tipo de cambio de hoy que falta para poder sumar. */
@Component({
  selector: 'app-rate-form',
  imports: [Control, ErrorMessage, Field, FormField, FormRoot, SubmitButton],
  template: `
    <form class="form" [formRoot]="form.fields">
      <p>Tienes pagos en {{ from() }}. Escribe a cuánto está hoy para poder sumarlos.</p>
      <app-field [label]="'Tipo de cambio: ' + to() + ' por 1 ' + from()">
        <input
          appControl
          inputmode="decimal"
          autocomplete="off"
          placeholder="0.00"
          [formField]="form.fields.rate"
        />
      </app-field>
      <app-error-message [error]="form.error()" />
      <div class="actions">
        <app-submit-button
          label="Guardar tipo de cambio"
          [busy]="form.busy()"
          [wait]="form.wait()"
        />
      </div>
    </form>
  `,
})
export class RateForm {
  private readonly api = inject(Api);
  private readonly toaster = inject(Toaster);
  readonly from = input.required<string>();
  readonly to = input.required<string>();
  readonly today = input.required<string>();
  readonly saved = output();

  protected readonly form = apiForm({
    initial: { rate: '' },
    rules: (path) => {
      validate(path.rate, ({ value }) =>
        parseRate(value()) === null
          ? { kind: 'rate', message: 'Escribe el tipo de cambio, como 3.74.' }
          : undefined,
      );
    },
    send: async ({ rate }) => {
      const body = {
        fromCurrency: this.from(),
        toCurrency: this.to(),
        date: this.today(),
        rate: parseRate(rate) ?? 0,
      };
      await firstValueFrom(this.api.invoke(setRate, { body }));
      this.toaster.show('Tipo de cambio guardado.');
      this.saved.emit();
    },
  });
}
