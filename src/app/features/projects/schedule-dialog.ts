import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { Component, computed, effect, inject, untracked } from '@angular/core';
import { FormField, FormRoot, required, validate } from '@angular/forms/signals';
import { firstValueFrom } from 'rxjs';
import { positiveAmount } from '../../core/forms/amount-rules';
import { apiForm } from '../../core/forms/api-form';
import { Once } from '../../core/http/once';
import { Catalog } from '../../core/transactions/catalog';
import { rememberRate } from '../../core/transactions/remember-rate';
import { Transactions } from '../../core/transactions/transactions';
import { ActiveWorkspace } from '../../core/workspace/active-workspace';
import { Api } from '../../shared/api/api';
import { createPaymentPlan, projectSummary } from '../../shared/api/functions';
import { ProjectSummary } from '../../shared/api/models';
import { amountText, parseAmount, parseRate } from '../../shared/format/amounts';
import { formatDate, isDate, todayIn } from '../../shared/format/dates';
import { formatMoney } from '../../shared/format/money';
import { DialogFrame } from '../../shared/ui/dialog-frame';
import { ErrorMessage } from '../../shared/ui/error-message';
import { Control, Field } from '../../shared/ui/field';
import { SubmitButton } from '../../shared/ui/submit-button';
import { Toaster } from '../../shared/ui/toast';
import { payingAccounts, payingMoney } from './payment-money';
import { Every, itemsOf, splitPayments } from './project';
import { Value, texts } from '../../shared/i18n/language';

const TEXT = texts({
  es: {
    schedulePayments: 'Programar pagos',
    task: 'Trabajo',
    theWholeProject: 'Todo el proyecto',
    totalToPay: 'Total por pagar (',
    numberOfPayments: 'N.º de pagos',
    firstPayment: 'Primer pago',
    every: 'Cada',
    week: 'Semana',
    twoWeeks: 'Dos semanas',
    month: 'Mes',
    account: 'Cuenta',
    exchangeRate: 'Tipo de cambio: ',
    per1: ' por 1 ',
    theyStayPendingTheyDont: (outcome: Value) =>
      `${outcome} Quedan pendientes: no salen de tu cuenta hasta que confirmes cada uno.`,
    cancel: 'Cancelar',
    schedule: 'Programar',
    enterANumberFrom1: (max: Value) => `Escribe un número del 1 al ${max}.`,
    thatsTooManyPaymentsFor: 'Son demasiados pagos para ese total.',
    chooseTheDate: 'Elige la fecha.',
    enterTheExchangeRateLike: 'Escribe el tipo de cambio, como 3.74.',
    onePaymentOfOn: (amount: Value, from: Value) => `Un pago de ${amount}, el ${from}.`,
    paymentsOf: (all: Value, amount: Value) => `${all} pagos de ${amount}`,
    ofAndTheLastOne: (all: Value, part: Value, amount: Value, amount2: Value) =>
      `${all} ${part} de ${amount} y el último de ${amount2}`,
    payment: 'pago',
    payments: 'pagos',
    fromTo: (each: Value, from: Value, date: Value) => `${each}, del ${from} al ${date}.`,
    paymentScheduled: 'Pago programado.',
    paymentsScheduled: 'Pagos programados.',
  },
  en: {
    schedulePayments: 'Schedule payments',
    task: 'Task',
    theWholeProject: 'The whole project',
    totalToPay: 'Total to pay (',
    numberOfPayments: 'Number of payments',
    firstPayment: 'First payment',
    every: 'Every',
    week: 'Week',
    twoWeeks: 'Two weeks',
    month: 'Month',
    account: 'Account',
    exchangeRate: 'Exchange rate: ',
    per1: ' per 1 ',
    theyStayPendingTheyDont: (outcome: Value) =>
      `${outcome} They stay pending and don’t leave your account until you confirm each one.`,
    cancel: 'Cancel',
    schedule: 'Schedule',
    enterANumberFrom1: (max: Value) => `Enter a number from 1 to ${max}.`,
    thatsTooManyPaymentsFor: 'That’s too many payments for that total.',
    chooseTheDate: 'Choose a date.',
    enterTheExchangeRateLike: 'Enter an exchange rate, like 3.74.',
    onePaymentOfOn: (amount: Value, from: Value) => `One payment of ${amount}, on ${from}.`,
    paymentsOf: (all: Value, amount: Value) => `${all} payments of ${amount}`,
    ofAndTheLastOne: (all: Value, part: Value, amount: Value, amount2: Value) =>
      `${all} ${part} of ${amount} and the last one of ${amount2}`,
    payment: 'payment',
    payments: 'payments',
    fromTo: (each: Value, from: Value, date: Value) => `${each}, from ${from} to ${date}.`,
    paymentScheduled: 'Payment scheduled.',
    paymentsScheduled: 'Payments scheduled.',
  },
});

