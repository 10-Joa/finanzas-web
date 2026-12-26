import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { Component, computed, effect, inject, untracked } from '@angular/core';
import { FormField, FormRoot, maxLength, required, validate } from '@angular/forms/signals';
import { firstValueFrom } from 'rxjs';
import { positiveAmount } from '../../core/forms/amount-rules';
import { apiForm } from '../../core/forms/api-form';
import { Catalog } from '../../core/transactions/catalog';
import { SaveAttempt, looksSame, shortMessage, shortOf } from '../../core/transactions/entry';
import { rememberRate } from '../../core/transactions/remember-rate';
import { Settle } from '../../core/transactions/settle';
import { Transactions } from '../../core/transactions/transactions';
import { ActiveWorkspace } from '../../core/workspace/active-workspace';
import { Api } from '../../shared/api/api';
import { createPayment } from '../../shared/api/functions';
import { ProjectSummary, Transaction } from '../../shared/api/models';
import { amountText, parseAmount, parseRate } from '../../shared/format/amounts';
import { formatDate, todayIn } from '../../shared/format/dates';
import { formatMoney } from '../../shared/format/money';
import { DialogFrame } from '../../shared/ui/dialog-frame';
import { ErrorMessage } from '../../shared/ui/error-message';
import { Control, Field } from '../../shared/ui/field';
import { SubmitButton } from '../../shared/ui/submit-button';
import { Toaster } from '../../shared/ui/toast';
import { payingAccounts, payingMoney } from './payment-money';
import { ITEM_STATUS, itemsOf, statusAfter } from './project';

export interface PaymentDialogData {
  catalog: Catalog;
  summary: ProjectSummary;
  /** Los pagos ya hechos, para avisar si parece el mismo. */
  paid: readonly Transaction[];
  itemId?: string;
}

/** Anotar un pago ya hecho. Si había uno programado, ofrece confirmar ese en vez de anotar otro. */
@Component({
  selector: 'app-payment-dialog',
  imports: [Control, DialogFrame, ErrorMessage, Field, FormField, FormRoot, SubmitButton],
  template: `
    <app-dialog-frame heading="Registrar pago" [busy]="form.busy()">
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
        @if (planned(); as next) {
          <div class="notice">
            <p>
              Tienes programado un pago de {{ money(next.amount, next.currency) }} para el
              {{ day(next.date) }}.
            </p>
            <button type="button" class="link" (click)="confirm(next)">Es ese: confirmarlo</button>
          </div>
        }
        <div class="pair">
          <app-field [label]="'Monto (' + paying.currency() + ')'">
            <input
              appControl
              inputmode="decimal"
              autocomplete="off"
              placeholder="0.00"
              [formField]="form.fields.amount"
            />
          </app-field>
          <app-field label="Fecha">
            <input appControl type="date" [formField]="form.fields.date" />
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
          <app-field label="Nota (opcional)">
            <input appControl autocomplete="off" [formField]="form.fields.note" />
          </app-field>
        </div>
        @if (rest(); as amount) {
          <button type="button" class="link" (click)="payRest(amount)">
            Poner lo que falta: {{ money(amount, base) }}
          </button>
        }
        <p class="notice" [class.warning]="outcome().over" aria-live="polite">
          {{ outcome().says }} Es el mismo movimiento que verás en Semana y en el Resumen.
        </p>
        @if (repeated()) {
          <p class="problem">
            Ya hay un pago igual ese día, de la misma cuenta. ¿Seguro que es otro?
          </p>
        }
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
          <app-submit-button label="Guardar pago" [busy]="form.busy()" [wait]="form.wait()" />
        </div>
      </form>
    </app-dialog-frame>
  `,
  styles: `
    .notice {
      margin: 0;
    }
    button.link {
      justify-self: start;
      text-align: start;
    }
    .problem {
      color: var(--color-danger);
    }
  `,
})
export class PaymentDialog {
  private readonly api = inject(Api);
  private readonly settle = inject(Settle);
  private readonly toaster = inject(Toaster);
  private readonly transactions = inject(Transactions);
  /** Devuelve `true` si se guardó. */
  private readonly dialog = inject<DialogRef<boolean>>(DialogRef);
  private readonly workspace = inject(ActiveWorkspace).workspace();
  protected readonly data = inject<PaymentDialogData>(DIALOG_DATA);

  protected readonly money = formatMoney;
  protected readonly day = formatDate;
  protected readonly base = this.workspace?.baseCurrency ?? '';
  private readonly today = todayIn(this.workspace?.timezone ?? 'UTC');
  protected readonly items = itemsOf(this.data.summary);
  protected readonly accounts = payingAccounts(this.data.catalog, this.base);
  private readonly attempt = new SaveAttempt();

