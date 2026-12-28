import { Component, OnInit, effect, inject, input, output } from '@angular/core';
import { FormField, FormRoot, required, validate } from '@angular/forms/signals';
import { firstValueFrom } from 'rxjs';
import { optionalAmount } from '../../core/forms/amount-rules';
import { apiForm } from '../../core/forms/api-form';
import { ActiveWorkspace } from '../../core/workspace/active-workspace';
import { Api } from '../../shared/api/api';
import { upsertStatement } from '../../shared/api/functions';
import { Account, CardStatement } from '../../shared/api/models';
import { amountText, parseAmount } from '../../shared/format/amounts';
import { BusinessDatePipe, formatInstant } from '../../shared/format/dates';
import { MoneyPipe } from '../../shared/format/money';
import { ErrorMessage } from '../../shared/ui/error-message';
import { Control, Field } from '../../shared/ui/field';
import { SubmitButton } from '../../shared/ui/submit-button';
import { Toaster } from '../../shared/ui/toast';
import { usualDates } from './card-dates';
import { Value, texts } from '../../shared/i18n/language';

const TEXT = texts({
  es: {
    paidOn: (paid: Value) => `Pagado el ${paid}.`,
    closingDate: 'Fecha de corte',
    dueDate: 'Fecha de pago',
    statementAmountOptional: 'Monto del estado (opcional)',
    minimumPaymentOptional: 'Pago mínimo (opcional)',
    cancel: 'Cancelar',
    save: 'Guardar',
    statementAmount: 'Monto del estado',
    minimumPayment: 'Pago mínimo',
    chooseTheClosingDate: 'Elige la fecha de corte.',
    chooseTheDueDate: 'Elige la fecha de pago.',
    theDueDateCantBe: 'El pago no puede ser antes del corte.',
    theseAreTheUsualDates: (closingDay: Value, dueDay: Value) =>
      `Son las fechas de siempre: corte el día ${closingDay} y pago el día ${dueDay}. Guarda solo si este mes cambian o quieres anotar los montos.`,
    thisCardHasNoFixed: 'Esta tarjeta no tiene días de corte y pago fijos. Se añaden al editarla.',
    statementSaved: 'Estado de cuenta guardado.',
  },
  en: {
    paidOn: (paid: Value) => `Paid on ${paid}.`,
    closingDate: 'Closing date',
    dueDate: 'Due date',
    statementAmountOptional: 'Statement balance (optional)',
    minimumPaymentOptional: 'Minimum payment (optional)',
    cancel: 'Cancel',
    save: 'Save',
    statementAmount: 'Statement balance',
    minimumPayment: 'Minimum payment',
    chooseTheClosingDate: 'Choose the closing date.',
    chooseTheDueDate: 'Choose the due date.',
    theDueDateCantBe: 'The due date can’t be before the closing date.',
    theseAreTheUsualDates: (closingDay: Value, dueDay: Value) =>
      `These are the usual dates: it closes on day ${closingDay} and is due on day ${dueDay}. Save only if they change this month or you want to add the amounts.`,
    thisCardHasNoFixed: 'This card has no set closing and due days. Edit the card to add them.',
    statementSaved: 'Statement saved.',
  },
});

