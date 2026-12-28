import { Component, computed, inject, input, resource, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { historyNames } from '../../core/history/history-names';
import {
  ENTITIES,
  Names,
  aboutOf,
  changesOf,
  isEdit,
  whatOf,
  whoOf,
} from '../../core/history/history';
import { ApiError } from '../../core/http/api-error';
import { ActiveWorkspace } from '../../core/workspace/active-workspace';
import { Api } from '../../shared/api/api';
import { listAudit } from '../../shared/api/functions';
import { AuditEntry } from '../../shared/api/models';
import { formatDate, formatInstant, todayIn } from '../../shared/format/dates';
import { EmptyState } from '../../shared/ui/empty-state';
import { LoadState } from '../../shared/ui/load-state';
import { PageHeader } from '../../shared/ui/page-header';
import { Toaster } from '../../shared/ui/toast';
import { texts } from '../../shared/i18n/language';

const TEXT = texts({
  es: {
    backToSettings: 'Volver a Ajustes',
    changeHistory: 'Historial de cambios',
    whichChangesToShow: 'Qué cambios ver',
    allChanges: 'Todos los cambios',
    viewTheImport: 'Ver la importación',
    empty: 'Vacío',
    thereAreNoChangesYet: 'Aún no hay cambios',
    thereAreNoChangesOf: 'No hay cambios de este tipo.',
    whenSomeoneRecordsCorrectsOr:
      'Cuando alguien anote, corrija o elimine algo, aquí quedará quién fue y cuándo.',
    loading: 'Cargando…',
    viewOlderOnes: 'Ver más antiguos',
    whatChanged: 'Qué cambió',
    viewDetails: 'Ver el detalle',
  },
  en: {
    backToSettings: 'Back to Settings',
    changeHistory: 'Change history',
    whichChangesToShow: 'Which changes to show',
    allChanges: 'All changes',
    viewTheImport: 'View the import',
    empty: 'Empty',
    thereAreNoChangesYet: 'No changes yet',
    thereAreNoChangesOf: 'No changes of this type.',
    whenSomeoneRecordsCorrectsOr:
      'When someone adds, edits or deletes something, you’ll see who did it and when.',
    loading: 'Loading…',
    viewOlderOnes: 'View older',
    whatChanged: 'What changed',
    viewDetails: 'View details',
  },
});

const PAGE = 50;

/** Quién hizo qué en el espacio, del más reciente al más antiguo. Solo lo ve el dueño. */
@Component({
  selector: 'app-history-page',
  imports: [EmptyState, LoadState, PageHeader, RouterLink],
  template: `
    <a class="link" routerLink="/settings">{{ t.backToSettings }}</a>
    <app-page-header [heading]="t.changeHistory" [subtitle]="active.workspace()?.name">
      <select
        #choice
        class="control"
        [attr.aria-label]="t.whichChangesToShow"
        (change)="choose(choice.value)"
      >
        <option value="" [selected]="!filter()">{{ t.allChanges }}</option>
        @for (one of entities; track one.id) {
          <option [value]="one.id" [selected]="one.id === filter()">{{ one.label }}</option>
        }
      </select>
    </app-page-header>
    <app-load-state [of]="data" />
    @if (data.hasValue()) {
      @for (day of days(); track day.date) {
        <section class="card" [attr.aria-label]="day.name">
          <h2>{{ day.name }}</h2>
          <ul class="rows">
            @for (one of day.entries; track one.id) {
              <li>
                <div>
                  <p>
                    <strong>{{ one.who }}</strong> {{ one.what }}
                  </p>
                  @if (one.about) {
                    <p class="hint">{{ one.about }}</p>
                  }
                  @if (one.batch) {
                    <a
                      class="link"
                      routerLink="/settings/import"
                      [queryParams]="{ batch: one.batch }"
                      >{{ t.viewTheImport }}</a
                    >
                  }
                  @if (one.changes.length > 0) {
                    <!-- Lo que se corrigió se ve sin tocar nada -->
                    <details [open]="one.edited">
                      <summary class="link" [attr.aria-label]="one.title + ': ' + one.what">
                        {{ one.title }}
                      </summary>
                      <dl>
                        @for (change of one.changes; track change.label) {
                          <div>
                            <dt>{{ change.label }}</dt>
                            <dd>
                              @if (one.edited) {
                                {{ change.before ?? t.empty }} → {{ change.after ?? t.empty }}
                              } @else {
                                {{ change.after ?? change.before }}
                              }
                            </dd>
                          </div>
                        }
                      </dl>
                    </details>
                  }
                </div>
                <span class="hint">{{ one.time }}</span>
              </li>
            }
          </ul>
        </section>
      } @empty {
        <app-empty-state
          [heading]="t.thereAreNoChangesYet"
          [description]="filter() ? t.thereAreNoChangesOf : t.whenSomeoneRecordsCorrectsOr"
        />
      }
      @if (data.value().next) {
        <button
          type="button"
          class="btn more"
          [attr.aria-disabled]="loading() || null"
          (click)="more()"
        >
          {{ loading() ? t.loading : t.viewOlderOnes }}
        </button>
      }
    }
  `,
  styles: `
    :host {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: var(--space-4);
      overflow-wrap: anywhere;
    }
    app-load-state:not(:has(p, button)) {
      display: none;
    }
    app-page-header {
      margin: 0;
    }
    .control {
      flex: 0 1 16rem;

      @media (width < 768px) {
        flex: 1 1 100%;
      }
    }
    :host > .link,
    .more {
      justify-self: start;
    }
    .card {
      padding-block-end: 0;
    }
    h2 {
      margin-block-end: var(--space-2);
    }
    li {
      flex-wrap: nowrap;
      align-items: start;
    }
    li > .hint {
      flex: none;
      line-height: 1.7;
    }
    summary {
      gap: var(--space-1);
      font-size: var(--text-sm);
      cursor: pointer;

      &::after {
        content: '▾' / '';
      }
      [open] > &::after {
        content: '▴' / '';
      }
    }
    dl {
      display: grid;
      gap: var(--space-1);
      margin: 0 0 var(--space-2);
      padding-inline-start: var(--space-3);
      border-inline-start: 2px solid var(--color-primary-border);

      div {
        display: flex;
        flex-wrap: wrap;
        gap: 0 var(--space-2);
      }
    }
    dt {
      color: var(--color-text-muted);

      &::after {
        content: ':';
      }
    }
    dd {
      min-inline-size: 0;
      margin: 0;
    }
  `,
})
export class HistoryPage {
  protected readonly t = TEXT;
  private readonly api = inject(Api);
  private readonly router = inject(Router);
  private readonly toaster = inject(Toaster);
  protected readonly active = inject(ActiveWorkspace);
  /** De la dirección: `?entity=account`. */
  readonly entity = input<string>();

  protected readonly entities = Object.entries(ENTITIES).map(([id, { label }]) => ({ id, label }));
  protected readonly filter = computed(() =>
    this.entities.some(({ id }) => id === this.entity()) ? this.entity() : undefined,
  );
  protected readonly loading = signal(false);

  protected readonly data = resource({
    params: () => {
      const workspaceId = this.active.id();
      return workspaceId ? { workspaceId, entity: this.filter() } : undefined;
    },
    loader: async ({ params: { workspaceId, entity } }) => {
      const [{ items, nextCursor }, names] = await Promise.all([
        firstValueFrom(this.api.invoke(listAudit, { entity, limit: PAGE })),
        historyNames(this.api, this.active, workspaceId),
      ]);
      return { items, next: nextCursor, names };
    },
  });
  protected readonly days = computed(() => {
    if (!this.data.hasValue()) {
      return [];
    }
    const { items, names } = this.data.value();
    const { timeZone } = Intl.DateTimeFormat().resolvedOptions();
    const days = new Map<string, ReturnType<typeof this.read>[]>();
    for (const entry of items) {
      const date = todayIn(timeZone, new Date(entry.at));
      days.set(date, [...(days.get(date) ?? []), this.read(entry, names)]);
    }
    return [...days].map(([date, entries]) => ({ date, name: formatDate(date, 'full'), entries }));
  });

  private read(entry: AuditEntry, names: Names) {
    const edited = isEdit(entry);
    return {
      id: entry.id,
      who: whoOf(entry, names.people),
      what: whatOf(entry, names),
      // De una importación la frase ya lo dice todo
      changes: entry.entity === 'import' ? [] : changesOf(entry, names),
      about: aboutOf(entry, names),
      edited,
      title: edited ? TEXT.whatChanged : TEXT.viewDetails,
      batch: entry.entity === 'import' ? entry.entityId : undefined,
      time: formatInstant(entry.at).split(', ')[1],
    };
  }

  protected choose(entity: string): void {
    void this.router.navigate([], { queryParams: { entity: entity || null } });
  }

  protected async more(): Promise<void> {
    if (this.loading() || !this.data.hasValue()) {
      return;
    }
    const before = this.data.value();
    this.loading.set(true);
    try {
      const older = await firstValueFrom(
        this.api.invoke(listAudit, {
          ...{ entity: this.filter(), limit: PAGE, cursor: before.next },
        }),
      );
      // Si mientras tanto se eligió otro filtro, lo que llega ya no encaja con lo que se ve
      this.data.update((now) =>
        now === before
          ? { ...before, items: [...before.items, ...older.items], next: older.nextCursor }
          : now,
      );
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      this.toaster.show(error.message);
    } finally {
      this.loading.set(false);
    }
  }
}
