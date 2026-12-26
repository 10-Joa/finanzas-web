import { Dialog } from '@angular/cdk/dialog';
import { Component, computed, inject, input, linkedSignal, resource, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { loadCatalog } from '../../core/transactions/catalog';
import { Transactions } from '../../core/transactions/transactions';
import { ActiveWorkspace } from '../../core/workspace/active-workspace';
import { Api } from '../../shared/api/api';
import { projectSummary } from '../../shared/api/functions';
import { ProjectStatus, ProjectSummary } from '../../shared/api/models';
import { formatMoney } from '../../shared/format/money';
import { EmptyState } from '../../shared/ui/empty-state';
import { LoadState } from '../../shared/ui/load-state';
import { PageHeader } from '../../shared/ui/page-header';
import { ProgressBar } from './progress-bar';
import { PROJECT_STATUS, inOrder, matches, paidPercent, statusOf } from './project';
import { ProjectDetail } from './project-detail';
import { openProject } from './project-dialog';
import { StatusTag } from './status-tag';

/** Cuántos se ven de una vez. */
const PAGE = 20;
const DIVIDERS: Partial<Record<ProjectStatus, string>> = {
  DONE: 'Terminados',
  CANCELLED: 'Cancelados',
};

/** Los proyectos y el detalle del elegido. En el celular, primero la lista y al tocar uno, su detalle. */
@Component({
  selector: 'app-projects-page',
  imports: [EmptyState, LoadState, PageHeader, ProgressBar, ProjectDetail, RouterLink, StatusTag],
  template: `
    <app-page-header
      heading="Proyectos"
      subtitle="Una obra, un viaje, un evento: cuánto cuesta y cuánto llevas pagado."
    >
      @if (active.canEdit()) {
        <button
          type="button"
          class="btn btn-primary"
          [disabled]="!data.hasValue()"
          (click)="create()"
        >
          + Nuevo proyecto
        </button>
      }
    </app-page-header>
    <app-load-state [of]="data" />
    @if (data.hasValue()) {
      @if (cards().length === 0) {
        <app-empty-state
          heading="Aún no tienes proyectos"
          description="Empieza solo con el nombre. El presupuesto, los trabajos y los pagos los agregas cuando quieras."
        />
      } @else {
        <div class="split" [class.open]="chosen()">
          <div class="side">
            @if (cards().length > 1) {
              <div class="find">
                <input
                  type="search"
                  class="control"
                  aria-label="Buscar proyecto"
                  placeholder="Buscar proyecto"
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
            <ul class="list" aria-label="Tus proyectos">
              @for (card of visible(); track card.id) {
                <li>
                  @if (card.divider) {
                    <h2>{{ card.divider }}</h2>
                  }
                  <div class="card">
                    <a
                      [routerLink]="[]"
                      [queryParams]="{ project: card.id }"
                      [attr.aria-current]="card.id === selected()?.project?.id ? 'true' : null"
                    >
                      <strong>{{ card.name }}</strong>
                      @if (card.percent !== undefined) {
                        <app-progress-bar [percent]="card.percent" />
                      }
                      <span class="hint">{{ card.detail }}</span>
                    </a>
                    <div class="foot">
                      <app-status-tag [status]="card.status" />
                      @if (active.canEdit()) {
                        <button
                          type="button"
                          class="btn"
                          [attr.aria-label]="'Editar proyecto ' + card.name"
                          (click)="edit(card.summary)"
                        >
                          Editar
                        </button>
                      }
                    </div>
                  </div>
                </li>
              } @empty {
                <li class="hint">Ningún proyecto coincide. Prueba con otra palabra o estado.</li>
              }
            </ul>
            @if (hidden(); as more) {
              <button type="button" class="btn" (click)="limit.set(limit() + PAGE)">
                Ver más ({{ more }})
              </button>
            }
          </div>
          @if (selected(); as summary) {
            <app-project-detail
              [summary]="summary"
              [catalog]="data.value().catalog"
              [reloading]="data.isLoading()"
              (removed)="back()"
            />
          }
        </div>
      }
    }
  `,
  styles: `
    .split {
      display: grid;
      align-items: start;
      gap: var(--space-4);
    }
    .side,
    .find,
    .list {
      display: grid;
      gap: var(--space-3);
      min-inline-size: 0;
      list-style: none;
    }
    .result:empty {
      display: none;
    }
    .find {
      gap: var(--space-2);
    }
    .list h2 {
      margin-block: var(--space-2);
      color: var(--color-text-muted);
      font-size: var(--text-sm);
    }
    .list .card {
      position: relative;
    }
    .list a {
      display: grid;
      align-content: start;
      min-block-size: var(--touch);
      gap: var(--space-1);
      color: inherit;
      text-decoration: none;
      overflow-wrap: anywhere;
    }
    /* Se toca en cualquier parte de la tarjeta, menos en su botón */
    .list a::after {
      position: absolute;
      inset: 0;
      border-radius: inherit;
      content: '';
    }
    .foot {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-2);
      min-block-size: var(--touch);
      margin-block-start: var(--space-2);
    }
    .foot .btn {
      position: relative;
      padding-inline: var(--space-3);
      font-size: var(--text-sm);
    }
    .list .card:hover {
      border-color: var(--color-primary-border);
    }
    app-project-detail {
      min-inline-size: 0;
    }
    /* Una cosa a la vez: la lista o el detalle */
    @media (width < 1024px) {
      .split:not(.open) app-project-detail,
      .split.open .side {
        display: none;
      }
    }
    @media (width >= 1024px) {
      .split {
        grid-template-columns: minmax(0, 1fr) minmax(0, 3fr);
      }
      .list .card:has([aria-current]) {
        border-color: var(--color-primary);
        box-shadow: inset 0 0 0 1px var(--color-primary);
      }
    }
  `,
})
export class ProjectsPage {
  private readonly api = inject(Api);
  private readonly dialog = inject(Dialog);
  private readonly router = inject(Router);
  private readonly transactions = inject(Transactions);
  protected readonly active = inject(ActiveWorkspace);
  /** De la dirección: `?project=…`. */
  readonly project = input<string>();

  protected readonly data = resource({
    params: () => this.active.id() ?? undefined,
    loader: async () => {
      const catalog = await loadCatalog(this.api, this.active);
      // La lista no trae lo pagado: sale del resumen de cada uno
      const summaries = await Promise.all(
        catalog.projects.map(({ id }) =>
          firstValueFrom(this.api.invoke(projectSummary, { projectId: id })),
        ),
      );
      return { catalog, summaries };
    },
  });
  private readonly summaries = computed(() =>
    this.data.hasValue() ? this.data.value().summaries : [],
  );
  protected readonly chosen = computed(() =>
    this.summaries().find(({ project }) => project.id === this.project()),
  );
  protected readonly cards = computed(() => {
    return inOrder(this.summaries().map((one) => this.card(one, statusOf(one))));
  });
  /** Sin elegir, el primero. Se conserva aunque baje en la lista: al terminarlo no debe cambiar lo que se está viendo. */
  private readonly selectedId = linkedSignal<string | undefined, string | undefined>({
    source: () => this.chosen()?.project.id ?? this.cards().at(0)?.id,
    computation: (id, previous) => {
      const kept = previous?.value;
      return !this.chosen() && this.cards().some((one) => one.id === kept) ? kept : id;
    },
  });
  protected readonly selected = computed(() =>
    this.summaries().find(({ project }) => project.id === this.selectedId()),
  );

  protected readonly PAGE = PAGE;
  protected readonly search = signal('');
  /** Un estado, o vacío para todos. */
  protected readonly only = signal('');
  protected readonly options = computed(() => [
    { value: '', label: `Todos los estados (${this.cards().length})` },
    ...Object.entries(PROJECT_STATUS).map(([value, label]) => ({
      value,
      label: `${label} (${this.cards().filter(({ status }) => status === value).length})`,
    })),
  ]);
  private readonly found = computed(() =>
    this.cards().filter(
      ({ status, summary }) =>
        (!this.only() || status === this.only()) && matches(summary.project, this.search()),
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
    return this.search() || this.only() ? `${count} ${count === 1 ? 'proyecto' : 'proyectos'}` : '';
  });

  constructor() {
    this.transactions.onChange(() => this.data.reload());
  }

  private card(summary: ProjectSummary, status: ProjectStatus) {
    const { project, budget, paid } = summary;
    const { id, name } = project;
    const money = (amount: number) =>
      formatMoney(amount, this.active.workspace()?.baseCurrency ?? '');
    const percent = paidPercent(paid, budget);
    return {
      id,
      name,
      percent,
      status,
      summary,
      detail:
        budget && percent !== undefined
          ? `Pagado ${money(paid)} de ${money(budget)} (${percent} %)`
          : paid > 0
            ? `Pagado ${money(paid)} · Sin presupuesto`
            : 'Sin presupuesto todavía',
    };
  }

  protected create(): void {
    if (this.data.hasValue()) {
      const { projects } = this.data.value().catalog;
      openProject(this.dialog, { projects }).closed.subscribe((created) => {
        if (created) {
          // Con una búsqueda puesta, el nuevo podría no verse
          this.search.set('');
          this.only.set('');
          void this.router.navigate([], { queryParams: { project: created.id } });
        }
      });
    }
  }

  protected edit(summary: ProjectSummary): void {
    if (this.data.hasValue()) {
      openProject(this.dialog, { projects: this.data.value().catalog.projects, summary });
    }
  }

  protected back(): void {
    void this.router.navigate([], { queryParams: {} });
  }
}