/** Un mes del estado de cuenta. Se crea de nuevo al cambiar de mes. */
@Component({
  selector: 'app-statement-form',
  imports: [
    BusinessDatePipe,
    Control,
    ErrorMessage,
    Field,
    FormField,
    FormRoot,
    MoneyPipe,
    SubmitButton,
  ],
  template: `
    @if (statement()?.paidAt; as paid) {
      <p class="hint">{{ t.paidOn(day(paid)) }}</p>
    }
    @if (active.canEdit()) {
      <form class="form" [formRoot]="form.fields">
        <div class="pair">
          <app-field [label]="t.closingDate">
            <input appControl type="date" [formField]="form.fields.closingDate" />
          </app-field>
          <app-field [label]="t.dueDate">
            <input appControl type="date" [formField]="form.fields.dueDate" />
          </app-field>
          <app-field [label]="t.statementAmountOptional">
            <input
              appControl
              inputmode="decimal"
              autocomplete="off"
              placeholder="0.00"
              [formField]="form.fields.statementAmount"
            />
          </app-field>
          <app-field [label]="t.minimumPaymentOptional">
            <input
              appControl
              inputmode="decimal"
              autocomplete="off"
              placeholder="0.00"
              [formField]="form.fields.minimumPayment"
            />
          </app-field>
        </div>
        @if (!statement()) {
          <p class="hint">{{ usual }}</p>
        }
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
          <app-submit-button [label]="t.save" [busy]="form.busy()" [wait]="form.wait()" />
        </div>
      </form>
    } @else {
      <dl>
        <dt>{{ t.closingDate }}</dt>
        <dd>{{ form.model().closingDate | businessDate: 'full' }}</dd>
        <dt>{{ t.dueDate }}</dt>
        <dd>{{ form.model().dueDate | businessDate: 'full' }}</dd>
        <dt>{{ t.statementAmount }}</dt>
        <dd>{{ statement()?.statementAmount | money: card().currency }}</dd>
        <dt>{{ t.minimumPayment }}</dt>
        <dd>{{ statement()?.minimumPayment | money: card().currency }}</dd>
      </dl>
    }
  `,
  styles: `
    dl {
      margin: 0;
    }
    dt {
      color: var(--color-text-muted);
      font-size: var(--text-sm);
    }
    dd {
      margin: 0 0 var(--space-2);
      font-weight: 600;
    }
  `,
})
export class StatementForm implements OnInit {
  protected readonly t = TEXT;
  private readonly api = inject(Api);
  private readonly toaster = inject(Toaster);
  protected readonly active = inject(ActiveWorkspace);
  readonly card = input.required<Account>();
  readonly period = input.required<string>();
  readonly statement = input<CardStatement>();
  readonly working = output<boolean>();
  readonly done = output();
  protected usual = '';
  protected readonly day = (instant: string) => formatInstant(instant, { time: false });

  protected readonly form = apiForm({
    initial: { closingDate: '', dueDate: '', statementAmount: '', minimumPayment: '' },
    rules: (path) => {
      required(path.closingDate, { message: TEXT.chooseTheClosingDate });
      required(path.dueDate, { message: TEXT.chooseTheDueDate });
      validate(path.dueDate, ({ value, valueOf }) =>
        value() && value() < valueOf(path.closingDate)
          ? { kind: 'order', message: TEXT.theDueDateCantBe }
          : undefined,
      );
      optionalAmount(path.statementAmount, () => this.card().currency);
      optionalAmount(path.minimumPayment, () => this.card().currency);
    },
    send: (value) => this.save(value),
  });

  constructor() {
    effect(() => this.working.emit(this.form.busy()));
  }

  ngOnInit(): void {
    const { closingDay, dueDay, currency } = this.card();
    const saved = this.statement();
    const usual = usualDates(this.period(), this.card());
    this.form.model.set({
      closingDate: saved?.closingDate ?? usual.closingDate,
      dueDate: saved?.dueDate ?? usual.dueDate,
      statementAmount: amountText(saved?.statementAmount, currency),
      minimumPayment: amountText(saved?.minimumPayment, currency),
    });
    this.usual =
      closingDay && dueDay
        ? TEXT.theseAreTheUsualDates(closingDay, dueDay)
        : TEXT.thisCardHasNoFixed;
  }

  protected cancel(): void {
    if (!this.form.busy()) {
      this.done.emit();
    }
  }

  private async save(value: {
    closingDate: string;
    dueDate: string;
    statementAmount: string;
    minimumPayment: string;
  }): Promise<void> {
    await firstValueFrom(
      this.api.invoke(upsertStatement, {
        accountId: this.card().id,
        period: this.period(),
        body: {
          closingDate: value.closingDate,
          dueDate: value.dueDate,
          statementAmount: parseAmount(value.statementAmount) ?? undefined,
          minimumPayment: parseAmount(value.minimumPayment) ?? undefined,
        },
      }),
    );
    this.toaster.show(TEXT.statementSaved);
    this.done.emit();
  }
}
