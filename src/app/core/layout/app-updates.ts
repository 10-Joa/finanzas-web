import { DOCUMENT, Injectable, inject, signal } from '@angular/core';
import { SwUpdate } from '@angular/service-worker';

const HOUR_MS = 3_600_000;

/**
 * La app guardada en el equipo se abre tal como estaba y descarga la versión nueva por detrás. Cuando está lista se avisa, y
 * la persona decide cuándo recargar: podría estar escribiendo.
 */
@Injectable({ providedIn: 'root' })
export class AppUpdates {
  private readonly worker = inject(SwUpdate, { optional: true });
  private readonly document = inject(DOCUMENT);
  private readonly downloaded = signal(false);
  private checkedAt = Date.now();
  readonly ready = this.downloaded.asReadonly();

  constructor() {
    if (!this.worker?.isEnabled) {
      return;
    }
    this.worker.versionUpdates.subscribe(({ type }) => {
      if (type === 'VERSION_READY') this.downloaded.set(true);
    });
    // Al abrirla ya se busca sola. Instalada puede pasar días abierta, así que se vuelve a mirar
    this.document.addEventListener('visibilitychange', () => {
      this.check();
    });
    setInterval(() => {
      this.check();
    }, HOUR_MS);
  }

  apply(): void {
    this.document.defaultView?.location.reload();
  }

  private check(): void {
    if (this.document.visibilityState !== 'visible' || Date.now() - this.checkedAt < HOUR_MS) {
      return;
    }
    this.checkedAt = Date.now();
    // Sin red no se puede saber: ya se mirará la próxima vez
    this.worker?.checkForUpdate().catch(() => undefined);
  }
}
