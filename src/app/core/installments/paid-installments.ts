import { Component, computed, effect, input, linkedSignal, output } from '@angular/core';
import { InstallmentPlan } from '../../shared/api/models';
import { formatDate, monthRange } from '../../shared/format/dates';
import { MoneyPipe } from '../../shared/format/money';
import { Due, payable } from './due';

/** Qué cuotas entran en el pago de una tarjeta. No son otro pago: quedan marcadas con este. */
@Component({
  selector: 'app-paid-installments',
  imports: [MoneyPipe],
  template: `
    <fieldset>
      <legend>¿Qué cuotas entran en este pago?</legend>
      <p class="hint">Quedarán como pagadas en Cuotas. No se anota otro movimiento.</p>
      @for (row of rows(); track row.id) {
        <label class="check">
          <input type="checkbox" [checked]="selected().has(row.id)" (change)="toggle(row.id)" />
          <span>
            {{ row.due.plan.description }} · cuota {{ row.due.installment.number }} de
            {{ row.due.plan.installmentsCount }}
            <span class="hint">{{ row.due.overdue ? 'venció' : 'vence' }} el {{ row.day }}</span>
          </span>
          <strong>{{ row.due.installment.estimatedAmount | money: currency() }}</strong>
        </label>
      }
      @if (outside() > 0) {
        <p class="hint">Además debes {{ outside() | money: currency() }} fuera de cuotas.</p>
      }
    </fieldset>
  `,
  styles: `
    fieldset {
      display: grid;
      gap: var(--space-1);
      min-inline-size: 0;
      margin: 0;
      padding: 0;
      border: 0;
    }
    legend {
      padding: 0;
      font-weight: 600;
    }
    .check {
      span {
        flex: 1;
        min-inline-size: 0;
        overflow-wrap: anywhere;
      }
      .hint {
        display: block;
      }
      strong {
        flex: none;
        font-variant-numeric: tabular-nums;
      }
    }
  `,
})
export class PaidInstallments {
  readonly plans = input.required<readonly InstallmentPlan[]>();
  readonly date = input.required<string>();
  readonly today = input.required<string>();
  /** Lo que se debe en la tarjeta fuera de estos planes. */
  readonly outside = input.required<number>();
  readonly currency = input.required<string>();
  readonly chosen = output<readonly Due[]>();

  protected readonly rows = computed(() => {
    const { to } = monthRange((this.date() || this.today()).slice(0, 7));
    return payable(this.plans(), { to, today: this.today(), outside: this.outside() }).map(
      ({ due, likely }) => ({
        due,
        likely,
        id: `${due.plan.id}:${due.installment.number}`,
        day: formatDate(due.installment.dueDate, 'short'),
      }),
    );
  });
  protected readonly selected = linkedSignal(
    () => new Set(this.rows().flatMap(({ id, likely }) => (likely ? [id] : []))),
  );

  constructor() {
    effect(() => {
      const selected = this.selected();
      this.chosen.emit(this.rows().flatMap(({ id, due }) => (selected.has(id) ? [due] : [])));
    });
  }

  protected toggle(id: string): void {
    this.selected.update((all) => {
      const next = new Set(all);
      if (!next.delete(id)) {
        next.add(id);
      }
      return next;
    });
  }
}
