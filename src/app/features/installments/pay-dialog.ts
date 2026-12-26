import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { Component, computed, inject } from '@angular/core';
import { FormField, FormRoot, required, validate } from '@angular/forms/signals';
import { firstValueFrom } from 'rxjs';
import { positiveAmount } from '../../core/forms/amount-rules';
import { apiForm } from '../../core/forms/api-form';
import { ApiError } from '../../core/http/api-error';
import { Catalog } from '../../core/transactions/catalog';
import { shortMessage, shortOf } from '../../core/transactions/entry';
import { exchanging } from '../../core/transactions/exchange';
import { rememberRate } from '../../core/transactions/remember-rate';
import { Transactions } from '../../core/transactions/transactions';
import { ActiveWorkspace } from '../../core/workspace/active-workspace';
import { Api } from '../../shared/api/api';
import { payInstallment } from '../../shared/api/functions';
import { Installment, InstallmentPlan } from '../../shared/api/models';
import { amountText, parseAmount, parseRate } from '../../shared/format/amounts';
import { formatDate, todayIn } from '../../shared/format/dates';
import { formatMoney } from '../../shared/format/money';
import { DialogFrame } from '../../shared/ui/dialog-frame';
import { ErrorMessage } from '../../shared/ui/error-message';
import { Control, Field } from '../../shared/ui/field';
import { SubmitButton } from '../../shared/ui/submit-button';
import { Toaster } from '../../shared/ui/toast';

export interface PayDialogData {
  catalog: Catalog;
  plan: InstallmentPlan;
  installment: Installment;
}

