import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ActiveWorkspace } from '../../core/workspace/active-workspace';
import { PageHeader } from '../../shared/ui/page-header';
import { RestoreCard } from '../../core/backup/restore-card';
import { SaveSpacesCard } from '../../core/backup/save-spaces-card';

/** Descargar los espacios propios y volver a cargarlos. */
@Component({
  selector: 'app-backup-page',
  imports: [PageHeader, RestoreCard, RouterLink, SaveSpacesCard],
  template: `
    <a class="link" routerLink="/settings">Volver a Ajustes</a>
    <app-page-header
      heading="Copia de seguridad"
      subtitle="Guarda un espacio entero y vuelve a cargarlo cuando lo necesites"
    />
    @if (own().length > 0) {
      <app-save-spaces-card heading="Descargar una copia" [spaces]="own()" />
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
  private readonly active = inject(ActiveWorkspace);
  protected readonly own = computed(() => this.active.all().filter(({ role }) => role === 'OWNER'));
}
