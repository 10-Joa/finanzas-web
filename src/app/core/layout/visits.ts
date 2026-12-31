import { DOCUMENT, Injectable, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRouteSnapshot, NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs';
import { environment } from '../../../environments/environment';

const SCRIPT = '/_vercel/insights/script.js';

interface Visit {
  url: string;
}
type Counter = Window & {
  va?: (...params: unknown[]) => void;
  vaq?: unknown[][];
};

/**
 * Cuenta las visitas en Vercel (Web Analytics), solo en la web publicada. Envía el nombre de la página, como
 * `/accounts/:accountId`, nunca la dirección real: podría llevar identificadores, filtros o el token de un correo (ADR 0030).
 */
@Injectable({ providedIn: 'root' })
export class Visits {
  private readonly document = inject(DOCUMENT);
  private page = '';

  constructor() {
    if (!environment.countVisits) {
      return;
    }
    const router = inject(Router);
    router.events
      .pipe(
        filter((event) => event instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(() => {
        this.count(pageOf(router.routerState.snapshot.root));
      });
  }

  private count(page: string): void {
    // Cambiar un filtro o el mes también es navegar, pero no es otra visita
    if (page === this.page) {
      return;
    }
    const first = !this.page;
    this.page = page;
    const window = this.document.defaultView as Counter;
    if (first) {
      // Lo que se cuenta antes de que baje el script espera en esta cola: es la forma que documenta Vercel
      window.va ??= (...params) => (window.vaq ??= []).push(params);
      window.va('beforeSend', withoutDetails);
    }
    window.va?.('pageview', { path: page, route: page });
    if (first) {
      const script = this.document.createElement('script');
      script.src = SCRIPT;
      script.defer = true;
      // Si no, el script contaría por su cuenta con la dirección real
      script.dataset['disableAutoTrack'] = '1';
      this.document.head.append(script);
    }
  }
}

/** La dirección tal como está escrita en `app.routes.ts`. */
function pageOf(root: ActivatedRouteSnapshot): string {
  const parts: string[] = [];
  for (let route: ActivatedRouteSnapshot | null = root; route; route = route.firstChild) {
    const path = route.routeConfig?.path;
    if (path) parts.push(path === '**' ? 'not-found' : path);
  }
  return `/${parts.join('/')}`;
}

/** El script conserva lo que va tras `?` y `#` cuando la página ya se llama igual que la dirección. */
function withoutDetails(visit: Visit): Visit {
  const { origin, pathname } = new URL(visit.url);
  return { ...visit, url: origin + pathname };
}