/** Anotar lo que se pagó de verdad por una cuota. */
@Component({
  selector: 'app-pay-dialog',
  imports: [Control, DialogFrame, ErrorMessage, Field, FormField, FormRoot, SubmitButton],
  template: `
    <app-dialog-frame
      [heading]="'Pagar cuota ' + installment.number + ' de ' + plan.installmentsCount"
      [busy]="form.busy()"
    >
      <form class="form" [formRoot]="form.fields">
        <p class="hint">{{ plan.description }} · {{ due }}</p>
        <div class="pair">
          <app-field [label]="'Monto que pagaste (' + currency + ')'">
            <input
              appControl
              inputmode="decimal"
              autocomplete="off"
              placeholder="0.00"
              [formField]="form.fields.actualAmount"
            />
          </app-field>
          <app-field label="Desde">
            <select appControl [formField]="form.fields.fromAccountId">
              <option value="">Elige una cuenta</option>
              @for (account of accounts; track account.id) {
                <option [value]="account.id">{{ data.catalog.names.get(account.id) }}</option>
              }
            </select>
          </app-field>
          <app-field label="Fecha">
            <input appControl type="date" [formField]="form.fields.date" />
          </app-field>
          @if (exchange(); as rate) {
            <app-field [label]="'Tipo de cambio: ' + rate.to + ' por 1 ' + rate.from">
              <input
                appControl
                inputmode="decimal"
                autocomplete="off"
                placeholder="0.00"
                [formField]="form.fields.exchangeRate"
              />
            </app-field>
          }
        </div>
        @if (converts() && leaving(); as amount) {
          <p class="hint">Saldrán {{ inSource(amount) }} de tu cuenta.</p>
        }
        <p class="notice">
          @if (less()) {
            Es menos que la cuota: igual quedará como pagada.
          } @else {
            Si el banco te cobró de más por interés o desgravamen, escribe el total: esa diferencia
            se anota sola en «Intereses y comisiones».
          }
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
          <app-submit-button label="Pagar cuota" [busy]="form.busy()" [wait]="form.wait()" />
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
export class PayDialog {
  private readonly api = inject(Api);
  private readonly toaster = inject(Toaster);
  private readonly transactions = inject(Transactions);
  private readonly dialog = inject<DialogRef>(DialogRef);
  private readonly workspace = inject(ActiveWorkspace).workspace();
  protected readonly data = inject<PayDialogData>(DIALOG_DATA);
  protected readonly plan = this.data.plan;
  protected readonly installment = this.data.installment;

  private readonly base = this.workspace?.baseCurrency ?? '';
  private readonly today = todayIn(this.workspace?.timezone ?? 'UTC');
  protected readonly currency = this.currencyOf(this.plan.cardAccountId) ?? this.base;
  protected readonly due = `Vence el ${formatDate(this.installment.dueDate, 'short')}`;
  protected readonly accounts = this.data.catalog.accounts.filter(
    ({ type, archived }) => type !== 'CREDIT_CARD' && !archived,
  );

  protected readonly form = apiForm({
    initial: {
      actualAmount: amountText(this.installment.estimatedAmount, this.currency),
      // Mejor una cuenta de la misma moneda que la tarjeta
      fromAccountId:
        (this.accounts.find(({ currency }) => currency === this.currency) ?? this.accounts.at(0))
          ?.id ?? '',
      date: this.today,
      exchangeRate: '',
    },
    rules: (path) => {
      positiveAmount(path.actualAmount);
      validate(path.actualAmount, () => {
        const leaving = this.leaving();
        const { fromAccountId } = this.form.model();
        const available =
          leaving === null
            ? undefined
            : shortOf(
                {
                  type: 'TRANSFER',
                  accountId: fromAccountId,
                  amount: leaving.toFixed(2),
                  pending: false,
                },
                this.data.catalog,
                this.data.catalog.balances,
              );
        return available === undefined
          ? undefined
          : {
              kind: 'short',
              message: shortMessage(
                this.data.catalog.names.get(fromAccountId) ?? '',
                available,
                this.source(),
              ),
            };
      });
      required(path.fromAccountId, { message: 'Elige de qué cuenta sale.' });
      required(path.date, { message: 'Elige la fecha.' });
      validate(path.date, ({ value }) =>
        value() > this.today ? { kind: 'future', message: 'Ese día aún no llega.' } : undefined,
      );
      validate(path.exchangeRate, ({ value }) =>
        this.exchange() && parseRate(value()) === null
          ? { kind: 'rate', message: 'Escribe el tipo de cambio, como 3.74.' }
          : undefined,
      );
    },
    fieldOfCode: { AMOUNT_MUST_BE_POSITIVE: 'actualAmount' },
    send: () => this.save(),
  });

  /** Moneda de la cuenta de la que sale. */
  private readonly source = computed(
    () => this.currencyOf(this.form.model().fromAccountId) ?? this.currency,
  );
  private readonly change = exchanging(this.form.model, this.data.catalog.rates, this.base, () => ({
    amount: this.currency,
    account: this.source(),
  }));
  protected readonly exchange = this.change.asked;
  protected readonly converts = this.change.converts;
  protected readonly leaving = computed(() =>
    this.change.inAccount(parseAmount(this.form.model().actualAmount)),
  );
  protected readonly less = computed(
    () =>
      (parseAmount(this.form.model().actualAmount) ?? Infinity) < this.installment.estimatedAmount,
  );
  protected readonly inSource = (amount: number) => formatMoney(amount, this.source());
  private currencyOf(id: string): string | undefined {
    return this.data.catalog.accounts.find((account) => account.id === id)?.currency;
  }

  private async save(): Promise<void> {
    const { actualAmount, fromAccountId, date, exchangeRate } = this.form.model();
    const [exchange, typed] = [this.exchange(), parseRate(exchangeRate)];
    if (exchange?.to === this.base && typed) {
      const known = { fromCurrency: exchange.from, toCurrency: exchange.to, date, rate: typed };
      await rememberRate(this.api, this.data.catalog.rates, known, this.today);
    }
    try {
      await firstValueFrom(
        this.api.invoke(payInstallment, {
          planId: this.plan.id,
          number: this.installment.number,
          body: {
            actualAmount: parseAmount(actualAmount) ?? 0,
            fromAccountId,
            date,
            ...(this.converts() ? { exchangeRate: this.change.rate() ?? undefined } : {}),
          },
        }),
      );
      this.toaster.show('Cuota pagada.');
    } catch (error) {
      // Tras un fallo de red: el pago sí había llegado, o se hizo desde otro equipo
      if (!(error instanceof ApiError) || error.code !== 'INSTALLMENT_ALREADY_PAID') {
        throw error;
      }
      this.toaster.show('Esa cuota ya estaba pagada.');
    }
    this.transactions.notify();
    this.dialog.close();
  }

  protected cancel(): void {
    if (!this.form.busy()) {
      this.dialog.close();
    }
  }
}
