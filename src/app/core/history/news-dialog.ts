import { Component, computed, inject, resource } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Api } from '../../shared/api/api';
import { AuditEntry } from '../../shared/api/models';
import { addDays, formatDate, formatTime, todayIn } from '../../shared/format/dates';
import { DialogFrame } from '../../shared/ui/dialog-frame';
import { Icon, IconName } from '../../shared/ui/icon';
import { LoadState } from '../../shared/ui/load-state';
import { ActiveWorkspace } from '../workspace/active-workspace';
import { amountOf, kindOf, whatOf, whoOf } from './history';
import { historyNames } from './history-names';
import { News } from './news';
import { texts } from '../../shared/i18n/language';

const TEXT = texts({
  es: {
    news: 'Novedades',
    newOne: 'nueva',
    newMany: 'nuevas',
    newBadge: 'Nuevo',
    thereAreNoChangesIn: 'Todavía no hay cambios en este espacio.',
    viewFullHistory: 'Ver todo el historial',
    today: 'Hoy',
    yesterday: 'Ayer',
  },
  en: {
    news: 'Activity',
    newOne: 'new',
    newMany: 'new',
    newBadge: 'New',
    thereAreNoChangesIn: 'Nothing has happened in this space yet.',
    viewFullHistory: 'View full history',
    today: 'Today',
    yesterday: 'Yesterday',
  },
});

type Tone = 'income' | 'expense' | 'money' | 'plan' | 'space';

/** El dibujo y el color de cada cosa. Lo que no esté se enseña como un ajuste del espacio. */
const LOOKS: Record<string, [IconName, Tone] | undefined> = {
  INCOME: ['income', 'income'],
  EXPENSE: ['expense', 'expense'],
  TRANSFER: ['transfer', 'money'],
  transaction: ['transfer', 'money'],
  account: ['accounts', 'money'],
  account_type: ['accounts', 'money'],
  card_statement: ['installments', 'money'],
  installment_plan: ['installments', 'money'],
  exchange_rate: ['transfer', 'money'],
  recurring_rule: ['repeat', 'money'],
  import: ['import', 'money'],
  category: ['tag', 'plan'],
  budget: ['budgets', 'plan'],
  project: ['projects', 'plan'],
  project_area: ['projects', 'plan'],
  project_item: ['projects', 'plan'],
  goal: ['goals', 'plan'],
  goal_place: ['goals', 'plan'],
  goal_item: ['goals', 'plan'],
  contribution: ['goals', 'plan'],
  member: ['people', 'space'],
  invitation: ['people', 'space'],
};

