import { Component, input } from '@angular/core';

/** Poco, bastante o casi todo: el color de la barra. */
export type Level = 'low' | 'medium' | 'high';

export interface Figure {
  label: string;
  value: string;
  tone?: 'income' | 'expense';
  /** Una barra debajo: cuánto se llena, de 0 a 100, y qué es lo que se llena. */
  bar?: { filled: number; level: Level; label: string };
  /** Otra cifra, más chica. */
  detail?: string;
  /** Una frase debajo, que la explica. */
  note?: string;
  /** Toda la tarjeta se toca. Dice a dónde lleva. */
  action?: { label: string; run: () => void };
}

/** Las cifras grandes de una página: dos por fila en el celular, todas en una desde la tablet. */
@Component({
  selector: 'app-figures',
  template: `
    <dl [style.--figures]="items().length" [class.five]="items().length === 5">
      @for (figure of items(); track figure.label) {
        <div class="card">
          <dt>{{ figure.label }}</dt>
          <dd [class]="figure.tone">{{ figure.value }}</dd>
          @if (figure.bar; as bar) {
            <dd class="hint">
              <span class="track"
                ><span [class]="bar.level" [style.inline-size.%]="bar.filled"></span
              ></span>
              {{ bar.label }}
            </dd>
          }
          @if (figure.detail) {
            <dd class="hint detail">{{ figure.detail }}</dd>
          }
          @if (figure.note) {
            <dd class="hint">{{ figure.note }}</dd>
          }
          @if (figure.action; as action) {
            <dd>
              <button type="button" class="link" (click)="action.run()">
                {{ action.label }} ›
              </button>
            </dd>
          }
        </div>
      }
    </dl>
  `,
  styles: `
    dl {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: var(--space-3);
      margin: 0;

      @media (width >= 768px) {
        grid-template-columns: repeat(var(--figure-columns, var(--figures)), minmax(0, 1fr));
      }
    }
    /* Cinco no caben en una fila hasta la pantalla grande: tres y dos */
    .five {
      @media (768px <= width < 1280px) {
        grid-template-columns: repeat(6, minmax(0, 1fr));

        .card {
          grid-column: span 2;
        }
        .card:nth-child(n + 4) {
          grid-column: span 3;
        }
      }
      @media (width >= 1280px) {
        --figure-size: var(--text-h1);
      }
    }
    .card {
      position: relative;
      padding: var(--space-3);
    }
    .card:has(button):hover {
      border-color: var(--color-primary-border);
    }
    button {
      font-size: var(--text-sm);
    }
    button::after {
      content: '';
      position: absolute;
      inset: 0;
    }
    /* Si son impares, la última ocupa la fila: no queda un hueco */
    @media (width < 768px) {
      .card:last-child:nth-child(odd) {
        grid-column: 1 / -1;
      }
    }
    dt {
      color: var(--color-text-muted);
      font-size: var(--text-sm);
    }
    dd {
      margin: 0;
    }
    dd:not(.hint, :has(button)) {
      font-size: var(--text-h1);
      font-weight: 700;
      font-variant-numeric: tabular-nums;
      line-height: 1.3;
      overflow-wrap: anywhere;
    }
    .track {
      display: block;
      overflow: hidden;
      block-size: 8px;
      margin-block: var(--space-1);
      border-radius: 4px;
      background: var(--color-track);

      span {
        display: block;
        block-size: 100%;
        background: var(--color-level-low);
      }
      .medium {
        background: var(--color-level-medium);
      }
      .high {
        background: var(--color-level-high);
      }
    }
    .detail {
      color: var(--color-text);
      font-size: var(--text-base);
      font-weight: 600;
    }
    .income {
      color: var(--color-income);
    }
    .expense {
      color: var(--color-expense);
    }
    @media (width >= 1024px) {
      .card {
        padding: var(--space-4);
      }
      dd:not(.hint, :has(button)) {
        font-size: var(--figure-size, var(--text-kpi));
      }
    }
  `,
})
export class Figures {
  readonly items = input.required<readonly Figure[]>();
}
