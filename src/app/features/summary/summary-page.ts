import { Component, computed, inject, resource } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { loadNames } from '../../core/transactions/catalog';
import { NewTransactionButton } from '../../core/transactions/new-transaction-button';
import { TransactionList } from '../../core/transactions/transaction-list';
import { Transactions } from '../../core/transactions/transactions';
import { ActiveWorkspace } from '../../core/workspace/active-workspace';
import { Api } from '../../shared/api/api';
import { listTransactions } from '../../shared/api/functions';
import { EmptyState } from '../../shared/ui/empty-state';
import { LoadState } from '../../shared/ui/load-state';
import { PageHeader } from '../../shared/ui/page-header';

const LATEST = 10;

/** Últimos movimientos y pendientes. Los totales del mes, las categorías y los saldos llegan en F4B. */
@Component({
  selector: 'app-summary-page',
  imports: [EmptyState, LoadState, NewTransactionButton, PageHeader, TransactionList],
  template: `
    <app-page-header heading="Resumen" [subtitle]="active.workspace()?.name">
      <app-new-transaction-button />
    </app-page-header>
    <app-load-state [of]="data" />
    @if (data.hasValue()) {
      @let all = data.value();
      @if (all.latest.length + all.pending.length === 0) {
        <app-empty-state
          heading="Aún no hay movimientos"
          description="Anota un gasto, un ingreso o una transferencia y aparecerá aquí."
        />
      }
      <div class="columns">
        @if (all.latest.length > 0) {
          <section class="card" aria-labelledby="latest">
            <h2 id="latest">Últimos movimientos</h2>
            <app-transaction-list [items]="all.latest" [catalog]="all.catalog" />
          </section>
        }
        @if (pending().length > 0) {
          <section class="card" aria-labelledby="pending">
            <h2 id="pending">Pendientes</h2>
            <p class="hint">Aún no cambian tus saldos.</p>
            <app-transaction-list [items]="pending()" [catalog]="all.catalog" />
          </section>
        }
      </div>
    }
  `,
  styles: `
    .columns {
      display: grid;
      align-items: start;
      gap: var(--space-4);

      > * {
        min-inline-size: 0;
      }

      > :only-child {
        grid-column: 1 / -1;
      }

      @media (width >= 1024px) {
        grid-template-columns: 2fr 1fr;
      }
    }
    h2,
    .hint {
      margin-block-end: var(--space-2);
    }
  `,
})
export class SummaryPage {
  private readonly api = inject(Api);
  protected readonly active = inject(ActiveWorkspace);

  protected readonly data = resource({
    params: () => this.active.id() ?? undefined,
    loader: async () => {
      const [catalog, latest, pending] = await Promise.all([
        loadNames(this.api, this.active),
        firstValueFrom(this.api.invoke(listTransactions, { status: 'POSTED', limit: LATEST })),
        firstValueFrom(this.api.invoke(listTransactions, { status: 'PLANNED', limit: 200 })),
      ]);
      return { catalog, latest: latest.items, pending: pending.items };
    },
  });
  /** Primero lo que vence antes; el servidor los da al revés. */
  protected readonly pending = computed(() =>
    this.data.hasValue()
      ? this.data.value().pending.toSorted((a, b) => a.date.localeCompare(b.date))
      : [],
  );

  constructor() {
    inject(Transactions).onChange(() => this.data.reload());
  }
}
