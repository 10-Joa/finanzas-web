import { Injectable, computed, signal } from '@angular/core';

/** Cuenta las peticiones en curso para la barra de carga. */
@Injectable({ providedIn: 'root' })
export class LoadingTracker {
  private readonly pending = signal(0);

  readonly active = computed(() => this.pending() > 0);

  start(): void {
    this.pending.update((count) => count + 1);
  }

  finish(): void {
    this.pending.update((count) => count - 1);
  }
}
