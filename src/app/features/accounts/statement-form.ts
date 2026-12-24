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
      <p class="hint">Pagado el {{ day(paid) }}.</p>
    }
    @if (active.canEdit()) {
      <form class="form" [formRoot]="form.fields">
        <div class="pair">
          <app-field label="Fecha de corte">
            <input appControl type="date" [formField]="form.fields.closingDate" />
          </app-field>
          <app-field label="Fecha de pago">
            <input appControl type="date" [formField]="form.fields.dueDate" />
          </app-field>
          <app-field label="Monto del estado (opcional)">
            <input
              appControl
              inputmode="decimal"
              autocomplete="off"
              placeholder="0.00"
              [formField]="form.fields.statementAmount"
            />
          </app-field>
          <app-field label="Pago mínimo (opcional)">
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
            Cancelar
          </button>
          <app-submit-button label="Guardar" [busy]="form.busy()" [wait]="form.wait()" />
        </div>
      </form>
    } @else {
      <dl>
        <dt>Fecha de corte</dt>
        <dd>{{ form.model().closingDate | businessDate: 'full' }}</dd>
        <dt>Fecha de pago</dt>
        <dd>{{ form.model().dueDate | businessDate: 'full' }}</dd>
        <dt>Monto del estado</dt>
        <dd>{{ statement()?.statementAmount | money: card().currency }}</dd>
        <dt>Pago mínimo</dt>
        <dd>{{ statement()?.minimumPayment | money: card().currency }}</dd>
      </dl>
    }
  `,
  styles: `
    .pair {
      display: grid;
      align-items: start;
      gap: var(--space-3);

      @media (width >= 480px) {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }
    }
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
      required(path.closingDate, { message: 'Elige la fecha de corte.' });
      required(path.dueDate, { message: 'Elige la fecha de pago.' });
      validate(path.dueDate, ({ value, valueOf }) =>
        value() && value() < valueOf(path.closingDate)
          ? { kind: 'order', message: 'El pago no puede ser antes del corte.' }
          : undefined,
      );
      optionalAmount(path.statementAmount);
      optionalAmount(path.minimumPayment);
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
        ? `Son las fechas de siempre: corte el día ${closingDay} y pago el día ${dueDay}. Guarda solo si este mes cambian o quieres anotar los montos.`
        : 'Esta tarjeta no tiene días de corte y pago fijos. Se añaden al editarla.';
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
    this.toaster.show('Estado de cuenta guardado.');
    this.done.emit();
  }
}