  protected readonly form = apiForm({
    initial: {
      projectItemId: this.data.itemId ?? '',
      amount: '',
      date: this.today,
      accountId: this.accounts.at(0)?.id ?? '',
      exchangeRate: '',
      note: '',
    },
    rules: (path) => {
      positiveAmount(path.amount);
      validate(path.amount, () => {
        const { amount, accountId } = this.form.model();
        const { catalog } = this.data;
        const entry = { type: 'EXPENSE' as const, amount, accountId, pending: false };
        const available = shortOf(entry, catalog, catalog.balances);
        return available === undefined
          ? undefined
          : {
              kind: 'short',
              message: shortMessage(
                catalog.names.get(accountId) ?? '',
                available,
                this.paying.currency(),
              ),
            };
      });
      required(path.date, { message: 'Elige la fecha.' });
      validate(path.date, ({ value }) =>
        value() > this.today
          ? { kind: 'future', message: 'Ese día aún no llega. Usa «Programar pagos».' }
          : undefined,
      );
      validate(path.exchangeRate, ({ value }) =>
        this.paying.asksRate() && parseRate(value()) === null
          ? { kind: 'rate', message: 'Escribe el tipo de cambio, como 3.74.' }
          : undefined,
      );
      maxLength(path.note, 500, { message: 'Usa hasta 500 caracteres.' });
    },
    fieldOfCode: { AMOUNT_MUST_BE_POSITIVE: 'amount', EXCHANGE_RATE_REQUIRED: 'exchangeRate' },
    send: () => this.save(),
  });
  protected readonly paying = payingMoney(
    this.form.model,
    this.data.catalog,
    this.base,
    () => this.form.model().date,
  );

  private readonly item = computed(() =>
    this.items.find(({ item }) => item.id === this.form.model().projectItemId),
  );
  /** El próximo programado de lo elegido. */
  protected readonly planned = computed(() =>
    this.data.summary.plannedPayments
      .filter(({ projectItemId }) => (projectItemId ?? '') === this.form.model().projectItemId)
      .sort((a, b) => a.date.localeCompare(b.date))
      .at(0),
  );
  private readonly missing = computed(
    () => (this.item() ?? (this.items.length === 0 ? this.data.summary : undefined))?.remaining,
  );
  /** Solo si se paga en la moneda del presupuesto. */
  protected readonly rest = computed(() => {
    const missing = this.missing();
    return missing && missing > 0 && !this.paying.asksRate() ? missing : null;
  });
  protected readonly outcome = computed(() => {
    const amount = this.paying.inBase();
    if (!amount) {
      return { says: '', over: false };
    }
    const one = this.item();
    const money = (value: number) => formatMoney(value, this.base);
    if (!one) {
      const { paid, budget } = this.data.summary;
      return {
        says: `El proyecto queda con ${money(paid + amount)} pagados${budget ? ` de ${money(budget)}` : ''}.`,
        over: !!budget && Math.round((paid + amount - budget) * 100) > 0,
      };
    }
    const after = statusAfter(one, amount);
    const of = one.item.budgetAmount ? ` de ${money(one.item.budgetAmount)}` : '';
    return {
      says: `«${one.item.name}» queda en ${ITEM_STATUS[after.status]}: ${money(after.paid)}${of}.`,
      over: after.status === 'OVER_BUDGET',
    };
  });
  protected readonly repeated = computed(() => {
    const { amount, date, accountId } = this.form.model();
    const typed = { type: 'EXPENSE' as const, amount: parseAmount(amount) ?? 0, date, accountId };
    return this.data.paid.some((one) => looksSame(one, typed));
  });
  private proposedNote = '';

  constructor() {
    // En Semana y en el Resumen se lee la nota: se propone el trabajo, y se puede cambiar
    effect(() => {
      const name = this.item()?.item.name ?? '';
      untracked(() => {
        const before = this.proposedNote;
        this.proposedNote = name;
        if (before !== name && this.form.model().note === before) {
          this.form.model.update((value) => ({ ...value, note: name }));
        }
      });
    });
  }

  protected payRest(amount: number): void {
    this.form.model.update((value) => ({ ...value, amount: amountText(amount, this.base) }));
  }

  protected confirm(transaction: Transaction): void {
    if (!this.form.busy()) {
      this.dialog.close();
      void this.settle.open({ transaction });
    }
  }

  private async save(): Promise<void> {
    const { amount, date, accountId, note, projectItemId, exchangeRate } = this.form.model();
    const rate = this.paying.asksRate() ? parseRate(exchangeRate) : null;
    if (rate) {
      // El contrato no lo pide aquí: el servidor usa el último guardado
      const known = { fromCurrency: this.paying.currency(), toCurrency: this.base, date, rate };
      await rememberRate(this.api, this.data.catalog.rates, known, this.today);
    }
    const body = {
      amount: parseAmount(amount) ?? 0,
      date,
      accountId,
      projectItemId: projectItemId || undefined,
      note: note.trim() || undefined,
    };
    await firstValueFrom(
      this.api.invoke(createPayment, {
        projectId: this.data.summary.project.id,
        'Idempotency-Key': this.attempt.keyFor(body),
        body,
      }),
    );
    this.toaster.show('Pago guardado.');
    this.transactions.notify();
    this.dialog.close(true);
  }

  protected cancel(): void {
    if (!this.form.busy()) {
      this.dialog.close();
    }
  }
}
