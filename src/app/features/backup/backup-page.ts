import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ActiveWorkspace } from '../../core/workspace/active-workspace';
import { PageHeader } from '../../shared/ui/page-header';
import { RestoreCard } from '../../core/backup/restore-card';
import { SaveSpacesCard } from '../../core/backup/save-spaces-card';
import { texts } from '../../shared/i18n/language';

const TEXT = texts({
  es: {
    backToSettings: 'Volver a Ajustes',
    backup: 'Copia de seguridad',
    saveAWholeSpaceAnd: 'Guarda un espacio entero y vuelve a cargarlo cuando lo necesites',
    downloadABackup: 'Descargar una copia',
  },
  en: {
    backToSettings: 'Back to Settings',
    backup: 'Backup',
    saveAWholeSpaceAnd: 'Save a whole space and restore it whenever you need it',
    downloadABackup: 'Download a backup',
  },
});

/** Descargar los espacios propios y volver a cargarlos. */
@Component({
  selector: 'app-backup-page',
  imports: [PageHeader, RestoreCard, RouterLink, SaveSpacesCard],
  template: `
    <a class="link" routerLink="/settings">{{ t.backToSettings }}</a>
    <app-page-header [heading]="t.backup" [subtitle]="t.saveAWholeSpaceAnd" />
    @if (own().length > 0) {
      <app-save-spaces-card [heading]="t.downloadABackup" [spaces]="own()" />
    }
    <app-restore-card />
  `,
  styles: `
    :host {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: var(--space-4);
      max-inline-size: 44rem;
    }
    app-page-header {
      margin: 0;
    }
    .link {
      justify-self: start;
    }
  `,
})
export class BackupPage {
  protected readonly t = TEXT;
  private readonly active = inject(ActiveWorkspace);
  protected readonly own = computed(() => this.active.all().filter(({ role }) => role === 'OWNER'));
}
