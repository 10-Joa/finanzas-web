import { Component, computed, input, linkedSignal } from '@angular/core';
import { formatMoney } from '../../shared/format/money';
import { barsOf } from './bars';
import { Step } from './report';
import { texts } from '../../shared/i18n/language';

const TEXT = texts({
  es: {
    inProgress: ' (en curso)',
  },
  en: {
    inProgress: ' (in progress)',
  },
});

export interface ChartSeries {
  name: string;
  tone: 'income' | 'expense';
  /** Color de los negativos, si es otro. */
  below?: 'expense';
}

export interface ChartRow extends Pick<Step, 'id' | 'name' | 'short' | 'open'> {
  /** Uno por serie, en el mismo orden. */
  values: readonly number[];
}

/**
 * Barras por mes o por semana. Arriba dice los montos de la señalada, que empieza en la que está en curso. El dibujo no lo lee el lector de pantalla:
 * quien lo usa pone cerca una tabla con todos los montos.
 */
@Component({
  selector: 'app-bar-chart',
  template: `
    @if (picked(); as row) {
      <p class="when">{{ row.name }}{{ row.open ? t.inProgress : '' }}</p>
      <dl>
        @for (one of series(); track one.name; let i = $index) {
          <div>
            <dt>
              <span class="key" [class]="toneOf(one, row.values[i])" aria-hidden="true"></span
              >{{ one.name }}
            </dt>
            <dd>{{ money(row.values[i]) }}</dd>
          </div>
        }
      </dl>
    }
    <div class="plot" aria-hidden="true">
      @for (row of rows(); track row.id; let i = $index) {
        <div
          class="step"
          [class.picked]="row.id === picked()?.id"
          (pointerenter)="step.set(row.id)"
        >
          <div class="bars">
            <span class="zero" [style.inset-block-start.%]="drawn().zero"></span>
            @for (bar of drawn().bars[i]; track $index) {
              <span class="slot"
                ><span
                  class="bar"
                  [class]="toneOf(series()[$index], row.values[$index])"
                  [class.down]="bar.down"
                  [class.open]="row.open"
                  [style.inset-block-start.%]="bar.top"
                  [style.block-size.%]="bar.size"
                ></span
              ></span>
            }
          </div>
          <span class="name">{{ row.short }}</span>
        </div>
      }
    </div>
  `,
  styles: `
    dl {
      display: flex;
      flex-wrap: wrap;
      align-items: end;
      gap: var(--space-1) var(--space-4);
      margin: 0 0 var(--space-3);
    }
    .when {
      color: var(--color-text-muted);
      font-size: var(--text-sm);
    }
    dt {
      display: flex;
      align-items: center;
      gap: var(--space-1);
      color: var(--color-text-muted);
      font-size: var(--text-sm);
    }
    dd {
      margin: 0;
      font-weight: 700;
      font-variant-numeric: tabular-nums;
    }
    .key {
      inline-size: 10px;
      block-size: 10px;
      border-radius: 2px;
    }
    .plot {
      display: flex;
    }
    .step {
      flex: 1 1 0;
      min-inline-size: 0;
      border-radius: var(--radius-control);
      text-align: center;
    }
    .picked {
      background: var(--color-page);
    }
    .bars {
      position: relative;
      display: flex;
      justify-content: center;
      gap: 2px;
      block-size: 180px;
      margin-block-start: var(--space-2);
      padding-inline: 2px;
    }
    .slot {
      position: relative;
      flex: 0 1 24px;
    }
    .bar {
      position: absolute;
      inset-inline: 0;
      border-radius: 4px 4px 0 0;
    }
    .down {
      border-radius: 0 0 4px 4px;
    }
    .income {
      background: var(--color-income);
    }
    .expense {
      background: var(--color-expense);
    }
    /* Lo que está en curso aún no termina: a rayas */
    .open {
      mask-image: repeating-linear-gradient(135deg, #000 0 4px, rgb(0 0 0 / 45%) 4px 7px);
    }
    .zero {
      position: absolute;
      inset-inline: 0;
      z-index: 1;
      border-block-start: 1px solid var(--color-field-border);
    }
    .name {
      color: var(--color-text-muted);
      font-size: 0.6875rem;

      @media (width >= 768px) {
        font-size: var(--text-sm);
      }
    }
    .picked .name {
      color: var(--color-text);
      font-weight: 600;
    }
  `,
})
export class BarChart {
  protected readonly t = TEXT;
  readonly series = input.required<readonly ChartSeries[]>();
  readonly rows = input.required<readonly ChartRow[]>();
  readonly currency = input.required<string>();

  protected readonly money = (amount: number) => formatMoney(amount, this.currency());
  protected readonly toneOf = ({ tone, below }: ChartSeries, value: number) =>
    value < 0 ? (below ?? tone) : tone;
  /** El señalado con el puntero o el dedo. Al cambiar el periodo vuelve a la que está en curso. */
  protected readonly step = linkedSignal(
    () => (this.rows().find(({ open }) => open) ?? this.rows().at(-1))?.id,
  );
  protected readonly picked = computed(() => this.rows().find(({ id }) => id === this.step()));
  protected readonly drawn = computed(() => barsOf(this.rows().map(({ values }) => values)));
}
