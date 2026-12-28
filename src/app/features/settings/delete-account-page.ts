import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PageHeader } from '../../shared/ui/page-header';
import { DeleteAccountForm } from './delete-account-form';
import { texts } from '../../shared/i18n/language';

const TEXT = texts({
  es: {
    deleteMyAccount: 'Eliminar mi cuenta',
    backToSettings: 'Volver a Ajustes',
  },
  en: {
    deleteMyAccount: 'Delete my account',
    backToSettings: 'Back to Settings',
  },
});

@Component({
  selector: 'app-delete-account-page',
  imports: [DeleteAccountForm, PageHeader, RouterLink],
  template: `
    <app-page-header [heading]="t.deleteMyAccount">
      <a class="link" routerLink="/settings">{{ t.backToSettings }}</a>
    </app-page-header>
    <app-delete-account-form />
  `,
  styles: `
    :host {
      display: block;
      max-inline-size: 44rem;
    }
  `,
})
export class DeleteAccountPage {
  protected readonly t = TEXT;
}
