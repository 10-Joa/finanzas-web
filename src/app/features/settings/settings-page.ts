import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ActiveWorkspace } from '../../core/workspace/active-workspace';
import { SpaceSwitcher } from '../../core/workspace/space-switcher';
import { PageHeader } from '../../shared/ui/page-header';
import { AccountCard } from './account-card';
import { AppearanceCard } from './appearance-card';
import { MembersCard } from './members-card';
import { ModulesCard } from './modules-card';
import { SessionsCard } from './sessions-card';
import { SpaceCard } from './space-card';

@Component({
  selector: 'app-settings-page',
  imports: [
    AccountCard,
    AppearanceCard,
    MembersCard,
    ModulesCard,
    PageHeader,
    RouterLink,
    SessionsCard,
    SpaceCard,
    SpaceSwitcher,
  ],
  template: `
    <app-page-header
      heading="Ajustes"
      [subtitle]="active.workspace() ? 'Espacio: ' + active.workspace()?.name : undefined"
    >
      <app-space-switcher />
    </app-page-header>
    <div class="cards">
      @if (active.workspace(); as workspace) {
        <app-space-card class="card" [workspace]="workspace" />
        <app-members-card class="card" [workspace]="workspace" />
        <app-modules-card class="card wide" [workspace]="workspace" />
        <section class="card wide" aria-labelledby="categories">
          <h2 id="categories">Categorías</h2>
          <p class="hint">En qué gastas y de dónde viene tu dinero en este espacio.</p>
          <a class="link" routerLink="/settings/categories">Ver categorías</a>
        </section>
        @if (active.canEdit()) {
          <section class="card" [class.wide]="!active.isOwner()" aria-labelledby="import">
            <h2 id="import">Importar movimientos</h2>
            <p class="hint">Trae los de un archivo CSV o Excel, sin anotarlos uno por uno.</p>
            <a class="link" routerLink="/settings/import">Importar un archivo</a>
          </section>
        }
        @if (active.isOwner()) {
          <section class="card" aria-labelledby="history">
            <h2 id="history">Historial de cambios</h2>
            <p class="hint">Quién anotó, corrigió o eliminó algo en este espacio, y cuándo.</p>
            <a class="link" routerLink="/settings/history">Ver el historial</a>
          </section>
        }
      }
      <section class="card wide" aria-labelledby="backup">
        <h2 id="backup">Copia de seguridad</h2>
        <p class="hint">Descarga un espacio entero en un archivo, o carga uno que guardaste.</p>
        <a class="link" routerLink="/settings/backup">Descargar o cargar una copia</a>
      </section>
      <app-appearance-card class="card wide" />
      <app-account-card class="card" />
      <app-sessions-card class="card" />
    </div>
  `,
  styles: `
    .cards {
      display: grid;
      align-items: start;
      gap: var(--space-4);
      overflow-wrap: anywhere;

      > * {
        min-inline-size: 0;
      }

      @media (width >= 1024px) {
        grid-template-columns: repeat(2, minmax(0, 1fr));

        > .wide {
          grid-column: 1 / -1;
        }
      }
    }
    app-space-switcher {
      max-inline-size: 16rem;

      /* Desde la tablet ya está en el menú */
      @media (width >= 768px) {
        display: none;
      }
    }
  `,
})
export class SettingsPage {
  protected readonly active = inject(ActiveWorkspace);
}
