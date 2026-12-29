import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { Component, computed, effect, inject, untracked } from '@angular/core';
import { FormField, FormRoot, required, validate } from '@angular/forms/signals';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { Api } from '../../shared/api/api';
import { getTransaction, registerOccurrence, updateTransaction } from '../../shared/api/functions';
import { TransactionInput, TxType } from '../../shared/api/models';
import { amountText, parseAmount, parseRate, rateText } from '../../shared/format/amounts';
import { formatDate, todayIn } from '../../shared/format/dates';
import { DialogFrame } from '../../shared/ui/dialog-frame';
import { ErrorMessage } from '../../shared/ui/error-message';
import { Control, Field } from '../../shared/ui/field';
import { SubmitButton } from '../../shared/ui/submit-button';
import { Toaster } from '../../shared/ui/toast';
import { positiveAmount } from '../forms/amount-rules';
import { apiForm } from '../forms/api-form';
import { ApiError, mayHaveArrived } from '../http/api-error';
import { ActiveWorkspace } from '../workspace/active-workspace';
import { Catalog } from './catalog';
import { describe } from './describe';
import { shortMessage, shortOf, suggestedRate, toldBy } from './entry';
import { rememberRate } from './remember-rate';
import { SETTLED, SettleTarget } from './settle';
import { Transactions } from './transactions';
import { Value, texts } from '../../shared/i18n/language';

const TEXT = texts({
  es: {
    dayYouPaidIt: 'Día en que lo pagaste',
    dayYouReceivedIt: 'Día en que lo recibiste',
    dayYouDidIt: 'Día en que lo hiciste',
    plannedFor: (title: Value, planned: Value, detail: Value) =>
      `${title} · previsto para el ${planned} · ${detail}`,
    amount: 'Monto (',
    account: 'Cuenta',
    exchangeRate: 'Tipo de cambio: ',
    per1: ' por 1 ',
    itsRecordedOnTheDay: (planned: Value) =>
      `Se anota con el día que pongas, y el del ${planned} ya no volverá a salir. Los demás meses siguen igual.`,
    viewMyRecurringItems: 'Ver mis fijos',
    editOrDelete: 'Editar o eliminar',
    cancel: 'Cancelar',
    markAs: (part: Value) => `Marcar como ${part}`,
    chooseTheDate: 'Elige la fecha.',
    thatDayHasntComeYet: 'Ese día aún no llega.',
    enterTheExchangeRateLike: 'Escribe el tipo de cambio, como 3.74.',
    markedAs: (part: Value) => `Marcado como ${part}.`,
    thatRecurringItemWasAlready: 'Ese fijo ya estaba anotado, o cambió. Mira la lista.',
  },
  en: {
    dayYouPaidIt: 'Date paid',
    dayYouReceivedIt: 'Date received',
    dayYouDidIt: 'Date completed',
    plannedFor: (title: Value, planned: Value, detail: Value) =>
      `${title} · scheduled for ${planned} · ${detail}`,
    amount: 'Amount (',
    account: 'Account',
    exchangeRate: 'Exchange rate: ',
    per1: ' per 1 ',
    itsRecordedOnTheDay: (planned: Value) =>
      `It’ll be added on the date you enter, and the one due ${planned} won’t show up again. Other months stay the same.`,
    viewMyRecurringItems: 'View my recurring transactions',
    editOrDelete: 'Edit or delete',
    cancel: 'Cancel',
    markAs: (part: Value) => `Mark as ${part}`,
    chooseTheDate: 'Choose a date.',
    thatDayHasntComeYet: 'That date is in the future.',
    enterTheExchangeRateLike: 'Enter an exchange rate, like 3.74.',
    markedAs: (part: Value) => `Marked as ${part}.`,
    thatRecurringItemWasAlready:
      'That recurring transaction was already added or has changed. Check the list.',
  },
});

const WHEN: Record<TxType, string> = {
  EXPENSE: TEXT.dayYouPaidIt,
  INCOME: TEXT.dayYouReceivedIt,
  TRANSFER: TEXT.dayYouDidIt,
};