/** Los últimos cambios del espacio, por día, con los que aún no se habían visto marcados. El resto está en el historial. */
@Component({
  selector: 'app-news-dialog',
  imports: [DialogFrame, Icon, LoadState, RouterLink],
  template: `
    <app-dialog-frame [heading]="t.news">
      <p class="hint space">
        {{ active.workspace()?.name }}
        @if (fresh(); as count) {
          <span class="count">{{ count }} {{ count === 1 ? t.newOne : t.newMany }}</span>
        }
      </p>
      <app-load-state [of]="data" />
      @if (data.hasValue()) {
        @for (day of days(); track day.name) {
          <section [attr.aria-label]="day.name">
            <h3>{{ day.name }}</h3>
            <ul>
              @for (one of day.entries; track one.id) {
                <li [class.fresh]="one.fresh">
                  <span class="badge" [class]="one.tone"><app-icon [name]="one.icon" /></span>
                  <div>
                    <p>
                      <strong>{{ one.who }}</strong> {{ one.what }}
                    </p>
                    <p class="hint">
                      {{ one.time }}
                      @if (one.fresh) {
                        <span class="visually-hidden">{{ t.newBadge }}</span>
                      }
                    </p>
                  </div>
                  @if (one.amount) {
                    <span class="amount" [class]="one.tone">{{ one.amount }}</span>
                  }
                </li>
              }
            </ul>
          </section>
        } @empty {
          <div class="empty">
            <span class="badge space"><app-icon name="bell" /></span>
            <p>{{ t.thereAreNoChangesIn }}</p>
          </div>
        }
        <footer>
          <a class="btn" routerLink="/settings/history">{{ t.viewFullHistory }}</a>
        </footer>
      }
    </app-dialog-frame>
  `,
  styles: `
    p.space {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-2);
      margin-block-start: calc(-1 * var(--space-3));
      overflow-wrap: anywhere;
    }
    .count {
      padding: 2px var(--space-2);
      border-radius: 1rem;
      background: var(--color-primary);
      color: var(--color-on-primary);
      font-weight: 600;
    }
    h3 {
      margin-block: var(--space-4) var(--space-1);
      color: var(--color-text-muted);
      font-size: var(--text-sm);
      font-weight: 600;
    }
    ul {
      display: grid;
      gap: 2px;
      // El fondo de lo nuevo sobresale, y así el texto queda alineado con el título
      margin-inline: calc(-1 * var(--space-2));
      list-style: none;
    }
    li {
      display: flex;
      align-items: center;
      gap: var(--space-3);
      padding: var(--space-2);
      border-radius: var(--radius-control);

      > div {
        flex: 1;
        min-inline-size: 0;
        overflow-wrap: anywhere;
      }
    }
    .fresh {
      background: var(--color-page);

      .hint::before {
        content: '';
        display: inline-block;
        inline-size: 0.5rem;
        block-size: 0.5rem;
        margin-inline-end: var(--space-1);
        border-radius: 50%;
        background: var(--color-primary);
      }
    }
    .badge {
      display: grid;
      flex: none;
      place-items: center;
      inline-size: 2.5rem;
      block-size: 2.5rem;
      border-radius: 50%;

      &.income,
      &.space {
        background: var(--color-primary-soft);
        color: var(--color-primary-strong);
      }
      &.expense {
        background: var(--color-danger-soft);
        color: var(--color-expense);
      }
      &.money {
        background: var(--color-planned-soft);
        color: var(--color-planned);
      }
      &.plan {
        background: var(--color-ongoing-soft);
        color: var(--color-ongoing);
      }
    }
    .amount {
      flex: none;
      font-weight: 600;
      font-variant-numeric: tabular-nums;

      &.income {
        color: var(--color-income);
      }
      &.expense {
        color: var(--color-expense);
      }
    }
    .empty {
      display: grid;
      justify-items: center;
      gap: var(--space-3);
      padding-block: var(--space-6);
      text-align: center;
    }
    // Siempre a la vista: la lista pasa por detrás
    footer {
      position: sticky;
      inset-block-end: calc(-1 * var(--space-6));
      margin: var(--space-3) calc(-1 * var(--space-6)) calc(-1 * var(--space-6));
      padding: var(--space-3) var(--space-6) var(--space-4);
      border-block-start: 1px solid var(--color-border);
      background: var(--color-surface);

      .btn {
        inline-size: 100%;
      }
    }
  `,
})
export class NewsDialog {
  protected readonly t = TEXT;
  private readonly api = inject(Api);
  private readonly news = inject(News);
  protected readonly active = inject(ActiveWorkspace);

  /** Vuelve a preguntar al abrir. Lo nuevo se fija aquí: al marcarlo como visto no debe perder su etiqueta. */
  protected readonly data = resource({
    loader: async () => {
      const [items, names] = await Promise.all([
        this.news.load(),
        historyNames(this.api, this.active, this.active.id() ?? ''),
      ]);
      const fresh = new Set(items.filter((entry) => this.news.isNew(entry)).map(({ id }) => id));
      this.news.markSeen(items);
      return { items, names, fresh };
    },
  });
  protected readonly fresh = computed(() =>
    this.data.hasValue() ? this.data.value().fresh.size : 0,
  );
  protected readonly days = computed(() => {
    if (!this.data.hasValue()) {
      return [];
    }
    const { items, names, fresh } = this.data.value();
    const { timeZone } = Intl.DateTimeFormat().resolvedOptions();
    const today = todayIn(timeZone);
    const nameOf = (date: string) =>
      date === today
        ? TEXT.today
        : date === addDays(today, -1)
          ? TEXT.yesterday
          : formatDate(date, date.slice(0, 4) === today.slice(0, 4) ? 'day' : 'short');
    const read = (entry: AuditEntry) => {
      const [icon, tone] = LOOKS[kindOf(entry)] ?? (['settings', 'space'] as const);
      return {
        ...{ id: entry.id, icon, tone, time: formatTime(entry.at), fresh: fresh.has(entry.id) },
        ...{ who: whoOf(entry, names.people), what: whatOf(entry, names) },
        amount: amountOf(entry, names),
      };
    };
    const days = new Map<string, ReturnType<typeof read>[]>();
    for (const entry of items) {
      const name = nameOf(todayIn(timeZone, new Date(entry.at)));
      days.set(name, [...(days.get(name) ?? []), read(entry)]);
    }
    return [...days].map(([name, entries]) => ({ name, entries }));
  });
}
