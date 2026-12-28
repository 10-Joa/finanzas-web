import { Location } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { PageHeader } from '../../shared/ui/page-header';
import { texts } from '../../shared/i18n/language';

const TEXT = texts({
  es: {
    weCouldntConnect: 'No pudimos conectar',
    youreStillSignedInCheck: 'Tu sesión sigue guardada. Revisa tu conexión e inténtalo de nuevo.',
    oneMoment: 'Un momento…',
    tryAgain: 'Reintentar',
  },
  en: {
    weCouldntConnect: 'We couldn’t connect',
    youreStillSignedInCheck: 'You’re still signed in. Check your connection and try again.',
    oneMoment: 'One moment…',
    tryAgain: 'Try again',
  },
});

/** Hay una sesión guardada, pero no se pudo comprobar. No se cierra: basta con reintentar. */
@Component({
  selector: 'app-unavailable-page',
  imports: [PageHeader],
  template: `
    <div role="alert">
      <app-page-header [heading]="t.weCouldntConnect" [subtitle]="t.youreStillSignedInCheck" />
    </div>
    <div class="form">
      <button
        type="button"
        class="btn btn-primary"
        [attr.aria-disabled]="retrying() || null"
        (click)="retry()"
      >
        {{ retrying() ? t.oneMoment : t.tryAgain }}
      </button>
    </div>
  `,
})
export class UnavailablePage {
  protected readonly t = TEXT;
  private readonly router = inject(Router);
  private readonly location = inject(Location);
  protected readonly retrying = signal(false);

  protected async retry(): Promise<void> {
    if (this.retrying()) {
      return;
    }
    this.retrying.set(true);
    // La barra de direcciones conserva la página a la que se iba
    const wanted = this.location.path(true);
    await this.router.navigateByUrl(wanted.startsWith('/unavailable') ? '/' : wanted, {
      onSameUrlNavigation: 'reload',
    });
    this.retrying.set(false);
  }
}
