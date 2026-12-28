import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PageHeader } from '../../shared/ui/page-header';
import { RestoreCard } from '../../core/backup/restore-card';
import { texts } from '../../shared/i18n/language';

const TEXT = texts({
  es: {
    getBackToYourSpace: 'Vuelve a tu espacio',
    createASpaceFromScratch: 'Crear un espacio desde cero',
  },
  en: {
    getBackToYourSpace: 'Get back to your space',
    createASpaceFromScratch: 'Create a space from scratch',
  },
});

/** Para quien no tiene ningún espacio y guardó uno. */
@Component({
  selector: 'app-first-backup-page',
  imports: [PageHeader, RestoreCard, RouterLink],
  template: `
    <app-page-header [heading]="t.getBackToYourSpace" />
    <app-restore-card />
    <a class="btn" routerLink="/welcome">{{ t.createASpaceFromScratch }}</a>
  `,
  styles: `
    :host {
      display: grid;
      gap: var(--space-4);
    }
  `,
})
export class FirstBackupPage {
  protected readonly t = TEXT;
}