export interface ScheduleDialogData {
  catalog: Catalog;
  summary: ProjectSummary;
}

const MAX = 60;

/** Repartir lo acordado en varios pagos. Quedan pendientes hasta que se confirma cada uno. */
@Component({
  selector: 'app-schedule-dialog',
  imports: [Control, DialogFrame, ErrorMessage, Field, FormField, FormRoot, SubmitButton],
  template: `
    <app-dialog-frame [heading]="t.schedulePayments" [busy]="form.busy()">
      <form class="form" [formRoot]="form.fields">
        <p class="hint">{{ data.summary.project.name }}</p>
        @if (items.length > 0) {
          <app-field [label]="t.task">
            <select appControl [formField]="form.fields.projectItemId">
              <option value="">{{ t.theWholeProject }}</option>
              @for (one of items; track one.item.id) {
                <option [value]="one.item.id">
                  {{ one.area ? one.area + ' · ' : '' }}{{ one.item.name }}
                </option>
              }
            </select>
          </app-field>
        }
        <div class="pair">
          <app-field [label]="t.totalToPay + paying.currency() + ')'">
            <input
              appControl
              inputmode="decimal"
              autocomplete="off"
              placeholder="0.00"
              [formField]="form.fields.amount"
            />
          </app-field>
          <app-field [label]="t.numberOfPayments">
            <input
              appControl
              inputmode="numeric"
              autocomplete="off"
              [formField]="form.fields.count"
            />
          </app-field>
          <app-field [label]="t.firstPayment">
            <input appControl type="date" [formField]="form.fields.first" />
          </app-field>
          <app-field [label]="t.every">
            <select appControl [formField]="form.fields.every">
              <option value="WEEK">{{ t.week }}</option>
              <option value="FORTNIGHT">{{ t.twoWeeks }}</option>
              <option value="MONTH">{{ t.month }}</option>
            </select>
          </app-field>
          <app-field [label]="t.account">
            <select appControl [formField]="form.fields.accountId">
              @for (account of accounts; track account.id) {
                <option [value]="account.id">{{ data.catalog.names.get(account.id) }}</option>
              }
            </select>
          </app-field>
          @if (paying.asksRate()) {
            <app-field [label]="t.exchangeRate + base + t.per1 + paying.currency()">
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
        <p class="notice" aria-live="polite">
          {{ t.theyStayPendingTheyDont(outcome()) }}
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
          <app-submit-button [label]="t.schedule" [busy]="form.busy()" [wait]="form.wait()" />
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
export class ScheduleDialog {
  protected readonly t = TEXT;
  private readonly api = inject(Api);
  private readonly toaster = inject(Toaster);
  private readonly transactions = inject(Transactions);
  /** Devuelve `true` si se guardó. */
  private readonly dialog = inject<DialogRef<boolean>>(DialogRef);
  private readonly workspace = inject(ActiveWorkspace).workspace();
  protected readonly data = inject<ScheduleDialogData>(DIALOG_DATA);

  protected readonly base = this.workspace?.baseCurrency ?? '';
  private readonly today = todayIn(this.workspace?.timezone ?? 'UTC');
  protected readonly items = itemsOf(this.data.summary);
  protected readonly accounts = payingAccounts(this.data.catalog, this.base);
  private readonly projectId = this.data.summary.project.id;
  private readonly once = new Once(this.data.summary.plannedPayments, async () => {
    const { projectId } = this;
    return (await firstValueFrom(this.api.invoke(projectSummary, { projectId }))).plannedPayments;
  });

  protected readonly form = apiForm({
    initial: {
      projectItemId: '',
      amount: '',
      count: '4',
      first: this.today,
      every: 'MONTH',
      accountId: this.accounts.at(0)?.id ?? '',
      exchangeRate: '',
    },
    rules: (path) => {
      positiveAmount(path.amount, () => this.paying.currency());
      validate(path.count, ({ value }) => {
        const count = Number(value());
        return Number.isInteger(count) && count >= 1 && count <= MAX
          ? undefined
          : { kind: 'count', message: TEXT.enterANumberFrom1(MAX) };
      });
      validate(path.count, ({ value, valueOf }) =>
        (parseAmount(valueOf(path.amount)) ?? Infinity) * 100 < Number(value())
          ? { kind: 'many', message: TEXT.thatsTooManyPaymentsFor }
          : undefined,
      );
      required(path.first, { message: TEXT.chooseTheDate });
      validate(path.exchangeRate, ({ value }) =>
        this.paying.asksRate() && parseRate(value()) === null
          ? { kind: 'rate', message: TEXT.enterTheExchangeRateLike }
          : undefined,
      );
    },
    fieldOfCode: { AMOUNT_MUST_BE_POSITIVE: 'amount', EXCHANGE_RATE_REQUIRED: 'exchangeRate' },
    send: () => this.save(),
  });
  protected readonly paying = payingMoney(
    this.form.model,
    this.data.catalog,
    this.base,
    () => this.today,
  );

  private readonly payments = computed(() => {
    const { amount, count, first, every } = this.form.model();
    const [total, times] = [parseAmount(amount), Number(count)];
    return total && Number.isInteger(times) && times >= 1 && times <= MAX && isDate(first)
      ? splitPayments(total, times, first, every as Every)
      : [];
  });
  protected readonly outcome = computed(() => {
    const all = this.payments();
    const [first, last] = [all.at(0), all.at(-1)];
    if (!first || !last) {
      return '';
    }
    const money = (value: number) => formatMoney(value, this.paying.currency());
    const from = formatDate(first.date, 'short');
    if (all.length === 1) {
      return TEXT.onePaymentOfOn(money(first.amount), from);
    }
    const each =
      first.amount === last.amount
        ? TEXT.paymentsOf(all.length, money(first.amount))
        : TEXT.ofAndTheLastOne(
            all.length - 1,
            all.length === 2 ? TEXT.payment : TEXT.payments,
            money(first.amount),
            money(last.amount),
          );
    return TEXT.fromTo(each, from, formatDate(last.date, 'short'));
  });
  private proposed = '';

  constructor() {
    // Lo que falta, sin lo que ya está programado
    effect(() => {
      const text = this.paying.asksRate() ? '' : this.left(this.form.model().projectItemId);
      untracked(() => {
        const before = this.proposed;
        this.proposed = text;
        if (before !== text && this.form.model().amount === before) {
          this.form.model.update((value) => ({ ...value, amount: text }));
        }
      });
    });
  }

  private left(itemId: string): string {
    const { summary } = this.data;
    const remaining = itemId
      ? this.items.find(({ item }) => item.id === itemId)?.remaining
      : summary.remaining;
    const planned = summary.plannedPayments
      .filter(({ projectItemId }) => !itemId || projectItemId === itemId)
      .reduce((sum, { amount, amountBase }) => sum + (amountBase ?? amount), 0);
    const left = Math.round(((remaining ?? 0) - planned) * 100) / 100;
    return left > 0 ? amountText(left, this.base) : '';
  }

  private async save(): Promise<void> {
    const { accountId, projectItemId, exchangeRate } = this.form.model();
    const rate = this.paying.asksRate() ? parseRate(exchangeRate) : null;
    const payments = this.payments();
    const { projectId } = this;
    const body = {
      accountId,
      payments,
      projectItemId: projectItemId || undefined,
      exchangeRate: rate ?? undefined,
    };
    // Se guardan todos o ninguno: con encontrar el primero basta
    await this.transactions.creating(
      this.once.create(
        async () =>
          (await firstValueFrom(this.api.invoke(createPaymentPlan, { projectId, body })))[0],
        (one) =>
          one.amount === payments[0].amount &&
          one.date === payments[0].date &&
          one.accountId === accountId &&
          one.projectItemId === body.projectItemId,
      ),
    );
    if (rate) {
      const date = payments[0].date < this.today ? payments[0].date : this.today;
      const known = { fromCurrency: this.paying.currency(), toCurrency: this.base, date, rate };
      await rememberRate(this.api, this.data.catalog.rates, known, this.today);
    }
    this.toaster.show(payments.length === 1 ? TEXT.paymentScheduled : TEXT.paymentsScheduled);
    this.transactions.notify();
    this.dialog.close(true);
  }

  protected cancel(): void {
    if (!this.form.busy()) {
      this.dialog.close();
    }
  }
}