/** Lo previsto ya viene escrito; se cambia lo que haya sido distinto: el día por un feriado, el monto o la cuenta. */
@Component({
  selector: 'app-settle-dialog',
  imports: [
    Control,
    DialogFrame,
    ErrorMessage,
    Field,
    FormField,
    FormRoot,
    RouterLink,
    SubmitButton,
  ],
  template: `
    <app-dialog-frame [heading]="heading" [busy]="form.busy()">
      <form class="form" [formRoot]="form.fields">
        <p class="hint">{{ t.plannedFor(row.title, planned, row.detail) }}</p>
        <div class="pair">
          <app-field [label]="when">
            <input appControl type="date" [formField]="form.fields.date" />
          </app-field>
          @if (!transfer) {
            <app-field [label]="t.amount + currency() + ')'">
              <input
                appControl
                inputmode="decimal"
                autocomplete="off"
                placeholder="0.00"
                [formField]="form.fields.amount"
              />
            </app-field>
            <app-field [label]="t.account">
              <select appControl [formField]="form.fields.accountId">
                @for (account of accounts; track account.id) {
                  <option [value]="account.id">{{ target.catalog.names.get(account.id) }}</option>
                }
              </select>
            </app-field>
            @if (asksRate()) {
              <app-field [label]="t.exchangeRate + base + t.per1 + currency()">
                <input
                  appControl
                  inputmode="decimal"
                  autocomplete="off"
                  placeholder="0.00"
                  [formField]="form.fields.exchangeRate"
                />
              </app-field>
            }
          }
        </div>
        @if (target.rule) {
          <p class="notice">
            {{ t.itsRecordedOnTheDay(planned) }}
          </p>
        }
        <!-- En una transferencia no se ve el monto: el aviso de saldo va aquí -->
        <p class="problem" aria-live="polite">{{ transfer ? short() : '' }}</p>
        <app-error-message [error]="form.error()" />
        <div class="actions">
          @if (target.rule) {
            <a class="link" routerLink="/recurring">{{ t.viewMyRecurringItems }}</a>
          } @else {
            <button type="button" class="link" (click)="edit()">{{ t.editOrDelete }}</button>
          }
          <button
            type="button"
            class="btn"
            [attr.aria-disabled]="form.busy() || null"
            (click)="cancel()"
          >
            {{ t.cancel }}
          </button>
          <app-submit-button [label]="heading" [busy]="form.busy()" [wait]="form.wait()" />
        </div>
      </form>
    </app-dialog-frame>
  `,
  styles: `
    .notice {
      margin: 0;
    }
    .actions .link {
      margin-inline-end: auto;
    }
    .problem {
      color: var(--color-danger);
    }
    .problem:empty {
      display: none;
    }
  `,
})
export class SettleDialog {
  protected readonly t = TEXT;
  private readonly api = inject(Api);
  private readonly toaster = inject(Toaster);
  private readonly transactions = inject(Transactions);
  private readonly dialog = inject<DialogRef>(DialogRef);
  private readonly workspace = inject(ActiveWorkspace).workspace();
  protected readonly target = inject<SettleTarget & { catalog: Catalog }>(DIALOG_DATA);

  private readonly original = this.target.transaction;
  protected readonly base = this.workspace?.baseCurrency ?? '';
  private readonly today = todayIn(this.workspace?.timezone ?? 'UTC');
  protected readonly transfer = this.original.type === 'TRANSFER';
  protected readonly heading = TEXT.markAs(SETTLED[this.original.type]);
  protected readonly when = WHEN[this.original.type];
  protected readonly planned = formatDate(this.original.date);
  protected readonly row = describe(this.original, this.target.catalog, this.base);
  protected readonly accounts = this.target.catalog.accounts.filter(
    ({ id, archived }) => !archived || id === this.original.accountId,
  );

  protected readonly form = apiForm({
    initial: {
      date: this.original.date <= this.today ? this.original.date : this.today,
      amount: amountText(this.original.amount, this.original.currency),
      accountId: this.original.accountId,
      exchangeRate: '',
    },
    rules: (path) => {
      required(path.date, { message: TEXT.chooseTheDate });
      validate(path.date, ({ value }) =>
        value() > this.today ? { kind: 'future', message: TEXT.thatDayHasntComeYet } : undefined,
      );
      positiveAmount(path.amount, () => this.currency());
      validate(path.amount, () => {
        const message = this.short();
        return message ? { kind: 'short', message } : undefined;
      });
      validate(path.exchangeRate, ({ value }) =>
        this.asksRate() && parseRate(value()) === null
          ? { kind: 'rate', message: TEXT.enterTheExchangeRateLike }
          : undefined,
      );
    },
    fieldOfCode: { AMOUNT_MUST_BE_POSITIVE: 'amount', EXCHANGE_RATE_REQUIRED: 'exchangeRate' },
    send: () => this.save(),
  });

