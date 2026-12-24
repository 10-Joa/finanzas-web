import { Component, ElementRef, effect, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { filter, skip } from 'rxjs';
import { Account } from '../auth/account';
import { returnUrl } from '../auth/guards';
import { Session } from '../auth/session';

/** Marco sin menú de las páginas de acceso. */
@Component({
  selector: 'app-access-layout',
  imports: [RouterOutlet],
  template: `
    <main #content tabindex="-1" [class.wide]="wide()">
      <router-outlet
        #outlet="outlet"
        (activate)="wide.set(outlet.activatedRouteData['wide'] === true)"
      />
    </main>
  `,
  styles: `
    :host {
      --text-h1: 1.625rem;

      display: grid;
      align-content: start;
      justify-items: center;
      min-block-size: 100dvh;
      padding: max(clamp(1.5rem, 10dvh, 8rem), env(safe-area-inset-top)) var(--space-4)
        var(--space-6);
    }
    main {
      inline-size: min(100%, 24rem);

      &.wide {
        inline-size: min(100%, 48rem);
      }
      &:focus {
        outline: none;
      }
    }
  `,
})
export class AccessLayout {
  /** `data: { wide: true }` en la ruta: la página trae más que un formulario corto. */
  protected readonly wide = signal(false);
  private readonly content = viewChild.required<ElementRef<HTMLElement>>('content');

  constructor() {
    const router = inject(Router);
    const route = inject(ActivatedRoute);
    const session = inject(Session);
    const account = inject(Account);

    // Al entrar, aquí o en otra pestaña, se sigue hacia donde se iba. Con una cuenta nueva, primero se configura el espacio
    effect(() => {
      if (session.active() && route.snapshot.data['guestsOnly'] === true) {
        const wanted = route.snapshot.queryParamMap.get('returnUrl');
        void router.navigateByUrl(
          account.isNew()
            ? router.createUrlTree(['/welcome'], {
                queryParams: wanted ? { returnUrl: wanted } : {},
              })
            : returnUrl(router, wanted),
        );
      }
    });
    router.events
      .pipe(
        filter((event) => event instanceof NavigationEnd),
        skip(router.navigated ? 0 : 1),
        takeUntilDestroyed(),
      )
      .subscribe(() => this.content().nativeElement.focus());
  }
}
