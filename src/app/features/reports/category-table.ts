import { Component, computed, inject, input, linkedSignal, resource, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { Api } from '../../shared/api/api';
import { cardPurchasesByCategory } from '../../shared/api/functions';
import { CategoryReport } from '../../shared/api/models';
import { monthRange } from '../../shared/format/dates';
import { MoneyPipe } from '../../shared/format/money';
import { LoadState } from '../../shared/ui/load-state';
import { changeOf } from './report';
import { Value, texts } from '../../shared/i18n/language';

const TEXT = texts({
  es: {
    category: 'Categoría',
    thisMonth: 'Este mes',
    average: 'Promedio',
    change: 'Variación',
    whatYouBoughtByCard:
      'Lo que compraste con tarjeta este mes. No se suma a la tabla: cuenta cuando pagas la tarjeta.',
    cardPurchases: 'Compras con tarjeta',
    youDidntBuyAnythingBy: 'No compraste con tarjeta este mes.',
    viewAll: (all: Value) => `Ver todas (${all})`,
  },
  en: {
    category: 'Category',
    thisMonth: 'This month',
    average: 'Average',
    change: 'Change',
    whatYouBoughtByCard:
      'Card purchases this month. They aren’t in the table because they count when you pay the card.',
    cardPurchases: 'Card purchases',
    youDidntBuyAnythingBy: 'No card purchases this month.',
    viewAll: (all: Value) => `View all (${all})`,
  },
});

/** Cuántas se ven de una vez. */
const TOP = 8;

/** Lo gastado este mes en cada categoría contra su promedio, y dentro de «Pago de tarjetas», qué se compró con ellas. */
@Component({
  selector: 'app-category-table',
  imports: [LoadState, MoneyPipe],
  template: `
    <table>
      <thead>
        <tr>
          <th scope="col">{{ t.category }}</th>
          <th scope="col">{{ t.thisMonth }}</th>
          <th scope="col" class="average">{{ t.average }}</th>
          <th scope="col">{{ t.change }}</th>
        </tr>
      </thead>
      <tbody>
        @for (row of visible(); track row.id) {
          <tr>
            <th scope="row">
              @if (row.cards) {
                <button
                  type="button"
                  class="link"
                  [attr.aria-expanded]="open()"
                  (click)="open.set(!open())"
                >
                  {{ row.name }} {{ open() ? '▴' : '▾' }}
                </button>
              } @else {
                {{ row.name }}
              }
            </th>
            <td>{{ row.amount | money: currency() : { symbol: false } }}</td>
            <td class="average">{{ row.average | money: currency() : { symbol: false } }}</td>
            <td [class]="row.change.tone">{{ row.change.text }}</td>
          </tr>
          @if (row.cards && open()) {
            <tr>
              <td colspan="4" class="inside">
                <p class="hint">
                  {{ t.whatYouBoughtByCard }}
                </p>
                <app-load-state [of]="purchases" />
                @if (purchases.hasValue()) {
                  <ul [attr.aria-label]="t.cardPurchases">
                    @for (one of purchases.value().rows; track one.categoryId ?? one.name) {
                      <li>
                        <span>{{ one.name }}</span>
                        <strong>{{ one.amount | money: currency() : { symbol: false } }}</strong>
                      </li>
                    } @empty {
                      <li>{{ t.youDidntBuyAnythingBy }}</li>
                    }
                  </ul>
                }
              </td>
            </tr>
          }
        }
      </tbody>
    </table>
    @if (all().length > limit()) {
      <button type="button" class="btn" (click)="limit.set(all().length)">
        {{ t.viewAll(all().length) }}
      </button>
    }
  `,
  styleUrl: './tables.scss',
})
export class CategoryTable {
  protected readonly t = TEXT;
  private readonly api = inject(Api);
  readonly rows = input.required<CategoryReport['rows']>();
  readonly month = input.required<string>();
  readonly currency = input.required<string>();

  protected readonly open = signal(false);
  protected readonly limit = linkedSignal({ source: this.month, computation: () => TOP });
  protected readonly all = computed(() =>
    this.rows()
      .toSorted((a, b) => b.amount - a.amount)
      // La única sin categoría es la de los pagos de tarjeta
      .map((row) => ({
        ...row,
        id: row.categoryId ?? '',
        cards: !row.categoryId,
        change: changeOf(row),
      })),
  );
  protected readonly visible = computed(() => this.all().slice(0, this.limit()));
  protected readonly purchases = resource({
    // Con `rows`: si la página vuelve a pedir sus datos, esto también
    params: () => (this.open() ? { month: this.month(), rows: this.rows() } : undefined),
    loader: ({ params: { month } }) =>
      firstValueFrom(this.api.invoke(cardPurchasesByCategory, monthRange(month))),
  });
}
