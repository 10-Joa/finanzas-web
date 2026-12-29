import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Install } from '../../core/layout/install';
import { ActiveWorkspace } from '../../core/workspace/active-workspace';
import { SpaceSwitcher } from '../../core/workspace/space-switcher';
import { PageHeader } from '../../shared/ui/page-header';
import { AccountCard } from './account-card';
import { AppearanceCard } from './appearance-card';
import { InstallCard } from './install-card';
import { MembersCard } from './members-card';
import { ModulesCard } from './modules-card';
import { SessionsCard } from './sessions-card';
import { SpaceCard } from './space-card';
import { texts } from '../../shared/i18n/language';

const TEXT = texts({
  es: {
    settings: 'Ajustes',
    space: 'Espacio: ',
    categories: 'Categorías',
    whatYouSpendOnAnd: 'En qué gastas y de dónde viene tu dinero en este espacio.',
    viewCategories: 'Ver categorías',
    importTransactions: 'Importar movimientos',
    bringThemInFromA: 'Trae los de un archivo CSV o Excel, sin anotarlos uno por uno.',
    importAFile: 'Importar un archivo',
    changeHistory: 'Historial de cambios',
    whoRecordedCorrectedOrDeleted:
      'Quién anotó, corrigió o eliminó algo en este espacio, y cuándo.',
    viewTheHistory: 'Ver el historial',
    backup: 'Copia de seguridad',
    downloadAWholeSpaceTo: 'Descarga un espacio entero en un archivo, o carga uno que guardaste.',
    downloadOrLoadABackup: 'Descargar o cargar una copia',
  },
  en: {
    settings: 'Settings',
    space: 'Space: ',
    categories: 'Categories',
    whatYouSpendOnAnd: 'What you spend on and where your money comes from in this space.',
    viewCategories: 'View categories',
    importTransactions: 'Import transactions',
    bringThemInFromA: 'Add them from a CSV or Excel file instead of one by one.',
    importAFile: 'Import a file',
    changeHistory: 'Change history',
    whoRecordedCorrectedOrDeleted:
      'Who added, edited or deleted something in this space, and when.',
    viewTheHistory: 'View history',
    backup: 'Backup',
    downloadAWholeSpaceTo: 'Download a whole space as a file, or restore one you saved.',
    downloadOrLoadABackup: 'Download or restore a backup',
  },
});

@Component({
  selector: 'app-settings-page',
  imports: [
    AccountCard,
    AppearanceCard,
    InstallCard,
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
      [heading]="t.settings"
      [subtitle]="active.workspace() ? t.space + active.workspace()?.name : undefined"
    >
      <app-space-switcher />
    </app-page-header>
    <div class="cards">
      @if (active.workspace(); as workspace) {
        <app-space-card class="card" [workspace]="workspace" />
        <app-members-card class="card" [workspace]="workspace" />
        <app-modules-card class="card wide" [workspace]="workspace" />
        <section class="card wide" aria-labelledby="categories">
          <h2 id="categories">{{ t.categories }}</h2>
          <p class="hint">{{ t.whatYouSpendOnAnd }}</p>
          <a class="link" routerLink="/settings/categories">{{ t.viewCategories }}</a>
        </section>
        @if (active.canEdit()) {
          <section class="card" [class.wide]="!active.isOwner()" aria-labelledby="import">
            <h2 id="import">{{ t.importTransactions }}</h2>
            <p class="hint">{{ t.bringThemInFromA }}</p>
            <a class="link" routerLink="/settings/import">{{ t.importAFile }}</a>
          </section>
        }
        @if (active.isOwner()) {
          <section class="card" aria-labelledby="history">
            <h2 id="history">{{ t.changeHistory }}</h2>
            <p class="hint">{{ t.whoRecordedCorrectedOrDeleted }}</p>
            <a class="link" routerLink="/settings/history">{{ t.viewTheHistory }}</a>
          </section>
        }
      }
      <section class="card wide" aria-labelledby="backup">
        <h2 id="backup">{{ t.backup }}</h2>
        <p class="hint">{{ t.downloadAWholeSpaceTo }}</p>
        <a class="link" routerLink="/settings/backup">{{ t.downloadOrLoadABackup }}</a>
      </section>
      <app-appearance-card class="card wide" />
      @if (install.way() !== 'open') {
        <app-install-card class="card wide" />
      }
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
  protected readonly t = TEXT;
  protected readonly active = inject(ActiveWorkspace);
  protected readonly install = inject(Install);
}
