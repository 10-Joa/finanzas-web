import { Dialog } from '@angular/cdk/dialog';
import { Component, computed, inject, input, linkedSignal, resource, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { loadCatalog } from '../../core/transactions/catalog';
import { Transactions } from '../../core/transactions/transactions';
import { ActiveWorkspace } from '../../core/workspace/active-workspace';
import { Api } from '../../shared/api/api';
import { goalProgress, savingsSummary } from '../../shared/api/functions';
import { Goal, GoalProgress, GoalStatus } from '../../shared/api/models';
import { formatDate } from '../../shared/format/dates';
import { formatMoney } from '../../shared/format/money';
import { EmptyState } from '../../shared/ui/empty-state';
import { LoadState } from '../../shared/ui/load-state';
import { PageHeader } from '../../shared/ui/page-header';
import { ProgressBar } from '../../shared/ui/progress-bar';
import { GOAL_STATUS, dateOf, inOrder, matches, statusOf } from './goal';
import { GoalDetail } from './goal-detail';
import { openGoal } from './goal-dialog';
import { GoalTag } from './goal-tag';

/** Cuántas se ven de una vez. */
const PAGE = 20;
const DIVIDERS: Partial<Record<GoalStatus, string>> = {
  ACHIEVED: 'Logradas',
  CANCELLED: 'Canceladas',
};

/** Las metas y el detalle de la elegida. En el celular, primero la lista y al tocar una, su detalle. */
@Component({
  selector: 'app-goals-page',
  imports: [EmptyState, GoalDetail, GoalTag, LoadState, PageHeader, ProgressBar, RouterLink],
  template: `
    <app-page-header
      heading="Metas de ahorro"
      subtitle="Para qué ahorras, cuánto llevas y cuándo llegarías."
    >
      @if (active.canEdit()) {
        <button
          type="button"
          class="btn btn-primary"
          [disabled]="!data.hasValue()"
          (click)="create()"
        >
          + Nueva meta
        </button>
      }
    </app-page-header>
    <app-load-state [of]="data" />
    @if (data.hasValue()) {
      @if (cards().length === 0) {
        <app-empty-state
          heading="Aún no tienes metas"
          description="Un viaje, una casa, un fondo para emergencias. Empieza solo con el nombre: el monto y la fecha los pones cuando los sepas."
        />
      } @else {
        <div class="split" [class.open]="chosen()">
          <div class="side">
            <p class="hint">
              Ahorro total en tus metas: <strong>{{ total() }}</strong>
              @if (missing(); as currencies) {
                <br />Falta sumar las que están en {{ currencies }}: no hay tipo de cambio.
              }
            </p>
            @if (cards().length > 1) {
              <div class="find">
                <input
                  type="search"
                  class="control"
                  aria-label="Buscar meta"
                  placeholder="Buscar meta"
                  autocomplete="off"
                  [value]="search()"
                  (input)="search.set(box.value)"
                  #box
                />
                <select
                  class="control"
                  aria-label="Mostrar"
                  [value]="only()"
                  (change)="only.set(choice.value)"
                  #choice
                >
                  @for (option of options(); track option.value) {
                    <option [value]="option.value" [selected]="option.value === only()">
                      {{ option.label }}
                    </option>
                  }
                </select>
              </div>
            }
            <p class="hint result" role="status">{{ result() }}</p>
            <ul class="list" aria-label="Tus metas">
              @for (card of visible(); track card.goal.id) {
                <li>
                  @if (card.divider) {
                    <h2>{{ card.divider }}</h2>
                  }
                  <div class="card">
                    <a
                      [routerLink]="[]"
                      [queryParams]="{ goal: card.goal.id }"
                      [attr.aria-current]="card.goal.id === selected()?.id ? 'true' : null"
                    >
                      <strong>{{ card.goal.name }}</strong>
                      @if (card.goal.progressPct !== undefined) {
                        <app-progress-bar [percent]="card.filled" />
                      }
                      <span class="hint">{{ card.amount }}</span>
                      @if (card.when) {
                        <span class="hint">{{ card.when }}</span>
                      }
                    </a>
                    <div class="foot">
                      <app-goal-tag [status]="card.status" />
                      @if (active.canEdit()) {
                        <button
                          type="button"
                          class="btn"
                          [attr.aria-label]="'Editar meta ' + card.goal.name"
                          (click)="edit(card.goal)"
                        >
                          Editar
                        </button>
                      }
                    </div>
                  </div>
                </li>
              } @empty {
                <li class="hint">Ninguna meta coincide. Prueba con otra palabra o estado.</li>
              }
            </ul>
            @if (hidden(); as more) {
              <button type="button" class="btn" (click)="limit.set(limit() + PAGE)">
                Ver más ({{ more }})
              </button>
            }
          </div>
          @if (selected(); as goal) {
            <app-goal-detail
              class="detail"
              [goal]="goal"
              [progress]="data.value().progress.get(goal.id)!"
              [catalog]="data.value().catalog"
              [goals]="data.value().savings.goals"
              (removed)="back()"
            />
          }
        </div>
      }
    }
  `,
  styleUrl: '../../shared/ui/master-detail.scss',
})
export class GoalsPage {
  private readonly api = inject(Api);
  private readonly dialog = inject(Dialog);
  private readonly router = inject(Router);
  protected readonly active = inject(ActiveWorkspace);
  /** De la dirección: `?goal=…`. */
  readonly goal = input<string>();

  protected readonly data = resource({
    params: () => this.active.id() ?? undefined,
    loader: async () => {
      const [catalog, savings] = await Promise.all([
        loadCatalog(this.api, this.active),
        firstValueFrom(this.api.invoke(savingsSummary)),
      ]);
      // Cuándo llegaría cada una no viene en la lista
      const progress = new Map<string, GoalProgress>(
        await Promise.all(
          savings.goals.map(
            async ({ id }) =>
              [id, await firstValueFrom(this.api.invoke(goalProgress, { goalId: id }))] as const,
          ),
        ),
      );
      return { catalog, savings, progress };
    },
  });
  private readonly goals = computed(() =>
    this.data.hasValue() ? this.data.value().savings.goals : [],
  );
  protected readonly total = computed(() =>
    this.data.hasValue()
      ? formatMoney(
          this.data.value().savings.totalSaved,
          this.active.workspace()?.baseCurrency ?? '',
        )
      : '',
  );
  protected readonly missing = computed(() =>
    this.data.hasValue() ? (this.data.value().savings.currenciesWithoutRate ?? []).join(' y ') : '',
  );
  protected readonly chosen = computed(() => this.goals().find(({ id }) => id === this.goal()));
  protected readonly cards = computed(() => inOrder(this.goals()).map((goal) => this.card(goal)));
  /** Sin elegir, la primera. Se conserva aunque baje en la lista: al lograrla no debe cambiar lo que se está viendo. */
  private readonly selectedId = linkedSignal<string | undefined, string | undefined>({
    source: () => this.chosen()?.id ?? this.cards().at(0)?.goal.id,
    computation: (id, previous) => {
      const kept = previous?.value;
      return !this.chosen() && this.goals().some((one) => one.id === kept) ? kept : id;
    },
  });
  protected readonly selected = computed(() =>
    this.goals().find(({ id }) => id === this.selectedId()),
  );

  protected readonly PAGE = PAGE;
  protected readonly search = signal('');
  /** Un estado, o vacío para todos. */
  protected readonly only = signal('');
  protected readonly options = computed(() => [
    { value: '', label: `Todos los estados (${this.cards().length})` },
    ...Object.entries(GOAL_STATUS).map(([value, label]) => ({
      value,
      label: `${label} (${this.cards().filter(({ status }) => status === value).length})`,
    })),
  ]);
  private readonly found = computed(() =>
    this.cards().filter(
      ({ status, goal }) =>
        (!this.only() || status === this.only()) && matches(goal, this.search()),
    ),
  );
  /** Al buscar otra cosa se empieza de nuevo. */
  protected readonly limit = linkedSignal({
    source: () => this.search() + this.only(),
    computation: () => PAGE,
  });
  protected readonly visible = computed(() =>
    this.found()
      .slice(0, this.limit())
      .map((card, i, all) => ({
        ...card,
        divider: card.status === all[i - 1]?.status ? undefined : DIVIDERS[card.status],
      })),
  );
  protected readonly hidden = computed(() => this.found().length - this.visible().length);
  /** Para quien no ve la lista cambiar. */
  protected readonly result = computed(() => {
    const count = this.found().length;
    return this.search() || this.only() ? `${count} ${count === 1 ? 'meta' : 'metas'}` : '';
  });

  constructor() {
    inject(Transactions).onChange(() => this.data.reload());
  }

  private card(goal: Goal) {
    const { saved, targetAmount, currency, destination, progressPct = 0 } = goal;
    const status = statusOf(goal);
    const money = (amount: number) => formatMoney(amount, currency);
    const estimated = this.data.hasValue()
      ? this.data.value().progress.get(goal.id)?.estimatedDate
      : undefined;
    return {
      goal,
      status,
      // Pasar del 100 % aquí es bueno: no se pinta de rojo
      filled: Math.min(100, progressPct),
      amount: targetAmount
        ? `${money(saved)} de ${money(targetAmount)} (${progressPct} %)`
        : saved > 0
          ? `${money(saved)} · Sin monto todavía`
          : 'Sin monto todavía',
      when: [
        destination,
        dateOf(goal),
        // Sin un monto planeado saldría del promedio, que al principio no dice nada
        status === 'ACTIVE' &&
          goal.plannedMonthly &&
          estimated &&
          `llegarías en ${formatDate(estimated, 'month').toLowerCase()}`,
      ]
        .filter(Boolean)
        .join(' · '),
    };
  }

  protected create(): void {
    if (this.data.hasValue()) {
      const { catalog, savings } = this.data.value();
      openGoal(this.dialog, { catalog, goals: savings.goals }).closed.subscribe((created) => {
        if (created) {
          // Con una búsqueda puesta, la nueva podría no verse
          this.search.set('');
          this.only.set('');
          void this.router.navigate([], { queryParams: { goal: created.id } });
        }
      });
    }
  }

  protected edit(goal: Goal): void {
    if (this.data.hasValue()) {
      const { catalog, savings } = this.data.value();
      openGoal(this.dialog, { catalog, goals: savings.goals, goal });
    }
  }

  protected back(): void {
    void this.router.navigate([], { queryParams: {} });
  }
}