  protected readonly currency = computed(
    () =>
      this.accounts.find(({ id }) => id === this.form.model().accountId)?.currency ??
      this.original.currency,
  );
  protected readonly asksRate = computed(() => !this.transfer && this.currency() !== this.base);
  /** La misma regla que el formulario: lo que se paga tiene que alcanzar. */
  protected readonly short = computed(() => {
    const { amount, accountId } = this.form.model();
    const { catalog } = this.target;
    const entry = { type: this.original.type, amount, accountId, pending: false };
    const available = shortOf(entry, catalog, catalog.balances);
    return available === undefined
      ? ''
      : shortMessage(catalog.names.get(accountId) ?? '', available, this.currency());
  });
  private proposed = '';
  /** Un envío anterior se quedó sin respuesta: pudo haber llegado. */
  private unsure = false;

  constructor() {
    effect(() => {
      const { date } = this.form.model();
      const own =
        this.original.currency === this.currency() ? this.original.exchangeRate : undefined;
      const known = suggestedRate(this.target.catalog.rates, this.currency(), this.base, date);
      const text = this.asksRate() ? rateText(own ?? known) : '';
      untracked(() => {
        const before = this.proposed;
        this.proposed = text;
        if (before !== text && this.form.model().exchangeRate === before) {
          this.form.model.update((value) => ({ ...value, exchangeRate: text }));
        }
      });
    });
  }

  private async save(): Promise<void> {
    const { date, accountId, ...typed } = this.form.model();
    const amount = parseAmount(typed.amount) ?? 0;
    const exchangeRate = this.asksRate() ? (parseRate(typed.exchangeRate) ?? undefined) : undefined;
    const { rule } = this.target;
    let message = TEXT.markedAs(SETTLED[this.original.type]);
    if (rule) {
      const body = { dueDate: this.original.date, date, amount, accountId, exchangeRate };
      try {
        await firstValueFrom(this.api.invoke(registerOccurrence, { ruleId: rule.id, body }));
      } catch (error) {
        // Tras un fallo de red: sí había llegado, o se anotó desde otro equipo
        if (!(error instanceof ApiError) || error.code !== 'OCCURRENCE_NOT_PENDING') {
          throw error;
        }
        message = TEXT.thatRecurringItemWasAlready;
      }
    } else {
      // Reemplaza el movimiento entero: lo que no se envía se pierde
      const { id, type, note, categoryId, toAccountId, toAmount, projectId, projectItemId } =
        this.original;
      const { version } = this.original;
      const body: TransactionInput = {
        ...{ type, note, categoryId, toAccountId, toAmount, projectId, projectItemId },
        ...{ date, amount, accountId, status: 'POSTED' },
        exchangeRate: this.transfer ? this.original.exchangeRate : exchangeRate,
      };
      try {
        await firstValueFrom(
          this.api.invoke(updateTransaction, { transactionId: id, body: { ...body, version } }),
        );
      } catch (error) {
        if (!(error instanceof ApiError) || error.code !== 'TRANSACTION_CHANGED') {
          this.unsure ||= mayHaveArrived(error);
          throw error;
        }
        // Tras un corte de red puede ser el cambio de esta misma persona, que sí había llegado
        const latest = this.unsure
          ? await firstValueFrom(this.api.invoke(getTransaction, { transactionId: id }))
          : null;
        if (latest?.status !== 'POSTED' || !toldBy(latest, body)) {
          // La página de atrás se pone al día: al volver a abrirlo ya sale el cambio
          this.transactions.notify();
          throw error;
        }
      }
    }
    if (exchangeRate) {
      const known = { fromCurrency: this.currency(), toCurrency: this.base, date };
      const { rates } = this.target.catalog;
      await rememberRate(this.api, rates, { ...known, rate: exchangeRate }, this.today);
    }
    this.toaster.show(message);
    this.transactions.notify();
    this.dialog.close();
  }

  /** El formulario completo: categoría, nota, dejarlo pendiente otro día o eliminarlo. */
  protected edit(): void {
    if (!this.form.busy()) {
      this.dialog.close();
      void this.transactions.open({ original: this.original, card: this.row.card });
    }
  }

  protected cancel(): void {
    if (!this.form.busy()) {
      this.dialog.close();
    }
  }
}
