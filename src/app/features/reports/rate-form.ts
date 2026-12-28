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
import { Value, texts } from '../../shared/i18n/language';

const TEXT = texts({
  es: {
    youHavePaymentsInEnter: (from: Value) =>
      `Tienes pagos en ${from}. Escribe a cuánto está hoy para poder sumarlos.`,
    exchangeRate: 'Tipo de cambio: ',
    per1: ' por 1 ',
    saveExchangeRate: 'Guardar tipo de cambio',
    enterTheExchangeRateLike: 'Escribe el tipo de cambio, como 3.74.',
    exchangeRateSaved: 'Tipo de cambio guardado.',
  },
  en: {
    youHavePaymentsInEnter: (from: Value) =>
      `You have payments in ${from}. Enter today’s exchange rate to include them.`,
    exchangeRate: 'Exchange rate: ',
    per1: ' per 1 ',
    saveExchangeRate: 'Save exchange rate',
    enterTheExchangeRateLike: 'Enter an exchange rate, like 3.74.',
    exchangeRateSaved: 'Exchange rate saved.',
  },
});

/** Guarda el tipo de cambio de hoy que falta para poder sumar. */
@Component({
  selector: 'app-rate-form',
  imports: [Control, ErrorMessage, Field, FormField, FormRoot, SubmitButton],
  template: `
    <form class="form" [formRoot]="form.fields">
      <p>{{ t.youHavePaymentsInEnter(from()) }}</p>
      <app-field [label]="t.exchangeRate + to() + t.per1 + from()">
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
        <app-submit-button [label]="t.saveExchangeRate" [busy]="form.busy()" [wait]="form.wait()" />
      </div>
    </form>
  `,
})
export class RateForm {
  protected readonly t = TEXT;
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
          ? { kind: 'rate', message: TEXT.enterTheExchangeRateLike }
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
      this.toaster.show(TEXT.exchangeRateSaved);
      this.saved.emit();
    },
  });
}
