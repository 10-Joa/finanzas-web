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
    <app-dialog-frame heading="Programar pagos" [busy]="form.busy()">
      <form class="form" [formRoot]="form.fields">
        <p class="hint">{{ data.summary.project.name }}</p>
        @if (items.length > 0) {
          <app-field label="Trabajo">
            <select appControl [formField]="form.fields.projectItemId">
              <option value="">Todo el proyecto</option>
              @for (one of items; track one.item.id) {
                <option [value]="one.item.id">
                  {{ one.area ? one.area + ' · ' : '' }}{{ one.item.name }}
                </option>
              }
            </select>
          </app-field>
        }
        <div class="pair">
          <app-field [label]="'Total por pagar (' + paying.currency() + ')'">
            <input
              appControl
              inputmode="decimal"
              autocomplete="off"
              placeholder="0.00"
              [formField]="form.fields.amount"
            />
          </app-field>
          <app-field label="N.º de pagos">
            <input
              appControl
              inputmode="numeric"
              autocomplete="off"
              [formField]="form.fields.count"
            />
          </app-field>
          <app-field label="Primer pago">
            <input appControl type="date" [formField]="form.fields.first" />
          </app-field>
          <app-field label="Cada">
            <select appControl [formField]="form.fields.every">
              <option value="WEEK">Semana</option>
              <option value="FORTNIGHT">Dos semanas</option>
              <option value="MONTH">Mes</option>
            </select>
          </app-field>
          <app-field label="Cuenta">
            <select appControl [formField]="form.fields.accountId">
              @for (account of accounts; track account.id) {
                <option [value]="account.id">{{ data.catalog.names.get(account.id) }}</option>
              }
            </select>
          </app-field>
          @if (paying.asksRate()) {
            <app-field [label]="'Tipo de cambio: ' + base + ' por 1 ' + paying.currency()">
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
          {{ outcome() }} Quedan pendientes: no salen de tu cuenta hasta que confirmes cada uno.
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
          <app-submit-button label="Programar" [busy]="form.busy()" [wait]="form.wait()" />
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
      positiveAmount(path.amount);
      validate(path.count, ({ value }) => {
        const count = Number(value());
        return Number.isInteger(count) && count >= 1 && count <= MAX
          ? undefined
          : { kind: 'count', message: `Escribe un número del 1 al ${MAX}.` };
      });
      validate(path.count, ({ value, valueOf }) =>
        (parseAmount(valueOf(path.amount)) ?? Infinity) * 100 < Number(value())
          ? { kind: 'many', message: 'Son demasiados pagos para ese total.' }
          : undefined,
      );
      required(path.first, { message: 'Elige la fecha.' });
      validate(path.exchangeRate, ({ value }) =>
        this.paying.asksRate() && parseRate(value()) === null
          ? { kind: 'rate', message: 'Escribe el tipo de cambio, como 3.74.' }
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
      return `Un pago de ${money(first.amount)}, el ${from}.`;
    }
    const each =
      first.amount === last.amount
        ? `${all.length} pagos de ${money(first.amount)}`
        : `${all.length - 1} ${all.length === 2 ? 'pago' : 'pagos'} de ${money(first.amount)} y el último de ${money(last.amount)}`;
    return `${each}, del ${from} al ${formatDate(last.date, 'short')}.`;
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
    if (rate) {
      const date = payments[0].date < this.today ? payments[0].date : this.today;
      const known = { fromCurrency: this.paying.currency(), toCurrency: this.base, date, rate };
      await rememberRate(this.api, this.data.catalog.rates, known, this.today);
    }
    const { projectId } = this;
    const body = { accountId, payments, projectItemId: projectItemId || undefined };
    // Se guardan todos o ninguno: con encontrar el primero basta
    await this.once.create(
      async () =>
        (await firstValueFrom(this.api.invoke(createPaymentPlan, { projectId, body })))[0],
      (one) =>
        one.amount === payments[0].amount &&
        one.date === payments[0].date &&
        one.accountId === accountId &&
        one.projectItemId === body.projectItemId,
    );
    this.toaster.show(payments.length === 1 ? 'Pago programado.' : 'Pagos programados.');
    this.transactions.notify();
    this.dialog.close(true);
  }

  protected cancel(): void {
    if (!this.form.busy()) {
      this.dialog.close();
    }
  }
}
