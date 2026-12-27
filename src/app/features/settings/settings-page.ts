import { Dialog } from '@angular/cdk/dialog';
import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ActiveWorkspace } from '../../core/workspace/active-workspace';
import { SpaceSwitcher } from '../../core/workspace/space-switcher';
import { Workspaces } from '../../core/workspace/workspaces';
import { Workspace } from '../../shared/api/models';
import { askToConfirm } from '../../shared/ui/confirm-dialog';
import { PageHeader } from '../../shared/ui/page-header';
import { AccountCard } from './account-card';
import { MembersCard } from './members-card';
import { ModulesCard } from './modules-card';
import { SessionsCard } from './sessions-card';
import { SpaceCard } from './space-card';

@Component({
  selector: 'app-settings-page',
  imports: [
    AccountCard,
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
      <app-account-card class="card" />
      <app-sessions-card class="card" />
      @if (active.workspace(); as workspace) {
        @if (workspace.role !== 'OWNER') {
          <section class="card wide" aria-labelledby="leave">
            <h2 id="leave">Salir del espacio</h2>
            <p class="hint">
              Dejarás de ver «{{ workspace.name }}». Tus otros espacios no cambian.
            </p>
            <button type="button" class="btn btn-danger" (click)="leave(workspace)">
              Salir de {{ workspace.name }}
            </button>
          </section>
        }
      }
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
    .btn-danger {
      max-inline-size: 100%;
      margin-block-start: var(--space-3);
    }
  `,
})
export class SettingsPage {
  private readonly dialog = inject(Dialog);
  private readonly workspaces = inject(Workspaces);
  protected readonly active = inject(ActiveWorkspace);

  protected leave(workspace: Workspace): void {
    askToConfirm(this.dialog, {
      heading: `Salir de «${workspace.name}»`,
      message:
        'Para volver tendrán que invitarte otra vez. Lo que registraste se queda en el espacio.',
      action: 'Salir',
      run: () => this.workspaces.leave(workspace),
    });
  }
}
