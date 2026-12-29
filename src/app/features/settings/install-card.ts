import { Component, inject } from '@angular/core';
import { Install } from '../../core/layout/install';
import { texts } from '../../shared/i18n/language';

const TEXT = texts({
  es: {
    installTheApp: 'Instalar la app',
    openItLikeAnyOther:
      'Queda con su icono, junto a tus otras apps, y se abre a pantalla completa.',
    install: 'Instalar',
    installed: 'Lista: búscala entre tus apps.',
    tapShare: 'Toca el botón Compartir del navegador.',
    addToHome: 'Elige «Añadir a pantalla de inicio».',
    signInAgain: 'Al abrirla por primera vez te pedirá entrar otra vez.',
    fromTheMenu:
      'Abre el menú del navegador y elige «Instalar» o «Añadir a pantalla de inicio». Si no sale, prueba con Chrome.',
  },
  en: {
    installTheApp: 'Install the app',
    openItLikeAnyOther: 'It gets its own icon next to your other apps and opens in full screen.',
    install: 'Install',
    installed: 'All set. You’ll find it with your other apps.',
    tapShare: 'Tap your browser’s Share button.',
    addToHome: 'Choose “Add to Home Screen”.',
    signInAgain: 'You’ll need to sign in again the first time you open it.',
    fromTheMenu:
      'Open your browser’s menu and choose “Install” or “Add to Home Screen”. If you don’t see it, try Chrome.',
  },
});

/** Dentro de la app ya instalada no se muestra: lo decide quien la pone. */
@Component({
  selector: 'app-install-card',
  host: { role: 'region', 'aria-labelledby': 'install' },
  template: `
    <h2 id="install">{{ t.installTheApp }}</h2>
    <p class="hint">{{ t.openItLikeAnyOther }}</p>
    <div aria-live="polite">
      @switch (install.way()) {
        @case ('button') {
          <button type="button" class="btn" (click)="install.ask()">{{ t.install }}</button>
        }
        @case ('done') {
          <p>{{ t.installed }}</p>
        }
        @case ('iphone') {
          <ol>
            <li>{{ t.tapShare }}</li>
            <li>{{ t.addToHome }}</li>
          </ol>
          <p class="hint">{{ t.signInAgain }}</p>
        }
        @default {
          <p>{{ t.fromTheMenu }}</p>
        }
      }
    </div>
  `,
  styles: `
    :host {
      display: grid;
      gap: var(--space-3);
    }
    ol {
      margin: 0 0 var(--space-2);
      padding-inline-start: 1.25rem;
    }
  `,
})
export class InstallCard {
  protected readonly t = TEXT;
  protected readonly install = inject(Install);
}
