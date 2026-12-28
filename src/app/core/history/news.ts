import { HttpContext } from '@angular/common/http';
import { Injectable, computed, inject, resource, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { Api } from '../../shared/api/api';
import { listAudit } from '../../shared/api/functions';
import { AuditEntry } from '../../shared/api/models';
import { Session } from '../auth/session';
import { SILENT } from '../http/loading.interceptor';
import { FOR_WORKSPACE } from '../http/workspace.interceptor';
import { readStored, writeStored } from '../storage/browser-storage';
import { ActiveWorkspace } from '../workspace/active-workspace';

const LATEST = 20;
/** Cambiar de página vuelve a preguntar, pero no más a menudo que esto. */
const FRESH_MS = 60_000;

const keyOf = (person: string, workspace: string) => `finanzas.news.${person}.${workspace}`;

/**
 * Los últimos cambios del espacio, y cuántos hizo otra persona desde la última vez que se miraron en este navegador. Salen del
 * historial, que solo ve el dueño. De sus demás espacios solo dice cuáles tienen algo sin ver.
 */
@Injectable({ providedIn: 'root' })
export class News {
  private readonly api = inject(Api);
  private readonly active = inject(ActiveWorkspace);
  private readonly session = inject(Session);
  private askedAt = 0;

  readonly available = this.active.isOwner;
  /** Solo si hay espacio y es suyo: al cerrar la sesión no pide nada. */
  private readonly key = computed(() => {
    const [person, workspace] = [this.session.user()?.id, this.active.id()];
    return person && workspace && this.available() ? keyOf(person, workspace) : undefined;
  });

  readonly latest = resource({
    params: () => this.key(),
    loader: async ({ params: key }) => {
      const items = await this.ask();
      this.start(key, items);
      return items;
    },
  });
  /** Los otros espacios que son suyos. En texto: así solo se vuelve a preguntar si de verdad cambian. */
  private readonly otherIds = computed(() =>
    this.active
      .all()
      .filter(({ id, role }) => role === 'OWNER' && id !== this.active.id())
      .map(({ id }) => id)
      .join(),
  );
  private readonly others = resource({
    params: () => {
      const [person, ids] = [this.session.user()?.id, this.otherIds()];
      return person && ids ? { person, ids } : undefined;
    },
    loader: ({ params: { person, ids } }) => {
      this.askedAt = Date.now();
      return Promise.all(
        ids.split(',').map(async (id) => {
          const key = keyOf(person, id);
          try {
            const items = await this.fetch(
              new HttpContext().set(FOR_WORKSPACE, id).set(SILENT, true),
            );
            this.start(key, items);
            return { id, key, items };
          } catch {
            return { id, key, items: [] }; // Solo es un aviso: si uno falla, los demás siguen
          }
        }),
      );
    },
  });
  private readonly changedAt = signal(0);
  /** Hasta qué cambio se miró. */
  private readonly seen = computed(() => {
    this.changedAt();
    const key = this.key();
    return key ? Number(readStored('local', key) ?? NaN) : NaN;
  });
  readonly unseen = computed(() =>
    this.latest.hasValue() ? this.latest.value().filter((entry) => this.isNew(entry)).length : 0,
  );

  /** Los otros espacios suyos con algo sin ver. */
  readonly elsewhere = computed<ReadonlySet<string>>(() => {
    this.changedAt();
    const spaces = this.others.hasValue() ? this.others.value() : [];
    return new Set(
      spaces
        .filter(({ key, items }) => {
          const seen = Number(readStored('local', key) ?? NaN);
          return items.some((entry) => this.isNew(entry, seen));
        })
        .map(({ id }) => id),
    );
  });
  /** Hay algo sin ver, en este espacio o en otro. */
  readonly any = computed(() => this.unseen() > 0 || this.elsewhere().size > 0);

  /** Lo hizo otra persona y aún no se ha mirado. */
  isNew({ id, userId }: AuditEntry, seen = this.seen()): boolean {
    return id > seen && userId !== this.session.user()?.id;
  }

  refresh(): void {
    if (Date.now() - this.askedAt > FRESH_MS) {
      this.latest.reload();
      this.others.reload();
    }
  }

  /** Vuelve a preguntar y deja la cuenta al día. */
  async load(): Promise<AuditEntry[]> {
    const items = await this.ask();
    this.latest.set(items);
    return items;
  }

  markSeen(items: readonly AuditEntry[]): void {
    const [key, newest] = [this.key(), items.at(0)];
    if (key && newest) {
      this.remember(key, newest.id);
    }
  }

  private async ask(): Promise<AuditEntry[]> {
    this.askedAt = Date.now();
    return this.fetch();
  }

  private async fetch(context?: HttpContext): Promise<AuditEntry[]> {
    return (await firstValueFrom(this.api.invoke(listAudit, { limit: LATEST }, context))).items;
  }

  /** La primera vez en este navegador no hay con qué comparar: lo que ya estaba no es nuevo. */
  private start(key: string, items: readonly AuditEntry[]): void {
    if (readStored('local', key) === null) {
      this.remember(key, items.at(0)?.id ?? 0);
    }
  }

  private remember(key: string, id: number): void {
    writeStored('local', key, String(id));
    this.changedAt.update((times) => times + 1);
  }
}
