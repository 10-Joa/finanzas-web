import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PageHeader } from '../../shared/ui/page-header';
import { RestoreCard } from '../../core/backup/restore-card';

/** Para quien no tiene ningún espacio y guardó uno. */
@Component({
  selector: 'app-first-backup-page',
  imports: [PageHeader, RestoreCard, RouterLink],
  template: `
    <app-page-header heading="Vuelve a tu espacio" />
    <app-restore-card />
    <a class="btn" routerLink="/welcome">Crear un espacio desde cero</a>
  `,
  styles: `
    :host {
      display: grid;
      gap: var(--space-4);
    }
  `,
})
export class FirstBackupPage {}
