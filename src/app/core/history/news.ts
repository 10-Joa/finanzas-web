import { Injectable, computed, inject, resource, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { Api } from '../../shared/api/api';
import { listAudit } from '../../shared/api/functions';
import { AuditEntry } from '../../shared/api/models';
import { Session } from '../auth/session';
import { readStored, writeStored } from '../storage/browser-storage';
import { ActiveWorkspace } from '../workspace/active-workspace';

const LATEST = 20;
/** Cambiar de página vuelve a preguntar, pero no más a menudo que esto. */
const FRESH_MS = 60_000;

/**
 * Los últimos cambios del espacio, y cuántos hizo otra persona desde la última vez que se miraron en este navegador. Salen del
 * historial, que solo ve el dueño.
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
    return person && workspace && this.available()
      ? `finanzas.news.${person}.${workspace}`
      : undefined;
  });

  readonly latest = resource({
    params: () => this.key(),
    loader: async ({ params: key }) => {
      const items = await this.ask();
      // La primera vez en este navegador no hay con qué comparar: lo que ya estaba no es nuevo
      if (readStored('local', key) === null) {
        this.remember(key, items.at(0)?.id ?? 0);
      }
      return items;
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

  /** Lo hizo otra persona y aún no se ha mirado. */
  isNew({ id, userId }: AuditEntry): boolean {
    return id > this.seen() && userId !== this.session.user()?.id;
  }

  refresh(): void {
    if (Date.now() - this.askedAt > FRESH_MS) {
      this.latest.reload();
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
    return (await firstValueFrom(this.api.invoke(listAudit, { limit: LATEST }))).items;
  }

  private remember(key: string, id: number): void {
    writeStored('local', key, String(id));
    this.changedAt.update((times) => times + 1);
  }
}
