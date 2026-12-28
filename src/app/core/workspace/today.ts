import { DOCUMENT, DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { todayIn } from '../../shared/format/dates';
import { ActiveWorkspace } from './active-workspace';

const EVERY_MS = 60_000;

/** La fecha de hoy en el espacio. Cambia sola: la app puede quedar abierta varios días. */
@Injectable({ providedIn: 'root' })
export class Today {
  private readonly active = inject(ActiveWorkspace);
  private readonly now = signal(new Date());
  /** `2026-12-28` */
  readonly date = computed(() => todayIn(this.active.workspace()?.timezone ?? 'UTC', this.now()));

  constructor() {
    const document = inject(DOCUMENT);
    const look = () => this.now.set(new Date());
    // En segundo plano los temporizadores se atrasan: al volver se mira en el acto
    document.addEventListener('visibilitychange', look);
    const timer = setInterval(look, EVERY_MS);
    inject(DestroyRef).onDestroy(() => {
      document.removeEventListener('visibilitychange', look);
      clearInterval(timer);
    });
  }
}
