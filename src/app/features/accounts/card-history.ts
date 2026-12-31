import { Component, computed, input } from '@angular/core';
import { CardMonth } from '../../shared/api/models';
import { currencyWord } from '../../shared/format/currency-word';
import { formatDate } from '../../shared/format/dates';
import { formatMoney } from '../../shared/format/money';
import { Value, texts } from '../../shared/i18n/language';

const TEXT = texts({
  es: {
    monthByMonth: 'Mes a mes',
    whatYouSpentUpTo: 'Lo que gastaste hasta cada corte, y lo que pagaste por ese mes.',
    open: 'aún abierto',
    closes: (day: Value) => `Corta el ${day}`,
    closed: (day: Value) => `Cortó el ${day}`,
    spent: 'Gastado',
    spentIn: (word: Value) => `Gastado en ${word}`,
    fromTheBank: 'Según el banco',
    paid: 'Pagado',
  },
  en: {
    monthByMonth: 'Month by month',
    whatYouSpentUpTo: 'What you spent up to each closing date, and what you paid for that month.',
    open: 'still open',
    closes: (day: Value) => `Closes on ${day}`,
    closed: (day: Value) => `Closed on ${day}`,
    spent: 'Spent',
    spentIn: (word: Value) => `Spent in ${word}`,
    fromTheBank: 'From your bank',
    paid: 'Paid',
  },
});

/** Lo gastado en cada moneda y lo pagado con una tarjeta, periodo a periodo. */
@Component({
  selector: 'app-card-history',
  template: `
    @if (rows().length > 0) {
      <section class="card" aria-labelledby="card-history">
        <h2 id="card-history">{{ t.monthByMonth }}</h2>
        <p class="hint">{{ t.whatYouSpentUpTo }}</p>
        <ul class="rows">
          @for (row of rows(); track row.period) {
            <li>
              <div>
                <p class="month">
                  {{ row.name }}
                  @if (row.open) {
                    <span class="tag">{{ t.open }}</span>
                  }
                </p>
                <p class="hint">{{ row.closing }}</p>
              </div>
              <dl>
                @for (figure of row.figures; track figure.label) {
                  <div>
                    <dt>{{ figure.label }}</dt>
                    <dd>{{ figure.amount }}</dd>
                  </div>
                }
              </dl>
            </li>
          }
        </ul>
      </section>
    }
  `,
  styles: `
    :host:empty {
      display: none;
    }
    .month {
      font-weight: 600;
    }
    dl {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-2) var(--space-4);
      margin: 0;
    }
    dt {
      color: var(--color-text-muted);
      font-size: var(--text-sm);
    }
    dd {
      margin: 0;
      font-weight: 600;
      font-variant-numeric: tabular-nums;
    }
  `,
})
export class CardHistory {
  protected readonly t = TEXT;
  readonly months = input.required<readonly CardMonth[]>();
  readonly currency = input.required<string>();
  /** La segunda moneda de la tarjeta, si tiene. */
  readonly extra = input<string>();
  readonly today = input.required<string>();

  /** Los meses en los que no pasó nada no se enseñan. */
  protected readonly rows = computed(() => {
    const [currency, extra] = [this.currency(), this.extra()];
    return this.months()
      .filter(({ spent, extraSpent, paid, extraPaid, statementAmount, totalAmount }) =>
        [spent, extraSpent, paid, extraPaid, statementAmount, totalAmount].some(Boolean),
      )
      .map((month) => {
        const open = month.closingDate >= this.today();
        const bank = month.totalAmount ?? (extra ? undefined : month.statementAmount);
        const paid = [
          formatMoney(month.paid, currency),
          ...(extra && month.extraPaid ? [formatMoney(month.extraPaid, extra)] : []),
        ].join(' + ');
        const day = formatDate(month.closingDate);
        return {
          period: month.period,
          name: formatDate(month.period, 'month'),
          open,
          closing: open ? TEXT.closes(day) : TEXT.closed(day),
          figures: [
            {
              label: extra ? TEXT.spentIn(currencyWord(currency)) : TEXT.spent,
              amount: formatMoney(month.spent, currency),
            },
            ...(extra
              ? [
                  {
                    label: TEXT.spentIn(currencyWord(extra)),
                    amount: formatMoney(month.extraSpent, extra),
                  },
                ]
              : []),
            ...(bank === undefined
              ? []
              : [{ label: TEXT.fromTheBank, amount: formatMoney(bank, currency) }]),
            { label: TEXT.paid, amount: paid },
          ],
        };
      });
  });
}
