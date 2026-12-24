import { Component, ElementRef, effect, inject, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { filter, skip } from 'rxjs';
import { returnUrl } from '../auth/guards';
import { Session } from '../auth/session';

/** Marco sin menú de las páginas de acceso. */
@Component({
  selector: 'app-access-layout',
  imports: [RouterOutlet],
  template: `
    <main #content tabindex="-1">
      <router-outlet />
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

      &:focus {
        outline: none;
      }
    }
  `,
})
export class AccessLayout {
  private readonly content = viewChild.required<ElementRef<HTMLElement>>('content');

  constructor() {
    const router = inject(Router);
    const route = inject(ActivatedRoute);
    const session = inject(Session);

    // Al entrar, aquí o en otra pestaña, se sigue hacia donde se iba
    effect(() => {
      if (session.active() && route.snapshot.data['guestsOnly'] === true) {
        const wanted = route.snapshot.queryParamMap.get('returnUrl');
        void router.navigateByUrl(returnUrl(router, wanted));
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
