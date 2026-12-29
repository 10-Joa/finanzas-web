import { DOCUMENT, Injectable, inject } from '@angular/core';
import { NavigationError } from '@angular/router';
import { texts } from '../../shared/i18n/language';
import { Toaster } from '../../shared/ui/toast';
import { readStored, writeStored } from '../storage/browser-storage';

const TEXT = texts({
  es: {
    couldntOpen: 'No se pudo abrir. Revisa tu conexión e inténtalo de nuevo.',
    reloadToContinue: 'Hay una versión nueva. Recarga para seguir.',
    reload: 'Recargar',
  },
  en: {
    couldntOpen: 'We couldn’t open that. Check your internet connection and try again.',
    reloadToContinue: 'A new version is available. Reload to continue.',
    reload: 'Reload',
  },
});

const RELOADED = 'finanzas.reloaded';
/** Si vuelve a fallar tan pronto, recargar otra vez no lo arregla. */
const RECENT_MS = 300_000;
/** Lo que dice cada navegador cuando no puede traer un trozo de la app. */
const MISSING = /dynamically imported module|importing a module script|javascript mime type/i;

/**
 * La app se descarga por trozos, y sus nombres cambian en cada versión. Una pestaña abierta desde antes pide uno que ya no
 * existe: hay que recargar, una sola vez.
 */
@Injectable({ providedIn: 'root' })
export class NewVersion {
  private readonly toaster = inject(Toaster);
  private readonly window = inject(DOCUMENT).defaultView;

  navigationFailed({ error, url }: NavigationError): void {
    if (isMissing(error)) {
      void this.recover(url);
    }
  }

  /** Trae un trozo de la app. `null` si no se pudo: ya se avisó, o se está recargando. */
  async load<T>(get: () => Promise<T>): Promise<T | null> {
    try {
      return await get();
    } catch (error) {
      if (!isMissing(error)) throw error;
      await this.recover();
      return null;
    }
  }

  private async recover(url?: string): Promise<void> {
    if (!(await this.reachable())) {
      // Recargar sin red dejaría la pantalla en blanco
      this.toaster.show(TEXT.couldntOpen);
      return;
    }
    const last = Number(readStored('session', RELOADED));
    const reload = () => this.goTo(url);
    writeStored('session', RELOADED, String(Date.now()));
    if (Date.now() - last < RECENT_MS || readStored('session', RELOADED) === null) {
      this.toaster.show(TEXT.reloadToContinue, { label: TEXT.reload, run: reload, stays: true });
    } else {
      reload();
    }
  }

  private async reachable(): Promise<boolean> {
    try {
      // `ngsw-bypass`: contesta el servidor, sin pasar por el service worker
      const answer = await fetch('/index.html?ngsw-bypass', { method: 'HEAD', cache: 'no-store' });
      return answer.ok;
    } catch {
      return false;
    }
  }

  private goTo(url?: string): void {
    const location = this.window?.location;
    if (url && location && url !== location.pathname + location.search + location.hash) {
      location.assign(url);
    } else {
      location?.reload();
    }
  }
}

function isMissing(error: unknown): boolean {
  return error instanceof Error && MISSING.test(error.message);
}
